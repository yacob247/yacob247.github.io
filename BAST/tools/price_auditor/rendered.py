from __future__ import annotations

import asyncio
from urllib.parse import urlparse

from playwright.async_api import async_playwright

from .engine import extract_offer, _save_offer

async def _capture(url: str, selector: str | None, terms: str, shipping: str, wait_ms: int) -> dict:
    parsed=urlparse(url)
    if parsed.scheme not in {"http","https"} or not parsed.netloc or parsed.username or parsed.password:
        raise ValueError("Provide a complete HTTP(S) URL without embedded credentials.")
    async with async_playwright() as playwright:
        browser=await playwright.chromium.launch(headless=True)
        context=await browser.new_context()
        page=await context.new_page()
        try:
            await page.goto(url,wait_until="domcontentloaded",timeout=60000)
            await page.wait_for_timeout(wait_ms)
            offer=extract_offer(await page.content(),page.url,selector)
            return _save_offer(url,page.url,offer,terms,shipping)
        finally:
            await context.close()
            await browser.close()

def capture_rendered(url: str, selector: str | None = None, terms: str = "", shipping: str = "", wait_ms: int = 2500) -> dict:
    if not 0<=wait_ms<=15000:
        raise ValueError("Rendered capture wait must be between 0 and 15000 milliseconds.")
    return asyncio.run(_capture(url,selector,terms,shipping,wait_ms))
