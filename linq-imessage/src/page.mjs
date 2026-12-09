function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function renderCompanionPage({ env = process.env, turns = [] } = {}) {
  const title = (env.APP_TITLE || "My Linq iMessage Agent").trim();
  const tagline = (
    env.APP_TAGLINE ||
    "Text one request. Get the job finished inside iMessage with zero downloads or sign-up."
  ).trim();
  const rawPhone = (env.NEXT_PUBLIC_LINQ_PHONE || "").trim();
  const smsPhone = rawPhone.replace(/[^\d+]/g, "");
  const smsHref = `sms:${smsPhone}?&body=START`;
  const fetchHandle = (env.NEXT_PUBLIC_FETCH_HANDLE || "").trim().replace(/^@/, "");
  const msAppOrigin = (env.MS_APP_ORIGIN || "https://app.merryshipmas.com").replace(/\/+$/, "");
  const projectSlug = (env.MS_PROJECT_SLUG || "").trim();
  const telemetryScript = projectSlug
    ? `<script defer src="${escapeHtml(msAppOrigin)}/u.js" data-project="${escapeHtml(projectSlug)}"></script>`
    : "";
  const modelLabel = (
    env.NEBIUS_MODEL_ID ||
    env.NEBIUS_MODEL ||
    "set NEBIUS_MODEL_ID in .env"
  ).trim();

  const latest = turns.length > 0 ? turns[turns.length - 1] : null;
  const badgeText = latest
    ? `${latest.model} | ${latest.latencyMs} ms${latest.tokensPerSec ? ` | ${latest.tokensPerSec} tok/s` : ""}`
    : `${modelLabel} | waiting for first turn`;

  const initialTurnsHtml = turns.length
    ? turns
        .slice()
        .reverse()
        .map(
          (t) => `<article class="turn">
  <div class="turn-meta">
    <span>${escapeHtml(t.channel)} | ${escapeHtml(t.senderTag)}</span>
    <span>${escapeHtml(t.model)} | ${escapeHtml(t.latencyMs)} ms</span>
  </div>
  <p class="msg-user"><strong>In:</strong> ${escapeHtml(t.userText)}</p>
  <p class="msg-reply"><strong>Out:</strong> ${escapeHtml(t.replyText)}</p>
</article>`
        )
        .join("\n")
    : `<p class="empty">No turns yet. Tap Text on iMessage or run a live test below.</p>`;

  const fetchLinkHtml = fetchHandle
    ? `<a class="btn-secondary" href="https://asi1.ai/ai/${encodeURIComponent(fetchHandle)}" target="_blank" rel="noopener noreferrer">Open @${escapeHtml(fetchHandle)} on ASI:One</a>`
    : "";
  const smsLinksHtml = rawPhone
    ? `<a class="btn-primary" id="sms-cta" href="${escapeHtml(smsHref)}">Text on iMessage (${escapeHtml(rawPhone)})</a>
        <button class="btn-secondary" type="button" id="copy-phone" data-phone="${escapeHtml(rawPhone)}">Copy number</button>`
    : "";

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(title)}</title>
  ${telemetryScript}
  <style>
    :root {
      --bg: #ffffff;
      --ink: #111318;
      --muted: #525866;
      --line: #e4e7ec;
      --accent: #0f766e;
      --surface: #f8fafc;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: var(--bg);
      color: var(--ink);
      line-height: 1.5;
    }
    main {
      max-width: 760px;
      margin: 0 auto;
      padding: 40px 20px 64px;
    }
    header {
      border-bottom: 1px solid var(--line);
      padding-bottom: 24px;
      margin-bottom: 24px;
    }
    h1 {
      margin: 0 0 8px;
      font-size: 32px;
      letter-spacing: -0.02em;
    }
    .tagline {
      margin: 0 0 20px;
      color: var(--muted);
      font-size: 17px;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      align-items: center;
    }
    .btn-primary {
      display: inline-block;
      background: var(--accent);
      color: #ffffff;
      text-decoration: none;
      font-weight: 600;
      padding: 12px 18px;
      border-radius: 8px;
      border: 0;
      cursor: pointer;
    }
    .btn-secondary {
      display: inline-block;
      background: var(--surface);
      color: var(--ink);
      text-decoration: none;
      font-weight: 600;
      padding: 11px 16px;
      border-radius: 8px;
      border: 1px solid var(--line);
      cursor: pointer;
    }
    .note {
      margin: 12px 0 0;
      font-size: 13px;
      color: var(--muted);
    }
    .badge {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      margin-top: 16px;
      padding: 6px 12px;
      border-radius: 999px;
      background: var(--surface);
      border: 1px solid var(--line);
      font-size: 13px;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    }
    section {
      margin-top: 28px;
    }
    h2 {
      font-size: 18px;
      margin: 0 0 12px;
    }
    form {
      display: flex;
      gap: 8px;
      margin-bottom: 16px;
    }
    input[type="text"] {
      flex: 1;
      padding: 10px 12px;
      border: 1px solid var(--line);
      border-radius: 8px;
      font-size: 15px;
    }
    .turn {
      background: var(--surface);
      border: 1px solid var(--line);
      border-radius: 10px;
      padding: 14px 16px;
      margin-bottom: 12px;
    }
    .turn-meta {
      display: flex;
      justify-content: space-between;
      gap: 12px;
      font-size: 12px;
      color: var(--muted);
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      margin-bottom: 8px;
    }
    .msg-user, .msg-reply {
      margin: 4px 0;
      font-size: 15px;
    }
    .empty {
      color: var(--muted);
      font-size: 14px;
    }
  </style>
