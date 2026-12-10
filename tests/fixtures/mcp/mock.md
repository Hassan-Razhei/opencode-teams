# Mock MCP fixture

Use this fixture when a live MCP server is not available. The goal is to prove
that `policies.mcp.deny_tools` overrides an agent-level MCP allow.

Suggested mock server name: `mock`.

Suggested tool: `mock_echo`.

Expected pack policy:

```yaml
policies:
  mcp:
    deny_tools: ["mock_echo"]
```

Expected test:

1. Give an isolated fixture agent an allow rule for `mock_echo`.
2. Add `policies.mcp.deny_tools: ["mock_echo"]`.
3. Reload/restart and call the tool.
4. Expect a configuration-policy denial, not an agent allow.

Do not put this fixture in a production project. The generic project must not
enable a mock MCP server.
