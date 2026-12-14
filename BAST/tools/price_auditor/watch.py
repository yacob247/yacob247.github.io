from __future__ import annotations

import asyncio
from urllib.parse import urlparse

from playwright.async_api import async_playwright

from tools.archive_engine.store import canonical_url
from .engine import _connect, _save_offer, extract_offer

def _changed(url: str, offer: dict, terms: str, shipping: str) -> bool:
    key=canonical_url(url)
    with _connect() as db:
        previous=db.execute(
            "SELECT * FROM observations WHERE canonical_url=? AND label=? AND currency=? ORDER BY captured_at DESC LIMIT 1",
            (key,offer["label"],offer["currency"])
        ).fetchone()
    if not previous:
        return True
    return any((
        float(previous["amount"]) != float(offer["amount"]),
        previous["availability"] != offer["availability"],
        previous["terms"] != terms[:1000],
        previous["shipping"] != shipping[:500]
    ))

async def _watch(url: str, selector: str | None, terms: str, shipping: str, interval: int) -> None:
    parsed=urlparse(url)
    if parsed.scheme not in {"http","https"} or not parsed.netloc:
        raise ValueError("Provide a complete HTTP(S) product URL.")
    async with async_playwright() as playwright:
        browser=await playwright.chromium.launch(headless=False)
        context=await browser.new_context()
        page=await context.new_page()
        print("[price] A visible managed browser is open. Price/offer data is sampled at the selected interval.")
        print("[price] Only changed observations are recorded. Close the browser window or press Ctrl+C to stop.")
        try:
            await page.goto(url,wait_until="domcontentloaded",timeout=60000)
            while not page.is_closed():
                current=page.url
                if current.startswith(("http://","https://")):
                    try:
                        offer=extract_offer(await page.content(),current,selector)
                        if _changed(current,offer,terms,shipping):
                            record=_save_offer(current,current,offer,terms,shipping)
                            print(f"[price] Recorded {record['label'][:60]!r}: {record['currency']} {record['amount']:.2f} ({record['comparison'] or 'first observation'})")
                    except Exception as exc:
                        print(f"[price] No usable offer at {current[:120]}: {exc}")
                await page.wait_for_timeout(interval*1000)
        finally:
            await context.close()
            await browser.close()

def watch_prices(url: str, selector: str | None = None, terms: str = "", shipping: str = "", interval: int = 30) -> None:
    if not 2<=interval<=3600:
        raise ValueError("Price sampling interval must be between 2 and 3600 seconds.")
    asyncio.run(_watch(url,selector,terms,shipping,interval))
