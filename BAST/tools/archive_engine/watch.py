from __future__ import annotations
import asyncio
from playwright.async_api import async_playwright
from .store import _store_capture, canonical_url

async def _watch(url: str, wait_ms: int) -> None:
    canonical_url(url)
    async with async_playwright() as playwright:
        browser=await playwright.chromium.launch(headless=False)
        context=await browser.new_context()
        page=await context.new_page()
        seen=set()
        print("[archive] Visible managed browser: stable page URLs are snapshotted once per session.")
        print("[archive] Close the browser window or press Ctrl+C to stop.")
        try:
            await page.goto(url,wait_until="domcontentloaded",timeout=60000)
            while context.pages:
                current=page.url
                if current.startswith(("http://","https://")) and current not in seen:
                    await page.wait_for_timeout(wait_ms)
                    if page.url==current and current not in seen:
                        try:
                            stored=_store_capture(current,current,await page.title(),await page.content(),200)
                            seen.add(current)
                            print(f"[archive] Saved #{stored['id']} {stored['title'][:70]!r} — {stored['bytes']} bytes")
                        except Exception as exc:
                            print(f"[archive] Not saved for {current}: {exc}")
                await asyncio.sleep(0.5)
        finally:
            await context.close()
            await browser.close()

def browse_and_archive(url: str, wait_ms: int = 1800) -> None:
    if not 0<=wait_ms<=15000:
        raise ValueError("Snapshot wait must be between 0 and 15000 milliseconds.")
    asyncio.run(_watch(url,wait_ms))
