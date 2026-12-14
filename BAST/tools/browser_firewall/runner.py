from __future__ import annotations

import asyncio
from urllib.parse import urlparse

from bast_core.browser import run_managed_browser
from .policy import DEFAULT_POLICY, build_init_script

def _normalise_origin(value: str) -> str:
    parsed = urlparse(value)
    if parsed.scheme not in {"http", "https"} or not parsed.netloc:
        raise ValueError(f"Allowed popup origin must be an HTTP(S) origin: {value}")
    return f"{parsed.scheme}://{parsed.netloc}"

def browse(url: str, allowed_popups: list[str] | None = None, history_limit: int = 20) -> None:
    initial_origin = _normalise_origin(url)
    allowed = sorted({initial_origin, *[_normalise_origin(item) for item in (allowed_popups or [])]})
    policy = {**DEFAULT_POLICY, "history_limit_per_minute": history_limit}
    script = build_init_script(policy, allowed)
    asyncio.run(run_managed_browser(
        url, init_script=script, block_popups=True, allowed_popup_origins=set(allowed)
    ))
