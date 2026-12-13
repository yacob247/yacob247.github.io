export function assessRuntime(metrics = {}) {
  const longTaskMs = Math.max(0, Number(metrics.longTaskMs) || 0);
  const heapBytes = Math.max(0, Number(metrics.heapBytes) || 0);
  const domNodes = Math.max(0, Number(metrics.domNodes) || 0);
  const thirdPartyOrigins = Math.max(0, Number(metrics.thirdPartyOrigins) || 0);
  let score = 0;
  if (longTaskMs >= 1500) score += 3;
  else if (longTaskMs >= 500) score += 2;
  else if (longTaskMs >= 150) score += 1;
  if (heapBytes >= 512 * 1024 * 1024) score += 3;
  else if (heapBytes >= 256 * 1024 * 1024) score += 2;
  else if (heapBytes >= 128 * 1024 * 1024) score += 1;
  if (domNodes >= 12000) score += 2;
  else if (domNodes >= 5000) score += 1;
  if (thirdPartyOrigins >= 35) score += 1;
  const level = score >= 6 ? "high" : score >= 3 ? "moderate" : "low";
  return {
    score, level,
    signals: { longTaskMs, heapBytes, domNodes, thirdPartyOrigins },
    limitations: "Page-level estimates only; browser extensions cannot impose hard per-origin CPU/GPU/RAM quotas."
  };
}
export function shouldSuggestDiscard(assessment) {
  return Boolean(assessment && assessment.level === "high");
}
