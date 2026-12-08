# Nebius Token Factory Drop-In (`nebius-open/`)

Clean TypeScript and Python OpenAI-SDK adapters for the **Run it on open models** Power-Up.

## Rules baked in

1. **Base URL:** Always points to `https://api.tokenfactory.nebius.com/v1`.
2. **Env-driven model ID:** Always reads `NEBIUS_MODEL_ID` from `.env` using a live model from the Nebius Token Factory catalog. Never hardcode retired models.
3. **Visible runtime proof:** Every completion returns `{ model, latencyMs, tokensPerSec }`. Render `<NebiusModelBadge />` (React), `renderNebiusBadgeHtml()` (plain HTML), or `format_telemetry_json()` (Python API) so judges see real runtime proof in your product.

## Quickstart

```bash
cp .env.example .env
# Edit .env with your NEBIUS_API_KEY and an active NEBIUS_MODEL_ID
```

### TypeScript (`ts/`)

```ts
import OpenAI from "openai";
import { completeWithNebius, getOpenAIClientOptions } from "./ts/nebius";

// Option A: Drop directly into the official OpenAI SDK
const client = new OpenAI(getOpenAIClientOptions());

// Option B: Zero-dependency helper with built-in 12s timeout + latency telemetry
const result = await completeWithNebius("Summarize these 3 release notes.");
console.log(result.text, result.telemetry);
```

Render the runtime badge in React (`ts/NebiusModelBadge.tsx`):

```tsx
import { NebiusModelBadge } from "./ts/NebiusModelBadge";

<NebiusModelBadge telemetry={result.telemetry} />
```

### Python (`python/`)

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
# TypeScript (Node 24+)
node ts/smoke.test.ts

# Python
python3 -m py_compile python/nebius_client.py python/test_smoke.py
python3 python/test_smoke.py
```

Need help? Ask in Slack `#nebius`.
