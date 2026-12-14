from __future__ import annotations

import json
import re
import sqlite3
import time
from pathlib import Path
from urllib.parse import urlparse

import httpx
from bs4 import BeautifulSoup

from bast_core.paths import data_root
from tools.archive_engine.store import canonical_url

def normalise_amount(value) -> float | None:
    if isinstance(value, (int,float)):
        return float(value) if value >= 0 else None
    if value is None:
        return None
    text=str(value).strip().replace(",","")
    match=re.search(r"\d+(?:\.\d{1,4})?",text)
    return float(match.group(0)) if match else None

def _iter_products(value):
    if isinstance(value,list):
        for item in value:
            yield from _iter_products(item)
    elif isinstance(value,dict):
        types=value.get("@type",[])
        if isinstance(types,str): types=[types]
        if any("Product" in str(t) for t in types):
            yield value
        if "@graph" in value:
            yield from _iter_products(value["@graph"])

def _first_offer(product: dict) -> dict:
    offers=product.get("offers") or {}
    if isinstance(offers,list): offers=offers[0] if offers else {}
    if isinstance(offers,dict) and "offers" in offers:
        inner=offers["offers"]
        offers=inner[0] if isinstance(inner,list) and inner else inner if isinstance(inner,dict) else {}
    return offers if isinstance(offers,dict) else {}

def extract_offer(html: str, page_url: str, selector: str | None = None) -> dict:
    soup=BeautifulSoup(html,"html.parser")
    page_title=soup.title.get_text(" ",strip=True) if soup.title else page_url
    for script in soup.select('script[type="application/ld+json"]'):
        try: data=json.loads(script.string or script.get_text())
        except (json.JSONDecodeError,TypeError): continue
        for product in _iter_products(data):
            offer=_first_offer(product)
            amount=normalise_amount(offer.get("price") or offer.get("lowPrice"))
            if amount is not None:
                name=product.get("name") or page_title
                availability=str(offer.get("availability") or "").split("/")[-1] or "not-reported"
                return {"label":str(name)[:200],"amount":amount,
                        "currency":str(offer.get("priceCurrency") or "UNK").upper(),
                        "availability":availability,"source":"json-ld"}
    if selector:
        node=soup.select_one(selector)
        raw=node.get("content") if node and node.has_attr("content") else node.get_text(" ",strip=True) if node else None
        amount=normalise_amount(raw)
        if amount is not None:
            return {"label":page_title[:200],"amount":amount,"currency":"UNK",
                    "availability":"not-reported","source":f"selector:{selector}"}
    amount=None
    currency="UNK"
    for key in ("product:price:amount","og:price:amount"):
        node=soup.find("meta",attrs={"property":key}) or soup.find("meta",attrs={"name":key})
        if node:
            amount=normalise_amount(node.get("content"))
            if amount is not None:
                currency_node=soup.find("meta",attrs={"property":"product:price:currency"})
                currency=str(currency_node.get("content") if currency_node else "UNK").upper()
                break
    if amount is None:
        raise ValueError("No reliable structured price found. Supply a CSS selector for the visible price.")
    return {"label":page_title[:200],"amount":amount,"currency":currency,
            "availability":"not-reported","source":"product-meta"}

def _connect():
    root=data_root()/"prices";root.mkdir(parents=True,exist_ok=True)
    db=sqlite3.connect(root/"prices.sqlite3");db.row_factory=sqlite3.Row
    db.execute("""CREATE TABLE IF NOT EXISTS observations(
      id INTEGER PRIMARY KEY,canonical_url TEXT NOT NULL,fetched_url TEXT NOT NULL,
      label TEXT NOT NULL,amount REAL NOT NULL,currency TEXT NOT NULL,
      availability TEXT NOT NULL,terms TEXT NOT NULL,shipping TEXT NOT NULL,
      source TEXT NOT NULL,captured_at REAL NOT NULL)""")
    db.commit()
    return db

