const DEFAULT_USERS_ENDPOINT = "https://app.merryshipmas.com/api/v1/public/users";

/**
 * Non-blocking, fail-safe user ping for Merry Shipmas headless channels.
 * Server hashes person_id using MS_USERS_SALT; no raw PII is stored.
 */
export function trackShipmasUser(personId, { channel = "linq", env = process.env } = {}) {
  const projectId = (env.MS_PROJECT_ID || "").trim();
  const ingestKey = (env.MS_INGEST_KEY || "").trim();
  const endpoint = (env.MS_USERS_ENDPOINT || DEFAULT_USERS_ENDPOINT).trim();
  const sender = String(personId || "").trim();

  if (!projectId || !ingestKey || !sender) {
    return Promise.resolve({ sent: false, reason: "missing_config" });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3000);

  return fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-MS-Ingest-Key": ingestKey,
    },
    body: JSON.stringify({
      project_id: projectId,
      channel,
      person_id: sender,
    }),
    signal: controller.signal,
  })
    .then((res) => ({ sent: res.ok, status: res.status }))
    .catch(() => ({ sent: false, reason: "network_error" }))
    .finally(() => clearTimeout(timer));
}
