export const DEFAULT_FIREWALL_POLICY = Object.freeze({
  normalizeScroll: false, restoreContextMenu: false,
  restoreCopy: false, restoreSelection: false
});
export function mergeFirewallPolicy(input = {}) {
  return {
    normalizeScroll: input.normalizeScroll === true,
    restoreContextMenu: input.restoreContextMenu === true,
    restoreCopy: input.restoreCopy === true,
    restoreSelection: input.restoreSelection === true
  };
}
export function describeFirewallPolicy(policy = {}) {
  const enabled = Object.entries(mergeFirewallPolicy(policy))
    .filter(([, value]) => value).map(([key]) => key);
  return {
    enabled, count: enabled.length,
    note: "Best-effort page-level protection. It cannot override browser security boundaries or guarantee control over every site's scripts."
  };
}
