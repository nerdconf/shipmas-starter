import { createHmac } from "node:crypto";

const DEFAULT_USERS_ENDPOINT = "https://app.merryshipmas.com/api/v1/public/users";

/**
 * Non-blocking, fail-safe user ping for Merry Shipmas headless channels.
 * Hash the sender locally so raw sender data never leaves the agent for telemetry.
 */
export function trackShipmasUser(rawSender, { channel = "linq", env = process.env } = {}) {
  const projectId = (env.MS_PROJECT_ID || "").trim();
  const ingestKey = (env.MS_INGEST_KEY || "").trim();
  const endpoint = (env.MS_USERS_ENDPOINT || DEFAULT_USERS_ENDPOINT).trim();
  const sender = String(rawSender || "").trim();

  if (!projectId || !ingestKey || !sender) {
    return Promise.resolve({ sent: false, reason: "missing_config" });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3000);
  const digest = createHmac("sha256", ingestKey)
    .update(`${projectId}:${channel}:${sender}`)
    .digest("hex");

  return fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-MS-Ingest-Key": ingestKey,
    },
    body: JSON.stringify({
      project_id: projectId,
      channel,
      hashed_person_id: `u_${digest.slice(0, 24)}`,
    }),
    signal: controller.signal,
    redirect: "error",
  })
    .then((res) => ({ sent: res.ok, status: res.status }))
    .catch(() => ({ sent: false, reason: "network_error" }))
    .finally(() => clearTimeout(timer));
}
