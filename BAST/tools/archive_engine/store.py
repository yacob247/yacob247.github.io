from __future__ import annotations

import hashlib
import sqlite3
import time
import webbrowser
from pathlib import Path
from urllib.parse import parse_qsl, urlencode, urljoin, urlparse, urlunparse

import httpx
from bs4 import BeautifulSoup

from bast_core.paths import data_root

TRACKING_KEYS = {"fbclid", "gclid", "dclid", "msclkid", "mc_cid", "mc_eid"}
SENSITIVE_KEYS = {"token", "access_token", "auth", "authorization", "session", "sessionid", "sid", "password", "secret", "api_key", "key", "signature", "code", "email"}
REMOVE_TAGS = {"script", "style", "link", "iframe", "frame", "object", "embed", "form", "input", "textarea", "select", "button", "noscript", "base"}
MAX_DOWNLOAD_BYTES = 5 * 1024 * 1024
MAX_STORED_BYTES = 2 * 1024 * 1024

def canonical_url(value: str) -> str:
    parsed = urlparse(value)
    if parsed.scheme not in {"http", "https"} or not parsed.hostname:
        raise ValueError("Only HTTP and HTTPS URLs can be archived.")
    if parsed.username or parsed.password:
        raise ValueError("URLs containing embedded usernames or passwords are refused.")
    host = parsed.hostname.lower()
    if ":" in host and not host.startswith("["):
        host = f"[{host}]"
    netloc = host + (f":{parsed.port}" if parsed.port else "")
    query = []
    for key, val in parse_qsl(parsed.query, keep_blank_values=True):
        lower = key.lower()
        if lower in TRACKING_KEYS or lower in SENSITIVE_KEYS or lower.startswith("utm_"):
            continue
        query.append((key, val))
    return urlunparse((parsed.scheme.lower(), netloc, parsed.path or "/", parsed.params, urlencode(query), ""))

def archive_root() -> Path:
    root = data_root() / "archive"
    (root / "blobs").mkdir(parents=True, exist_ok=True)
    return root

def connect() -> sqlite3.Connection:
    db = sqlite3.connect(archive_root() / "archive.sqlite3")
    db.row_factory = sqlite3.Row
    db.execute("""CREATE TABLE IF NOT EXISTS snapshots(
      id INTEGER PRIMARY KEY, canonical_url TEXT NOT NULL, requested_url TEXT NOT NULL,
      title TEXT NOT NULL, captured_at REAL NOT NULL, status_code INTEGER NOT NULL,
      sha256 TEXT NOT NULL, blob_path TEXT NOT NULL, byte_count INTEGER NOT NULL)""")
    db.execute("""CREATE TABLE IF NOT EXISTS links(
      id INTEGER PRIMARY KEY, snapshot_id INTEGER NOT NULL, url TEXT NOT NULL,
      status_code INTEGER, checked_at REAL,
      FOREIGN KEY(snapshot_id) REFERENCES snapshots(id))""")
    db.commit()
    return db

def sanitise_html(source: str, base_url: str) -> tuple[str, str, list[str]]:
    safe_base = canonical_url(base_url)
    soup = BeautifulSoup(source, "html.parser")
    title = soup.title.get_text(" ", strip=True) if soup.title else safe_base
    for node in soup.find_all(list(REMOVE_TAGS)):
        node.decompose()
    for node in list(soup.find_all(True)):
        if node.parent is None:
            continue
        if node.has_attr("hidden") or node.get("aria-hidden") == "true":
            node.decompose()
            continue
        for attr in list(node.attrs):
            lower = attr.lower()
            if lower.startswith("on") or lower.startswith("data-") or lower in {"src", "srcset", "poster", "style", "srcdoc", "integrity", "nonce", "autoplay"}:
                del node.attrs[attr]
        if node.name == "a" and node.get("href"):
            try:
                raw = urljoin(safe_base, node["href"])
                if urlparse(raw).scheme in {"http", "https"}:
                    node["href"] = canonical_url(raw)
                elif raw.startswith("#"):
                    node["href"] = raw
                else:
                    del node["href"]
            except (ValueError, TypeError):
                del node["href"]
        if node.name == "meta" and str(node.get("http-equiv", "")).lower() == "refresh":
            node.decompose()

    links = set()
    for anchor in soup.find_all("a", href=True):
        try:
            raw = urljoin(safe_base, anchor["href"])
            if urlparse(raw).scheme in {"http", "https"}:
                links.add(canonical_url(raw))
        except (ValueError, TypeError):
            pass
    for node in soup.find_all(["img", "video", "audio", "source", "canvas"]):
        node.decompose()
    safe_html = "<!doctype html>\n" + str(soup)
    if len(safe_html.encode("utf-8")) > MAX_STORED_BYTES:
        raise ValueError(f"Sanitised page exceeds {MAX_STORED_BYTES} bytes; capture refused rather than storing a truncated page.")
    return title[:300], safe_html, sorted(links)[:2000]

