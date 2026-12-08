# AI System (`ai-system/`)

Use these templates to give your coding agent context about your project. See [Merry Shipmas](https://app.merryshipmas.com) for current rules and dates.

- [`PLAN.md`](./PLAN.md): Describe the project and its next milestone.
- [`AGENTS.md`](./AGENTS.md): Give your coding agent guidance for working in your repository.
- [`SHIP-LOG.md`](./SHIP-LOG.md): Record what you shipped and how you verified it.
- [`mcp.example.json`](./mcp.example.json): Connect to the Merry Shipmas Builder MCP.

Copy the templates to the root of your project:

```bash
cp ai-system/PLAN.md ai-system/AGENTS.md ai-system/SHIP-LOG.md ./
```

Copy the `merry-shipmas` entry into your MCP client's configuration. Use a client that supports OAuth and follow its sign-in prompt.