</head>
<body>
  <main>
    <header>
      <h1>${escapeHtml(title)}</h1>
      <p class="tagline">${escapeHtml(tagline)}</p>
      <div class="actions">
        ${smsLinksHtml}
        ${fetchLinkHtml}
      </div>
      ${rawPhone ? '<p class="note">Send <code>START</code> from your phone first so the Linq sandbox can reply.</p>' : ""}
      <div class="badge" id="nebius-badge">Model: ${escapeHtml(badgeText)}</div>
    </header>

    <section>
      <h2>Non-iPhone judge test</h2>
      <form id="brain-form">
        <input type="text" id="brain-input" placeholder="Try a request directly from desktop or Android..." maxlength="2000" required />
        <button class="btn-primary" type="submit">Run</button>
      </form>
      <p class="note" id="brain-status" aria-live="polite"></p>
    </section>

    <section>
      <h2>Live sanitized transcript (last 5 turns, zero PII)</h2>
      <div id="turns">${initialTurnsHtml}</div>
    </section>
  </main>

  <script>
    const copyBtn = document.getElementById("copy-phone");
    if (copyBtn) {
      copyBtn.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(copyBtn.dataset.phone || "");
          copyBtn.textContent = "Copied";
          setTimeout(() => { copyBtn.textContent = "Copy number"; }, 1500);
        } catch {}
      });
    }

    function escapeClient(s) {
      return String(s ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;");
    }

    const localTurns = [];

    function renderTurns(turns) {
      const container = document.getElementById("turns");
      const badge = document.getElementById("nebius-badge");
      if (!turns || turns.length === 0) {
        container.innerHTML = '<p class="empty">No turns yet. Tap Text on iMessage or run a live test below.</p>';
        return;
      }
      const latest = turns[turns.length - 1];
      if (badge && latest) {
        const tps = latest.tokensPerSec ? " | " + latest.tokensPerSec + " tok/s" : "";
        badge.textContent = "Model: " + latest.model + " | " + latest.latencyMs + " ms" + tps;
      }
      container.innerHTML = turns.slice().reverse().map((t) =>
        '<article class="turn">' +
          '<div class="turn-meta">' +
            '<span>' + escapeClient(t.channel) + ' | ' + escapeClient(t.senderTag) + '</span>' +
            '<span>' + escapeClient(t.model) + ' | ' + escapeClient(t.latencyMs) + ' ms</span>' +
          '</div>' +
          '<p class="msg-user"><strong>In:</strong> ' + escapeClient(t.userText) + '</p>' +
          '<p class="msg-reply"><strong>Out:</strong> ' + escapeClient(t.replyText) + '</p>' +
        '</article>'
      ).join("");
    }

    function mergeTurns(serverTurns) {
      const byId = new Map();
      for (const t of [...(serverTurns || []), ...localTurns]) {
        if (t && t.id) byId.set(t.id, t);
      }
      return Array.from(byId.values())
        .sort((a, b) => String(a.at || "").localeCompare(String(b.at || "")))
        .slice(-5);
    }

    async function refreshTurns() {
      try {
        const res = await fetch("/api/turns");
        if (!res.ok) return;
        const data = await res.json();
        const serverTurns = Array.isArray(data.turns) ? data.turns : [];
        const merged = mergeTurns(serverTurns);
        if (merged.length > 0) renderTurns(merged);
      } catch {}
    }

    const form = document.getElementById("brain-form");
    const statusEl = document.getElementById("brain-status");
    if (form) {
      form.addEventListener("submit", async (e) => {
        e.preventDefault();
        const input = document.getElementById("brain-input");
        const prompt = (input.value || "").trim();
        if (!prompt) return;
        input.disabled = true;
        if (statusEl) statusEl.textContent = "Running...";
        try {
          const res = await fetch("/api/brain", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ text: prompt }),
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) {
            if (statusEl) statusEl.textContent = "Request failed: " + (data.error || "HTTP " + res.status);
            return;
          }
          if (data.turn) {
            localTurns.push(data.turn);
            if (localTurns.length > 5) localTurns.shift();
            renderTurns(mergeTurns([]));
          }
          input.value = "";
          if (statusEl) statusEl.textContent = "";
          await refreshTurns();
        } catch {
          if (statusEl) statusEl.textContent = "Network error while contacting /api/brain.";
        } finally {
          input.disabled = false;
        }
      });
    }

    setInterval(refreshTurns, 4000);
  </script>
</body>
</html>`;
}
