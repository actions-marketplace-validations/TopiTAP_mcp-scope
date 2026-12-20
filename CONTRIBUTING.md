# Contributing to `mcp-scope`

Thank you for your interest in contributing to `mcp-scope`!

## Development Setup

Requirements:
- Node.js >= 20.0.0
- npm >= 10.0.0

```bash
git clone https://github.com/TopiTAP/mcp-scope.git
cd mcp-scope
npm install
npm run test:ts
```

## Architecture Overview

- `src/client/` — MCP transport clients (JSON-RPC 2.0 over stdio)
- `src/analyzer/` — Token profiler, JSON Schema linter, and security/tool-poisoning scanner
- `src/config/` — MCP client configuration file parser and auditor
- `src/reporters/` — Output formatters (`terminal`, `json`, `markdown`, `sarif`)
- `src/cli.ts` — CLI entry point and argument parsing
- `src/index.ts` — Programmatic TypeScript/JavaScript API

## Design Principles

1. **Zero runtime dependencies:** Keep `dependencies` empty in `package.json`. Use built-in Node.js APIs.
2. **Deterministic & testable:** Every new lint or security rule must include both positive (flagged) and negative (clean) unit tests.
3. **Clear rule IDs:** Follow the naming pattern:
   - `SEC-xxx` — Security & tool-poisoning rules
   - `SCHEMA-xxx` — MCP spec & JSON Schema rules
   - `TOK-xxx` — Context token budget & bloat rules
   - `CFG-xxx` — Client configuration audit rules

## Good First Issues

New contributors are welcome. Look for issues labeled `good first issue` or `help wanted`, or start with small, self-contained improvements such as:
- Adding a missing test case (positive and negative) for an existing rule
- Tightening an unclear rule `suggestion` or error message
- Improving docs, examples, or fixture manifests

Questions and ideas are welcome in [GitHub Discussions](https://github.com/TopiTAP/mcp-scope/discussions). Open an issue before starting larger changes so we can align on scope.

## Adding a New Rule

1. Pick a category and unused ID (`SEC-xxx`, `SCHEMA-xxx`, `TOK-xxx`, or `CFG-xxx`).
2. Add the `RuleDefinition` to `ALL_RULES` in `src/analyzer/` (or `src/config/` for `CFG` rules) with a clear title, severity, and description.
3. Implement the detection logic in the matching analyzer, returning `Finding` objects with `ruleId`, `category`, `severity`, `target`, `message`, and a helpful `suggestion`.
4. Wire the rule into the relevant scan path so it runs for `inspect`, `scan`, and `audit-config` where applicable.
5. Add unit tests in `test/` covering a positive case (rule fires) and a negative case (clean input), plus any edge cases.
6. Document the rule in the `Built-in Rules` table in `README.md` and note it under `Unreleased` in `CHANGELOG.md`.
7. Run the gates below.

## Pull Request Checklist

- [ ] Run `npm run typecheck` and `npm run test:ts` locally
- [ ] Run the self-audit gate: `npm run build`, then `node dist/cli.js inspect --no-config --max-tokens 1500 --fail-on low -- node dist/cli.js mcp`
- [ ] Add unit tests for new rules, transports, or bug fixes
- [ ] Update `README.md` or `CHANGELOG.md` if behavior or CLI flags change
- [ ] Keep commits focused with clear messages
