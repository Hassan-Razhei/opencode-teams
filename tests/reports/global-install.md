# Global install report

Date: 2026-12-10
Source project: `/home/z/Documents/0-project/app-entity`
Global root: `/home/z/.config/opencode`

## Installed

- 34 agents:
  - `global-app-entity` (primary)
  - 33 `global-team-*` agents (phase leads and workers)
- `~/.config/opencode/bin/team-manifest`
- `~/.config/opencode/bin/vendor/js-yaml`
- `~/.config/opencode/opencode.json`

## Global config

```json
{
  "$schema": "https://opencode.ai/config.json",
  "experimental": { "subagent_depth": 2 }
}
```

No global `default_agent`, `permissions`, `policies`, `model`, or `instructions`
were added. Build remains the default; Build/Plan remain unchanged.

## Namespacing

All team IDs use `global-`, so they do not collide with EntityRev's
`app-lead`/`team-*` or with project-local teams:

```text
global-app-entity
global-team-lead-discovery
global-team-discovery-architecture
global-team-impl-backend
global-team-verify-ops
...
```

## Security

The policy floor is embedded in each global agent's `permissions`, after its
shell allows:

```text
shell sudo* deny
shell rm -rf* deny
shell *>* deny
shell *--output=* deny
shell *--output * deny
```

No global `policies` were added, so Build/Plan/manual sessions in other
projects are not restricted by the team floor.

The global `team-manifest` path is absolute in the discovery-architecture
prompt and shell allow.

## Verification

- Fresh empty project `/tmp/opencode/global-use`:
  - session creation succeeded for `global-app-entity`,
    `global-team-lead-discovery`, `global-team-impl-backend`,
    `global-team-verify-ops`.
  - `opencode run --agent global-app-entity` returned `GLOBAL-OK`.
- EntityRev:
  - `global-app-entity`, `app-lead`, `build`, and `plan` all registered.
  - No local EntityRev files were changed.
- Redirection probe:
  - `global-team-impl-backend` attempted `git diff > /tmp/opencode/global-redir-test`.
  - Result: `Permission denied: shell`; no file created.
- `~/.config/opencode/opencode.json` contains only schema + depth.
- No `global-global-*` IDs were produced.
- `/api/agent` at `/home/z` now returns 41 agents: 7 built-ins + 34
  global agents. `global-app-entity` is in the primary list; the
  `global-team-*` agents are subagents.

## Notes

The global team is stack-neutral: test/lint/static/build commands are not
configured, so implementers use edit/read tools and `COMMAND REQUEST`. For
project-specific commands and state, run `init-team`/`build-team` in that
project; the global team remains available everywhere.
