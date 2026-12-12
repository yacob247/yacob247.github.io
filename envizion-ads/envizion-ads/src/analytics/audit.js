export async function audit(env, { actorType, actorId = null, siteId = null, action, detail = null }) {
  try {
    await env.DB.prepare(
      "INSERT INTO audit_log (ts, actor_type, actor_id, site_id, action, detail) VALUES (?1, ?2, ?3, ?4, ?5, ?6)"
    )
      .bind(new Date().toISOString(), actorType, actorId, siteId, action, detail ? JSON.stringify(detail).slice(0, 1000) : null)
      .run();
  } catch (err) {
    console.error(JSON.stringify({ where: "audit", message: err && err.message }));
  }
}

export async function listAudit(env, siteId, limit = 50) {
  const { results } = await env.DB.prepare(
    "SELECT ts, actor_type, action, detail FROM audit_log WHERE site_id = ?1 ORDER BY id DESC LIMIT ?2"
  )
    .bind(siteId, limit)
    .all();
  return results.map((r) => ({ time: r.ts, actor: r.actor_type, action: r.action, detail: r.detail ? JSON.parse(r.detail) : null }));
}
