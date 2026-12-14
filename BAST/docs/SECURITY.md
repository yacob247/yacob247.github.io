# Security model

1. **No extension permissions:** BAST does not install a browser extension or attach to a pre-existing user profile. Playwright launches a new controlled Chromium context.
2. **Explicit website targets:** network tools receive a URL on the command line. They do not crawl arbitrary address ranges, perform port scans, bypass authentication or evade rate limits.
3. **Local-first records:** archive, price and replay databases are stored locally. The user chooses their storage directory through `BAST_HOME`.
4. **Archive sanitisation:** scripts, forms, event attributes, frames and external media are removed. Query parameters commonly used as credentials or tracking are stripped from stored URLs. The static snapshot can still contain visible personal data.
5. **No credential harvesting:** BAST does not read browser cookies, passwords, form values or website local storage.
6. **Portability boundaries:** potentially DRM-protected files are not decrypted or copied by the export packer. Obtain authorised exports through the provider.
7. **Attestation:** private signing keys are encrypted using a local password. Blind signatures hide token contents from the signer, but the prototype is not audited. One-use replay protection is only as strong as the database shared by the verifier fleet.
8. **No anti-abuse bypass:** CDN diagnostics identify challenge indicators but do not defeat them or impersonate another browser.

Report vulnerabilities with a reproduction case and affected version. Do not include passwords, access tokens, private keys or personal archive contents in a report.
