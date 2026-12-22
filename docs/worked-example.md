# Worked Example: Auditing a Real-World MCP Server

This walkthrough audits the official public [`@modelcontextprotocol/server-filesystem`](https://www.npmjs.com/package/@modelcontextprotocol/server-filesystem) server using `npx` — no API keys, accounts, or local setup required.

## 1. Run `mcp-scope inspect`

```bash
npx @ha282504/mcp-scope inspect -- npx -y @modelcontextprotocol/server-filesystem /tmp
```

## 2. Real Output

```text
mcp-scope v0.9.0  |  secure-filesystem-server@2.5.0
------------------------------------------------------------------------
  Health Score : 94/100 (Grade A)    Transport: stdio    Duration: 1441ms
  Capabilities : 18 tools, 0 resources, 0 prompts
  Token Cost   : ~6,085 tokens/turn (avg 338/tool, est. ~$54.77/mo @ 100 turns/day)
  Findings     : 0 critical, 0 high, 1 medium, 0 low

Top Context Token Consumers
------------------------------------------------------------------------
  edit_file                    594 tok  [#-------------]  9.8%  (desc:191 schema:387)
  read_media_file              497 tok  [#-------------]  8.2%  (desc:120 schema:360)
  directory_tree               489 tok  [#-------------]  8.0%  (desc:121 schema:350)
  search_files                 473 tok  [#-------------]  7.8%  (desc:121 schema:335)
  read_text_file               417 tok  [#-------------]  6.9%  (desc:156 schema:244)
  list_directory_with_sizes    337 tok  [#-------------]  5.5%  (desc:124 schema:193)
  move_file                    326 tok  [#-------------]  5.4%  (desc:85 schema:225)
  append_file                  314 tok  [#-------------]  5.2%  (desc:81 schema:216)
  list_directory               290 tok  [#-------------]  4.8%  (desc:119 schema:153)
  delete_directory             285 tok  [#-------------]  4.7%  (desc:111 schema:155)
  ... and 8 more tool(s)

Audit Findings
------------------------------------------------------------------------
  MEDIUM   TOK-002 tool:edit_file
           Tool "edit_file" consumes ~594 tokens (threshold: 500).
           Fix: Shorten verbose descriptions, remove redundant examples, or simplify large nested schemas.

------------------------------------------------------------------------
  STATUS: PASSED (advisory — pass --fail-on <severity> to fail CI)
```

## 3. How to Read the Report

- **Health Score (`94/100, Grade A`)**: Overall score weighted across security, schema, and token-efficiency findings. Zero critical/high findings means no tool-poisoning or prompt-injection patterns were detected.
- **Token Cost (`~6,085 tokens/turn`)**: Every time an LLM client loads this server, all 18 tool definitions are injected into the context window. The top 5 tools alone account for ~41% of the server's token budget.
- **Audit Findings (`TOK-002`)**: `edit_file` exceeds the default 500-token single-tool threshold (`desc: 191`, `schema: 387`).

## 4. How to Fix the Top Finding (`TOK-002`)

1. **If you own the server**: Trim verbose parameter descriptions and redundant examples in the `edit_file` input schema (387 tokens are in the JSON schema alone), then re-run `mcp-scope inspect` to verify it drops below 500 tokens.
2. **If you consume the third-party server in CI**: Enforce a budget or tune the per-tool threshold via CLI flags or `mcp-scope.config.json`:

```bash
# Fail CI on any high/critical security regression while tracking token budget
npx @ha282504/mcp-scope inspect --fail-on high --max-tokens 7000 -- \
  npx -y @modelcontextprotocol/server-filesystem /tmp
```
