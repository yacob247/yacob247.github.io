from __future__ import annotations

import json
import re
import socket
import ssl
from datetime import datetime, timezone
from urllib.parse import urlparse

import httpx

CHALLENGE_MARKERS = {
    "cloudflare": ("checking your browser", "just a moment", "cf-chl-", "attention required"),
    "captcha": ("captcha", "recaptcha", "hcaptcha", "turnstile"),
    "generic_access_denied": ("access denied", "request blocked", "automated requests"),
}

def inspect_tls(host: str, port: int = 443, timeout: float = 8.0) -> dict:
    context = ssl.create_default_context()
    try:
        with socket.create_connection((host, port), timeout=timeout) as raw:
            with context.wrap_socket(raw, server_hostname=host) as conn:
                cert = conn.getpeercert()
                not_after = cert.get("notAfter")
                expiry = ssl.cert_time_to_seconds(not_after) if not_after else None
                return {
                    "version": conn.version(),
                    "cipher": conn.cipher()[0] if conn.cipher() else None,
                    "certificate_subject": cert.get("subject"),
                    "certificate_issuer": cert.get("issuer"),
                    "certificate_expires": datetime.fromtimestamp(expiry, timezone.utc).isoformat() if expiry else None,
                    "certificate_valid": True,
                }
    except (OSError, ssl.SSLError, ValueError) as exc:
        return {"certificate_valid": False, "error": str(exc)}

def diagnose(url: str, timeout: float = 15.0) -> dict:
    parsed = urlparse(url)
    if parsed.scheme not in {"http", "https"} or not parsed.hostname:
        raise ValueError("Provide a complete HTTP or HTTPS URL.")
    headers = {"User-Agent": "BAST-CDN-Diagnostics/0.2 (transparent diagnostic client)", "Accept": "text/html,application/xhtml+xml,*/*"}
    with httpx.Client(follow_redirects=True, timeout=timeout, headers=headers) as client:
        response = client.get(url)
    text = response.text[:500_000].lower() if "text" in response.headers.get("content-type", "") or "html" in response.headers.get("content-type", "") else ""
    challenges = []
    for category, markers in CHALLENGE_MARKERS.items():
        hits = [marker for marker in markers if marker in text]
        if hits:
            challenges.append({"category": category, "markers": hits})
    edge_headers = {}
    for name in ("server", "via", "cf-ray", "cf-cache-status", "x-cache", "x-served-by", "x-sucuri-id", "x-amz-cf-id", "x-akamai-transformed"):
        if response.headers.get(name):
            edge_headers[name] = response.headers[name][:200]
    result = {
        "requested_url": url,
        "final_url": str(response.url),
        "status_code": response.status_code,
        "redirects": [{"status": item.status_code, "url": str(item.url)} for item in response.history],
        "content_type": response.headers.get("content-type"),
        "content_length": response.headers.get("content-length"),
        "edge_headers": edge_headers,
        "challenge_indicators": challenges,
        "tls": inspect_tls(parsed.hostname) if parsed.scheme == "https" else None,
        "client": "BAST-CDN-Diagnostics/0.2",
        "limitations": [
            "This reports the response received by this client; another browser, VPN or location may receive a different result.",
            "It does not compute or spoof JA4, canvas/WebGL fingerprints, browser identity or behavioural signals.",
            "It does not solve challenges or bypass access controls."
        ]
    }
    return result

def main(url: str, output: str | None = None) -> dict:
    result = diagnose(url)
    rendered = json.dumps(result, indent=2, ensure_ascii=False)
    print(rendered)
    if output:
        with open(output, "w", encoding="utf-8") as file:
            file.write(rendered + "\n")
    return result
