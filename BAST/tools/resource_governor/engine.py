from __future__ import annotations

import asyncio
from bast_core.browser import GovernorOptions, run_managed_browser

def evaluate_pressure(cpu_percent: float, heap_mb: float, cpu_budget: float, heap_budget_mb: float) -> dict:
    cpu_hot = cpu_percent >= cpu_budget
    heap_hot = heap_mb >= heap_budget_mb
    return {
        "cpu_over_budget": cpu_hot,
        "heap_over_budget": heap_hot,
        "pressure": "high" if cpu_hot and heap_hot else "elevated" if cpu_hot or heap_hot else "normal"
    }

def watch(
    url: str,
    *,
    interval: float = 2.0,
    cpu_budget: float = 70.0,
    heap_budget_mb: float = 500.0,
    auto_throttle: bool = True,
    auto_close: bool = False,
) -> None:
    if interval < 0.5 or interval > 60:
        raise ValueError("Sampling interval must be between 0.5 and 60 seconds.")
    if not 1 <= cpu_budget <= 1000:
        raise ValueError("CPU budget must be between 1 and 1000 percent of one renderer core.")
    if heap_budget_mb < 32:
        raise ValueError("JavaScript heap budget must be at least 32 MB.")
    options = GovernorOptions(
        interval_seconds=interval,
        cpu_budget_percent=cpu_budget,
        heap_budget_mb=heap_budget_mb,
        auto_throttle=auto_throttle,
        auto_close=auto_close,
    )
    asyncio.run(run_managed_browser(url, governor=options))
