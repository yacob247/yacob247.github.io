# Privacy model

- No external analytics, telemetry collector, remote API or cloud archive is configured.
- Resource summaries are held in the extension service worker's memory and are not uploaded.
- Local snapshots and price observations are stored in `chrome.storage.local`.
- Snapshot capture is user-initiated. The sanitizer removes scripts, forms, inputs, frames, embedded objects, inline event handlers, style attributes and external resource references. The snapshot may still contain visible personal text, so do not archive confidential, account, medical, financial or otherwise sensitive pages.
- Price observations are user-initiated and require a user-confirmed label and amount.
- The extension does not read cookies, passwords, payment forms, local storage belonging to websites, or browser history.
- URL query strings and fragments are stripped before storing page and failure references.
- The broad HTTP/HTTPS host permission is required for the one-extension, all-ordinary-sites integration model. The browser displays and controls that permission. You may restrict site access from the extension's browser settings.
- No fingerprint spoofing, behavioural impersonation or CAPTCHA bypass is performed.

To clear BAST data, open the extension's details in the browser and use its storage/site-data controls, or remove the extension. A dedicated in-product data manager is planned for a later release.
