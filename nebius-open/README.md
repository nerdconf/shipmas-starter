# Nebius Token Factory Drop-In (`nebius-open/`)

Clean TypeScript and Python OpenAI-SDK adapters for the **Run it on open models** Power-Up.

## Rules baked in

1. **Base URL:** Always points to `https://api.tokenfactory.nebius.com/v1`.
2. **Model ID:** Set `NEBIUS_MODEL_ID` to an active model from the Nebius Token Factory catalog.
3. **Visible runtime proof:** Every completion returns `{ model, latencyMs, tokensPerSec }`. Render `<NebiusModelBadge />` (React), `renderNebiusBadgeHtml()` (plain HTML), or `format_telemetry_json()` (Python API) so judges see real runtime proof in your product.

## Quickstart

```bash
cp .env.example .env
# Edit .env with your NEBIUS_API_KEY and an active NEBIUS_MODEL_ID
```

The adapters read environment variables. Load `.env` before you run your code.

### TypeScript (`ts/`)

Use Node 22.18.0 or later for native TypeScript. Start your entry point with `node --env-file=.env your-script.ts`.

```ts
import OpenAI from "openai";
import { completeWithNebius, getOpenAIClientOptions } from "./ts/nebius.ts";

// Option A: Drop directly into the official OpenAI SDK
const client = new OpenAI(getOpenAIClientOptions());

// Option B: Zero-dependency helper with built-in 12s timeout + latency telemetry
const result = await completeWithNebius("Summarize these 3 release notes.");
console.log(result.text, result.telemetry);
```

Render the runtime badge in React (`ts/NebiusModelBadge.tsx`):

```tsx
import { NebiusModelBadge } from "./ts/NebiusModelBadge.tsx";

<NebiusModelBadge telemetry={result.telemetry} />
```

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
