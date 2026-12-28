# Connector modules

Each real plugin gets one local JavaScript module named after its catalogue id.

Example:
- Catalogue id: sample-service
- Module path: ./connectors/sample-service.js

Copy ../connectors/template.js into a new file, update its provider-specific logic, and add the matching entry to ../catalog.json.

Required export:
- async connect({ plugin, config, signal }) returns { connected: true } only after the provider connection succeeds.

Optional exports:
- async disconnect({ plugin }) clears the provider connection.
- async getStatus({ plugin }) returns { connected: true|false }.

Do not put secrets in these files. They are public client-side code. Use OAuth Authorization Code with PKCE where supported, or route private-key operations through the existing Apps Script backend.
