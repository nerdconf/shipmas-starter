# Nebius Token Factory Drop-In (`nebius-open/`)

Clean TypeScript and Python OpenAI-SDK adapters for the **Run it on open models** Power-Up.

## Rules baked in

1. **Base URL:** Always points to `https://api.tokenfactory.nebius.com/v1`.
2. **Model ID:** Set `NEBIUS_MODEL_ID` to an active model from the Nebius Token Factory catalog.
3. **Visible runtime proof:** Every completion returns `{ model, latencyMs, tokensPerSec }`. Render `<NebiusModelBadge />` (React, accepts both camelCase and `toNebiusTelemetryJson()` snake_case), `renderNebiusBadgeHtml()` (plain HTML), or `format_telemetry_json()` (Python API) so judges see real runtime proof in your product.

## Quickstart

```bash
cp .env.example .env
# Edit .env with your NEBIUS_API_KEY and an active NEBIUS_MODEL_ID
```

The adapters read environment variables. Load `.env` before you run your code.

### TypeScript / Next.js App Router (`ts/`)

If copying into a Next.js, Vite, or React app, copy **only** `ts/nebius.ts`, `ts/badge-helper.ts`, and `ts/NebiusModelBadge.tsx` (do not copy `ts/package.json` or `ts/smoke.test.ts`). Install `openai` (`npm i openai`) only if you use Option A (`getOpenAIClientOptions()`).

Keep `nebius.ts` strictly server-side (Route Handler or Server Action, never a `"use client"` component):

```ts
// app/api/generate/route.ts (Server-only)
import { completeWithNebius } from "@/lib/nebius";
import { toNebiusTelemetryJson } from "@/lib/badge-helper";

export async function POST(req: Request) {
  const { prompt } = await req.json();
  const result = await completeWithNebius(prompt);
  return Response.json({
    text: result.text,
    telemetry: toNebiusTelemetryJson(result.telemetry),
  });
}
```

Render the runtime badge in your React component (`NebiusModelBadge.tsx` works with either `result.telemetry` or `data.telemetry` from JSON):

```tsx
import { NebiusModelBadge } from "@/components/NebiusModelBadge";

<NebiusModelBadge telemetry={data.telemetry} />
```

Using the official OpenAI SDK instead:

```ts
import OpenAI from "openai";
import { getOpenAIClientOptions } from "@/lib/nebius";

const client = new OpenAI(getOpenAIClientOptions());
```

Running standalone TypeScript scripts directly in Node 22.18.0+: `node --env-file=.env your-script.ts`.

### Python (`python/`)

In Bash, load your own `.env` with `set -a; source .env; set +a` before you start Python.

```python
from nebius_client import complete_with_nebius, create_openai_client, format_telemetry_json

# Option A: Official OpenAI Python SDK pointed at Nebius Token Factory
client = create_openai_client()

# Option B: Direct helper with latency telemetry + JSON badge payload
result = complete_with_nebius("Summarize these 3 release notes.")
print(result["text"])
print(format_telemetry_json(result))
```

## Verify with automated smoke tests

```bash
# TypeScript (Node 22.18.0+)
node ts/smoke.test.ts

# Python
python3 -m py_compile python/nebius_client.py python/test_smoke.py
python3 python/test_smoke.py
```

Need help? Ask in `#help-nebius` at [merryshipmas.com/chat](https://merryshipmas.com/chat).
