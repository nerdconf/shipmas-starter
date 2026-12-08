# AGENTS.md

Operating rules for any coding agent editing this repository.

## Product Guardrails
- **Zero login wall on first try:** Anyone opening the live URL must be able to test the core product immediately without creating an account.
- **Sub-15s response SLA:** Every LLM or external tool call must enforce an explicit timeout (`<= 12s` inner timeout, `<= 15s` outer guard) and return a clear fallback reply on timeout.
- **No raw PII in logs or public mirrors:** Never store or expose raw phone numbers, emails, or sender addresses in public transcript endpoints or git commits.
- **No hardcoded secrets or retired models:** Always read API keys and `NEBIUS_MODEL_ID` from environment variables.

## Engineering Workflow
1. Read `PLAN.md` and `SHIP-LOG.md` before making architectural changes.
2. Keep dependencies minimal. Prefer standard library and platform primitives over heavy frameworks or managed databases you do not need.
3. Run syntax and smoke tests after every change before pushing to `main`.
4. After shipping any user-visible improvement, append a short entry to `SHIP-LOG.md` noting what changed and which user or peer feedback triggered it.

## Telemetry Contract
- Web pages include `<script defer src="https://app.merryshipmas.com/u.js" data-project="<slug>"></script>`.
- Headless channels (`linq`, `fetch`) ping `POST https://app.merryshipmas.com/api/v1/public/users` asynchronously with `X-MS-Ingest-Key` and never block user replies on telemetry failure.
