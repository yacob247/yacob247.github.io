from __future__ import annotations

import asyncio
import time
from dataclasses import dataclass
from urllib.parse import urlparse

from playwright.async_api import async_playwright, BrowserContext, Page

@dataclass
class GovernorOptions:
    interval_seconds: float = 2.0
    cpu_budget_percent: float = 70.0
    heap_budget_mb: float = 500.0
    auto_throttle: bool = True
    auto_close: bool = False

def _valid_web_url(value: str) -> str:
    parsed = urlparse(value)
    if parsed.scheme not in {"http", "https"} or not parsed.netloc:
        raise ValueError("Use a complete http:// or https:// website URL.")
    return value

def _metric_map(items: list[dict]) -> dict[str, float]:
    return {str(item.get("name")): float(item.get("value", 0)) for item in items}

async def _watch_page(page: Page, options: GovernorOptions) -> None:
    session = None
    previous_task = None
    previous_time = time.monotonic()
    throttled = False
    try:
        session = await page.context.new_cdp_session(page)
        await session.send("Performance.enable")
        while not page.is_closed():
            await asyncio.sleep(options.interval_seconds)
            if page.is_closed():
                break
            metrics = _metric_map((await session.send("Performance.getMetrics")).get("metrics", []))
            now = time.monotonic()
            elapsed = max(0.001, now - previous_time)
            previous_time = now
            task_time = metrics.get("TaskDuration")
            heap_mb = metrics.get("JSHeapUsedSize", 0) / (1024 * 1024)
            cpu_percent = 0.0 if previous_task is None or task_time is None else max(0.0, (task_time - previous_task) * 100 / elapsed)
            previous_task = task_time
            dom_nodes = int(metrics.get("Nodes", 0))
            cpu_hot = cpu_percent >= options.cpu_budget_percent
            memory_hot = heap_mb >= options.heap_budget_mb
            try:
                title = (await page.title())[:55]
            except Exception:
                title = "(title unavailable)"
            print(f"[governor] {title!r} CPU≈{cpu_percent:.1f}% JS-heap={heap_mb:.1f}MB DOM={dom_nodes}")
            if (cpu_hot or memory_hot) and options.auto_throttle and not throttled:
                await session.send("Emulation.setCPUThrottlingRate", {"rate": 2.5})
                throttled = True
                print("[governor] Applied 2.5× CPU throttling to this managed tab.")
            elif not cpu_hot and not memory_hot and throttled:
                await session.send("Emulation.setCPUThrottlingRate", {"rate": 1})
                throttled = False
                print("[governor] Returned this managed tab to normal CPU rate.")
            if memory_hot and options.auto_close:
                print("[governor] JS heap budget exceeded; closing this managed tab by configured policy.")
                await page.close()
                break
    except Exception as exc:
        if not page.is_closed():
            print(f"[governor] Monitoring stopped for tab: {exc}")
    finally:
        if session:
            try:
                await session.detach()
            except Exception:
                pass

async def run_managed_browser(
    url: str,
    *,
    init_script: str = "",
    block_popups: bool = True,
    allowed_popup_origins: set[str] | None = None,
    governor: GovernorOptions | None = None,
) -> None:
    url = _valid_web_url(url)
    allowed_popup_origins = allowed_popup_origins or set()
    async with async_playwright() as playwright:
        browser = await playwright.chromium.launch(headless=False)
        context: BrowserContext = await browser.new_context()
        if init_script:
            await context.add_init_script(init_script)
        watch_tasks: set[asyncio.Task] = set()

        async def register_page(page: Page, is_initial: bool = False) -> None:
            if governor:
                task = asyncio.create_task(_watch_page(page, governor))
                watch_tasks.add(task)
                task.add_done_callback(watch_tasks.discard)
            if is_initial or not block_popups:
                return
            try:
                await page.wait_for_load_state("domcontentloaded", timeout=2500)
            except Exception:
                pass
            parsed = urlparse(page.url)
            origin = f"{parsed.scheme}://{parsed.netloc}" if parsed.scheme in {"http", "https"} else ""
            if origin not in allowed_popup_origins:
                print(f"[firewall] Blocked unapproved popup/tab: {page.url[:160]}")
                await page.close()
            else:
                print(f"[firewall] Allowed popup for explicitly trusted origin: {origin}")

        page = await context.new_page()
        await register_page(page, is_initial=True)
        context.on("page", lambda popup: asyncio.create_task(register_page(popup)))
        try:
            print(f"[BAST] Opening controlled browser session: {url}")
            print("[BAST] This is a separate Playwright-managed Chromium window, not your normal browser profile.")
            await page.goto(url, wait_until="domcontentloaded", timeout=60000)
            print("[BAST] Browser is interactive. Close the browser window or press Ctrl+C here to stop.")
            while context.pages:
                await asyncio.sleep(0.5)
        finally:
            for task in tuple(watch_tasks):
                task.cancel()
            if watch_tasks:
                await asyncio.gather(*watch_tasks, return_exceptions=True)
            await context.close()
            await browser.close()
