import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const MAX_TURNS = 5;
const EMAIL_RE = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;
const PHONE_RE = /(?:\+?\d[\d\s().-]{7,}\d)/g;

let memoryTurns = [];
const processHmacKey = crypto.randomBytes(32);

export function sanitizeText(input) {
  const raw = String(input ?? "").trim();
  if (!raw) return "";
  return raw
    .replace(EMAIL_RE, "[redacted-email]")
    .replace(PHONE_RE, "[redacted-phone]")
    .slice(0, 500);
}

export function anonymizeSender(sender, env = process.env) {
  if (!sender) return "guest";
  const key = env.TRANSCRIPT_HMAC_KEY?.trim() || env.MS_INGEST_KEY?.trim() || processHmacKey;
  const digest = crypto
    .createHmac("sha256", key)
    .update(`transcript:${sender}`)
    .digest("hex")
    .slice(0, 24);
  return `user-${digest}`;
}

function loadFromFile(filePath) {
  try {
    if (!fs.existsSync(filePath)) return [];
    const parsed = JSON.parse(fs.readFileSync(filePath, "utf8"));
    return Array.isArray(parsed) ? parsed.slice(-MAX_TURNS) : [];
  } catch {
    return [];
  }
}

function saveToFile(filePath, turns) {
  try {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(turns, null, 2), "utf8");
  } catch {
    // Non-fatal on read-only serverless filesystems.
  }
}

export function appendTurn(turn, env = process.env) {
  const filePath = env.TRANSCRIPT_FILE || "";
  const current = filePath ? loadFromFile(filePath) : memoryTurns;

  const entry = {
    id: crypto.randomUUID(),
    at: new Date().toISOString(),
    channel: turn.channel === "web" ? "web" : "linq",
    senderTag: anonymizeSender(turn.sender, env),
    userText: sanitizeText(turn.userText),
    replyText: sanitizeText(turn.replyText),
    model: String(turn.model || "unconfigured"),
    latencyMs: Number.isFinite(turn.latencyMs) ? Math.max(0, Math.round(turn.latencyMs)) : 0,
    tokensPerSec: Number.isFinite(turn.tokensPerSec) ? Number(turn.tokensPerSec.toFixed(1)) : null,
  };

  const next = [...current, entry].slice(-MAX_TURNS);
  memoryTurns = next;
  if (filePath) {
    saveToFile(filePath, next);
  }
  return entry;
}

export function listTurns(env = process.env) {
  const filePath = env.TRANSCRIPT_FILE || "";
  if (filePath) {
    memoryTurns = loadFromFile(filePath);
  }
  return memoryTurns.slice(-MAX_TURNS);
}

export function resetStore(env = process.env) {
  memoryTurns = [];
  const filePath = env.TRANSCRIPT_FILE || "";
  if (filePath && fs.existsSync(filePath)) {
    try {
      fs.unlinkSync(filePath);
    } catch {
      // Ignore cleanup errors.
    }
  }
}
