# Installation

1. Download or clone this repository.
2. Open `chrome://extensions` in Chrome or `edge://extensions` in Microsoft Edge.
3. Turn on **Developer mode**.
4. Choose **Load unpacked** and select the `BAST` folder (the folder containing `manifest.json`).
5. Pin BAST from the extension menu.
6. Grant HTTP/HTTPS site access to the sites you intend to manage. BAST requests broad site matching so one installed extension can work across ordinary websites; you remain in control of browser site-access permissions.
7. Open a website and select the BAST toolbar icon.

## Behaviour

- Monitoring is passive and local.
- Page protections are off until you enable them for that site's origin.
- Archive capture and price recording require an explicit action.
- The browser may restrict extension access on internal pages, extension stores, built-in PDF viewers, private browsing sessions or managed devices.
- This release does not install a native host, VPN, certificate, proxy or background system service.
