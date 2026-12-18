# ENVIZION Modular AI Service

Status: Planned. No AI provider or model credentials are connected in Stage 1.

## Architecture

The shared AI infrastructure will contain a model registry, provider adapters, request manager, prompt loader, context manager, tool registry, permission validator, usage tracker, audit log and budget controls.

Each application owns its own:
- system-prompt.md;
- tools.json;
- context-schema.json;
- permissions.json;
- prompt version and tests.

The active application's prompt is loaded only when that application is open. Do not load every application prompt into a single global instruction.

## Tool execution

AI output is not an authority. A proposed action is validated against the application's tool schema and then checked again by the backend against the current user, business, installation, entitlement and permission state.

Sensitive or irreversible operations require explicit user confirmation. The backend must record the action and its actor. The model must never receive raw secrets or unrestricted database access.

## Providers and cost controls

Support external providers and locally hosted models through a common adapter contract. Credentials remain server-side. Track model, application, user, business, request status, token usage and configured budget without recording unnecessary sensitive prompt content.
