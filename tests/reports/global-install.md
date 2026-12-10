# Global plugin install report

Date: 2026-12-10
Package: `packages/opencode-team` (npm name: `opencode-global-team`)
Installed at: `/home/z/.config/opencode/plugins/opencode-team`
Global config: `/home/z/.config/opencode/opencode.json`

## How it works

The package is an OpenCode plugin with a server part. Its `setup(ctx)`:

- registers 34 agents through `ctx.agent.transform`:
  - `global-app-entity` (primary)
  - 33 `global-team-*` phase leads and workers
- registers a `team_manifest` tool through `ctx.tool.transform`.

No agent Markdown files are copied. The file-based install under
`~/.config/opencode/agents/` was removed; a backup remains in
`~/.config/opencode/.team-backup/<timestamp>/`.

## Global config

```json
{
  "$schema": "https://opencode.ai/config.json",
  "experimental": { "subagent_depth": 2 },
  "plugins": ["./plugins/opencode-team"]
}
```

No global `default_agent`, `permissions`, `policies`, `model`, or `instructions`.
Build remains the default; Build/Plan remain unchanged.

## Verification

- `opencode plugin list` shows `opencode.team` as a local plugin.
- `/api/agent` returns 41 agents: 7 built-ins + 34 plugin agents.
- `global-app-entity` is `primary`; 33 subagents.
- Session creation succeeded for `global-app-entity`,
  `global-team-lead-discovery`, and `global-team-impl-backend`.
- `opencode run --agent global-app-entity` returned `GLOBAL-PLUGIN-OK`.
- `global-team-discovery-architecture` called the `team_manifest` tool and
  returned the correct file count.
- `global-team-impl-backend` attempted `git diff > /tmp/...`; the shell call was
  denied and no file was created.
- EntityRev still exposes `app-lead`, `build`, and `plan`; the plugin agents
  coexist without local changes.

## Security

Each plugin agent carries its own permissions, including:

```text
* deny
shell sudo* deny
shell rm -rf* deny
shell *>* deny
shell *--output=* deny
shell *--output * deny
```

No global policies are added. The `team_manifest` tool is granted only to
`global-team-discovery-architecture`; it scans `ctx.location.directory`,
excludes secrets/logs/SQLite/vendor/build output, and returns
`path, lines, sha256, layer`.

## Publishing

The package is intended to publish through npm Trusted Publishing (OIDC) from
GitHub Actions. The first `0.1.0` publish is interactive with npm login + 2FA;
after that `npm trust github` configures the workflow and tags publish without
long-lived tokens.

## Limitations

- The plugin cannot set `experimental.subagent_depth`; it remains a config line.
- The global team is stack-neutral; project test/lint/static/build commands are
  not configured. Use `COMMAND REQUEST` or per-project `init-team`.
- Plugin code runs in the OpenCode server; install only trusted packages.