def _save_offer(url: str, fetched_url: str, offer: dict, terms: str, shipping: str) -> dict:
    canonical=canonical_url(fetched_url)
    with _connect() as db:
        previous=db.execute(
            "SELECT * FROM observations WHERE canonical_url=? AND label=? AND currency=? ORDER BY captured_at DESC LIMIT 1",
            (canonical,offer["label"],offer["currency"])
        ).fetchone()
        comparison=None
        if previous:
            delta=round(offer["amount"]-previous["amount"],2)
            percentage=round(delta/previous["amount"]*100,2) if previous["amount"] else None
            comparison={"previous":previous["amount"],"current":offer["amount"],"delta":delta,
                        "percentage":percentage,"direction":"increase" if delta>0 else "decrease" if delta<0 else "unchanged",
                        "terms_changed":previous["terms"]!=terms,"shipping_changed":previous["shipping"]!=shipping,
                        "availability_changed":previous["availability"]!=offer["availability"]}
        cursor=db.execute(
            """INSERT INTO observations(canonical_url,fetched_url,label,amount,currency,availability,terms,shipping,source,captured_at)
               VALUES(?,?,?,?,?,?,?,?,?,?)""",
            (canonical,fetched_url,offer["label"],offer["amount"],offer["currency"],offer["availability"],
             terms[:1000],shipping[:500],offer["source"],time.time())
        )
    return {"id":cursor.lastrowid,"url":canonical,**offer,"terms":terms,"shipping":shipping,"comparison":comparison}

def capture_price(url: str, selector: str | None = None, terms: str = "", shipping: str = "", timeout: float = 20) -> dict:
    parsed=urlparse(url)
    if parsed.scheme not in {"http","https"} or not parsed.netloc or parsed.username or parsed.password:
        raise ValueError("Provide a complete HTTP(S) URL without embedded credentials.")
    with httpx.Client(follow_redirects=True,timeout=timeout,headers={"User-Agent":"BAST-Price-Auditor/0.2"}) as client:
        response=client.get(url);response.raise_for_status()
    if "html" not in response.headers.get("content-type","").lower():
        raise ValueError("The selected URL did not return an HTML document.")
    offer=extract_offer(response.text,str(response.url),selector)
    return _save_offer(url,str(response.url),offer,terms,shipping)

async def _capture_price_rendered_async(url: str, selector: str | None, terms: str, shipping: str, wait_ms: int) -> dict:
    from playwright.async_api import async_playwright
    parsed=urlparse(url)
    if parsed.scheme not in {"http","https"} or not parsed.netloc or parsed.username or parsed.password:
        raise ValueError("Provide a complete HTTP(S) URL without embedded credentials.")
    async with async_playwright() as playwright:
        browser=await playwright.chromium.launch(headless=True)
        context=await browser.new_context()
        page=await context.new_page()
        try:
            response=await page.goto(url,wait_until="domcontentloaded",timeout=60000)
            await page.wait_for_timeout(wait_ms)
            html=await page.content()
            offer=extract_offer(html,page.url,selector)
            return _save_offer(url,page.url,offer,terms,shipping)
        finally:
            await context.close();await browser.close()

def capture_price_rendered(url: str, selector: str | None = None, terms: str = "", shipping: str = "", wait_ms: int = 2500) -> dict:
    if not 0<=wait_ms<=15000: raise ValueError("Rendered capture wait must be between 0 and 15000 milliseconds.")
    import asyncio
    return asyncio.run(_capture_price_rendered_async(url,selector,terms,shipping,wait_ms))

def history(url: str | None = None, limit: int = 100) -> list[dict]:
    with _connect() as db:
        if url:
            rows=db.execute("SELECT * FROM observations WHERE canonical_url=? ORDER BY captured_at DESC LIMIT ?",(canonical_url(url),limit)).fetchall()
        else:
            rows=db.execute("SELECT * FROM observations ORDER BY captured_at DESC LIMIT ?",(limit,)).fetchall()
    return [dict(row) for row in rows]

def compare_latest(url: str) -> dict:
    rows=history(url,2)
    if not rows: raise ValueError("No observations found for this URL.")
    if len(rows)==1: return {"latest":rows[0],"comparison":None}
    old,new=rows[1],rows[0]
    if old["currency"]!=new["currency"]:
        return {"previous":old,"latest":new,"comparison":{"warning":"Currency changed; amounts are not directly comparable."}}
    delta=round(new["amount"]-old["amount"],2)
    return {"previous":old,"latest":new,"comparison":{
        "delta":delta,"direction":"increase" if delta>0 else "decrease" if delta<0 else "unchanged",
        "percentage":round(delta/old["amount"]*100,2) if old["amount"] else None,
        "terms_changed":old["terms"]!=new["terms"],"shipping_changed":old["shipping"]!=new["shipping"],
        "availability_changed":old["availability"]!=new["availability"]
    }}
