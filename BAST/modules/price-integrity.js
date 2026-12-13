export function normalizePrice(value) {
  if (typeof value === "number" && Number.isFinite(value) && value >= 0) return value;
  if (typeof value !== "string") return null;
  const cleaned = value.trim().replace(/,/g, "").replace(/[^0-9.]/g, "");
  if (!cleaned || (cleaned.match(/\./g) || []).length > 1) return null;
  const amount = Number(cleaned);
  return Number.isFinite(amount) && amount >= 0 ? amount : null;
}
export function comparePrice(previous, current) {
  const before = normalizePrice(previous), after = normalizePrice(current);
  if (before === null || after === null) return null;
  const delta = Number((after - before).toFixed(2));
  const percentage = before === 0 ? null : Number(((delta / before) * 100).toFixed(2));
  return { previous: before, current: after, delta, percentage,
    direction: delta > 0 ? "increase" : delta < 0 ? "decrease" : "unchanged" };
}
export function priceKey(origin, label, currency = "AUD") {
  return [String(origin || "").toLowerCase(), String(label || "").trim().toLowerCase(), String(currency || "AUD").toUpperCase()].join("|");
}
