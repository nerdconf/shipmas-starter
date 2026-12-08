import type { NebiusTelemetry } from "./nebius.ts";

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function formatNebiusBadgeText(telemetry: NebiusTelemetry): string {
  const parts = [telemetry.model, `${telemetry.latencyMs} ms`];
  if (telemetry.tokensPerSec !== null) {
    parts.push(`${telemetry.tokensPerSec} tok/s`);
  }
  return `Nebius Token Factory | ${parts.join(" | ")}`;
}

export function toNebiusTelemetryJson(telemetry: NebiusTelemetry): {
  provider: "nebius-token-factory";
  model: string;
  latency_ms: number;
  tokens_per_sec: number | null;
  badge_text: string;
} {
  return {
    provider: telemetry.provider,
    model: telemetry.model,
    latency_ms: telemetry.latencyMs,
    tokens_per_sec: telemetry.tokensPerSec,
    badge_text: formatNebiusBadgeText(telemetry),
  };
}

export function renderNebiusBadgeHtml(telemetry: NebiusTelemetry): string {
  const label = escapeHtml(formatNebiusBadgeText(telemetry));
  return `<span data-nebius-badge="true" style="display:inline-flex;align-items:center;gap:6px;padding:4px 10px;border-radius:999px;border:1px solid #d0d5dd;background:#f8fafc;color:#111318;font:12px/1.4 ui-monospace,SFMono-Regular,Menlo,monospace;">${label}</span>`;
}
