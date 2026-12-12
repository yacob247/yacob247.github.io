// Server-observed: pageviews, gated_documents, consent_granted, consent_denied, origin_errors
// Client-reported: ad_script_loaded, ad_script_failed ("script file loaded", NOT "an ad was shown")
// Not measured: ad impressions, ad clicks.
export const METRICS = [
  "pageviews", "gated_documents", "consent_granted", "consent_denied",
  "origin_errors", "ad_script_loaded", "ad_script_failed",
];
export const NOT_MEASURED = ["ad_impressions", "ad_clicks"];

const utcDay = (d = new Date()) => d.toISOString().slice(0, 10);

export function countMetric(env, ctx, siteId, metric) {
  if (!METRICS.includes(metric)) return;
  const p = env.DB.prepare(
    `INSERT INTO metrics (site_id, day, metric, count) VALUES (?1, ?2, ?3, 1)
     ON CONFLICT(site_id, day, metric) DO UPDATE SET count = count + 1`
  )
    .bind(siteId, utcDay(), metric)
    .run()
    .catch((err) => console.error(JSON.stringify({ where: "metrics", message: err && err.message })));
  ctx.waitUntil(p);
}

export async function getAnalytics(env, siteId, days) {
  const since = utcDay(new Date(Date.now() - (days - 1) * 86400000));
  const { results } = await env.DB.prepare(
    "SELECT day, metric, count FROM metrics WHERE site_id = ?1 AND day >= ?2 ORDER BY day"
  )
    .bind(siteId, since)
    .all();
  const totals = Object.fromEntries(METRICS.map((m) => [m, 0]));
  const daily = {};
  for (const r of results) {
    totals[r.metric] = (totals[r.metric] || 0) + r.count;
    (daily[r.day] ||= {})[r.metric] = r.count;
  }
  return { days, since, totals, daily, notMeasured: NOT_MEASURED };
}
