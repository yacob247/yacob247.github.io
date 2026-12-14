from __future__ import annotations

import asyncio

from playwright.async_api import async_playwright
from .store import _store_capture, canonical_url

async def _capture(url: str, wait_ms: int) -> dict:
    canonical_url(url)
    async with async_playwright() as playwright:
        browser=await playwright.chromium.launch(headless=True)
        context=await browser.new_context()
        page=await context.new_page()
        try:
            response=await page.goto(url,wait_until="domcontentloaded",timeout=60000)
            await page.wait_for_timeout(wait_ms)
            html=await page.content()
            return _store_capture(url,page.url,await page.title(),html,response.status if response else 200)
        finally:
            await context.close()
            await browser.close()

def capture_rendered(url: str, wait_ms: int = 2500) -> dict:
    if not 0<=wait_ms<=15000:
        raise ValueError("Rendered capture wait must be between 0 and 15000 milliseconds.")
    return asyncio.run(_capture(url,wait_ms))
