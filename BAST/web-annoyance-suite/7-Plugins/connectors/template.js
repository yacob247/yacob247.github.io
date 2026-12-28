/**
 * Connector starter template.
 *
 * Copy this file to connectors/<plugin-id>.js and implement the provider flow.
 * This file deliberately does not contain a real API endpoint or credentials.
 */

export async function connect({ plugin, config, signal }) {
  void config;
  void signal;
  throw new Error(
    "Connector " + plugin.id + " is a template. Add the provider's real authentication and connection flow first."
  );
}

export async function disconnect({ plugin }) {
  // Add the provider's sign-out or token-revocation flow when supported.
  return { disconnected: true, pluginId: plugin.id };
}

export async function getStatus() {
  return { connected: false };
}
