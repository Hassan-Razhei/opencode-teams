# Tests

## Static invariants

```bash
node --test tests/invariants.test.js
```

Covers the four packs and the validator guards: H5, H5b, H5c, F4, F6, V1,
C2, F1 read_allow, R10, list expansion, and null commands.

## Template bootstrap

```bash
mkdir -p /tmp/opencode/team-check
node bin/init-team --name=app-entity --stack=generic --target=/tmp/opencode/team-check
cd /tmp/opencode/team-check
node bin/validate-team --files
```

Expected: 34 agents, 0 errors, 0 warnings. `--merge` on an existing project
must create a `.team-backup/<timestamp>/` and preserve `.agent/team` state.

## Live registration

```bash
cd /path/to/project
node bin/validate-team --files --live
```

The live check first uses `/api/agent`. If the endpoint is empty for a fresh
location, it verifies the agent files and creates a registration probe session
for every managed agent with `opencode api --standalone`.

## Fixtures

- `fixtures/agents/policy-allow-shell.md` — an isolated agent that tries to
  allow `rm -rf`; the project policy must still deny it.
- `fixtures/agents/v1-redirection.md` — an isolated agent that may run
  `git diff*`; redirection/`--output` must still be denied by policy.
- `fixtures/mcp/mock.md` — guidance for a mock MCP server / tool deny test.

## Global plugin package

`packages/opencode-team/` registers the team through the OpenCode plugin API.
Install it under `~/.config/opencode/plugins/opencode-team/`, run `npm install`,
and add `./plugins/opencode-team` to the global `plugins` array. Keep
`experimental.subagent_depth: 2`.

No global default/policies/permissions. See `reports/global-install.md` and
`packages/opencode-team/README.md`.

## Reports

See `reports/` for the app-entity, Laravel pack, node fixture, and global
install results.