def _store_capture(requested_url: str, final_url: str, title: str, source_html: str, status_code: int) -> dict:
    canonical = canonical_url(final_url)
    title, safe_html, links = sanitise_html(source_html, final_url)
    encoded = safe_html.encode("utf-8")
    digest = hashlib.sha256(encoded).hexdigest()
    root = archive_root()
    blob = root / "blobs" / f"{digest}.html"
    if not blob.exists():
        blob.write_bytes(encoded)
    with connect() as db:
        cursor = db.execute(
            """INSERT INTO snapshots(canonical_url,requested_url,title,captured_at,status_code,sha256,blob_path,byte_count)
               VALUES(?,?,?,?,?,?,?,?)""",
            (canonical, canonical_url(requested_url), title, time.time(), status_code, digest, str(blob), len(encoded))
        )
        snapshot_id = cursor.lastrowid
        db.executemany("INSERT INTO links(snapshot_id,url) VALUES(?,?)", [(snapshot_id, link) for link in links])
    return {"id":snapshot_id,"url":canonical,"title":title,"status_code":status_code,
            "sha256":digest,"bytes":len(encoded),"links":len(links),"path":str(blob)}

def capture(url: str, timeout: float = 20.0) -> dict:
    canonical_url(url)
    headers = {"User-Agent":"BAST-Local-Archive/0.2 (user-initiated snapshot)", "Accept":"text/html,application/xhtml+xml"}
    with httpx.Client(follow_redirects=True, timeout=timeout, headers=headers) as client:
        with client.stream("GET", url) as response:
            response.raise_for_status()
            if "html" not in response.headers.get("content-type", "").lower():
                raise ValueError(f"Page is {response.headers.get('content-type','not identified as HTML')}; HTML only.")
            body = bytearray()
            for chunk in response.iter_bytes():
                body.extend(chunk)
                if len(body) > MAX_DOWNLOAD_BYTES:
                    raise ValueError("Page download exceeds the 5 MB safety limit.")
            encoding = response.encoding or "utf-8"
            source = body.decode(encoding, errors="replace")
            final_url, status = str(response.url), response.status_code
    return _store_capture(url, final_url, "", source, status)

async def _capture_rendered_async(url: str, wait_ms: int) -> dict:
    from playwright.async_api import async_playwright
    canonical_url(url)
    async with async_playwright() as playwright:
        browser = await playwright.chromium.launch(headless=True)
        context = await browser.new_context()
        page = await context.new_page()
        try:
            response = await page.goto(url, wait_until="domcontentloaded", timeout=60000)
            await page.wait_for_timeout(wait_ms)
            source = await page.content()
            status = response.status if response else 200
            final_url = page.url
            return _store_capture(url, final_url, await page.title(), source, status)
        finally:
            await context.close()
            await browser.close()

def capture_rendered(url: str, wait_ms: int = 2500) -> dict:
    if not 0 <= wait_ms <= 15000:
        raise ValueError("Rendered capture wait must be between 0 and 15000 milliseconds.")
    import asyncio
    return asyncio.run(_capture_rendered_async(url, wait_ms))

def list_snapshots(url: str | None = None) -> list[dict]:
    with connect() as db:
        if url:
            key = canonical_url(url)
            rows = db.execute("SELECT * FROM snapshots WHERE canonical_url=? ORDER BY id DESC", (key,)).fetchall()
        else:
            rows = db.execute("SELECT * FROM snapshots ORDER BY id DESC LIMIT 100").fetchall()
    return [dict(row) for row in rows]

def verify_links(snapshot_id: int | None = None, limit: int = 100, timeout: float = 10.0) -> list[dict]:
    if not 1 <= limit <= 2000:
        raise ValueError("Link verification limit must be between 1 and 2000.")
    with connect() as db:
        if snapshot_id is None:
            rows = db.execute("SELECT id,url FROM links WHERE status_code IS NULL ORDER BY id LIMIT ?", (limit,)).fetchall()
        else:
            rows = db.execute("SELECT id,url FROM links WHERE snapshot_id=? ORDER BY id LIMIT ?", (snapshot_id,limit)).fetchall()
        results = []
        with httpx.Client(follow_redirects=True, timeout=timeout, headers={"User-Agent":"BAST-Link-Checker/0.2"}) as client:
            for row in rows:
                try:
                    response = client.head(row["url"])
                    if response.status_code in {405,501}:
                        response = client.get(row["url"], headers={"Range":"bytes=0-0"})
                    status, error = response.status_code, None
                except httpx.HTTPError as exc:
                    status, error = None, str(exc)
                results.append({"url":row["url"],"status_code":status,"error":error})
                db.execute("UPDATE links SET status_code=?,checked_at=? WHERE id=?", (status,time.time(),row["id"]))
        db.commit()
    return results

def export_snapshot(snapshot_id: int, destination: str) -> Path:
    with connect() as db:
        row = db.execute("SELECT * FROM snapshots WHERE id=?", (snapshot_id,)).fetchone()
    if not row:
        raise ValueError("Snapshot ID not found.")
    source = Path(row["blob_path"])
    if not source.is_file():
        raise FileNotFoundError("The content-addressed archive blob is missing.")
    content = source.read_bytes()
    if hashlib.sha256(content).hexdigest() != row["sha256"]:
        raise ValueError("Snapshot integrity verification failed: SHA-256 mismatch.")
    target = Path(destination).expanduser()
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(content)
    return target

def open_snapshot(snapshot_id: int) -> Path:
    target = archive_root() / "opened" / f"snapshot-{snapshot_id}.html"
    target.parent.mkdir(parents=True, exist_ok=True)
    export_snapshot(snapshot_id, str(target))
    webbrowser.open(target.as_uri())
    return target

def recoveries(url: str) -> list[dict]:
    return list_snapshots(url)
