# OpenCode Team Template

A generic, reusable OpenCode V2 agent-team scaffold. It generates a per-project
leader, five phase leads, and 28 workers from a single `team/team.yaml`, with
explicit allow-lists and a small policy floor.

The template is stack-neutral. Packs add project commands and scopes:

- `generic` — no stack commands; the team is read-only until configured.
- `node` — `npm run` scripts and `npx --no-install`.
- `python` — `pytest`, `ruff`, `mypy`, `pip list`.
- `laravel` — `app/**` scopes, `php artisan` diagnostics, MCP allow-list,
  and explicit skills.

## Quick start

```bash
mkdir -p /path/to/project
node bin/init-team --name=app-entity --stack=generic --target=/path/to/project
```

`init-team` is non-destructive by default. If `team/team.yaml` exists it stops;
use `--merge` (inject missing keys) or `--force` (overwrite after backup). A
backup is written to `.team-backup/<timestamp>/` unless `--no-backup` is given.

It copies `control/` and the runtime scripts into the project, writes
`.agent/team` templates, adds a protected block to `AGENTS.md`, updates
`.gitignore`, then runs `build-team --all` and `validate-team --files`.

## Commands

```bash
bin/build-team --all          # generate .opencode/agents + merge opencode.json
bin/build-team --only=app-entity,team-lead-analysis
bin/build-team --phase=implementation
bin/build-team --all --prune  # remove agents listed in the old manifest only
bin/validate-team --files     # source + generated files + manifest + config
bin/validate-team --live      # also compare /api/agent managed set
bin/team-manifest             # safe inventory: path, lines, sha256, layer
bin/smoke-team --agent app-entity --prompt-file /tmp/prompt.txt
```

After changing agent files, use `/reload` first. If `/api/agent` still misses
agents, run `opencode service restart`. `experimental.subagent_depth` must be
`2`; the default `1` blocks phase leads from launching workers.

## Global plugin package

`packages/opencode-team/` is an OpenCode plugin package that registers the
global team at runtime:

- `global-app-entity` (primary)
- 33 `global-team-*` agents
- a safe `team_manifest` tool

It uses `ctx.agent.transform` and `ctx.tool.transform`; no agent files are
copied. Install it under `~/.config/opencode/plugins/opencode-team/`, run
`npm install`, and add `./plugins/opencode-team` to the global `plugins` array.
Keep `experimental.subagent_depth: 2` in the global config.

The package does not set `default_agent`, add global permissions/policies, or
change Build/Plan.

Install the published package:

```bash
opencode plugin add opencode-global-team
```

Keep `experimental.subagent_depth: 2` in the global config. The repository
remains the source; local installation is supported for development.

## Development

```bash
cd packages/opencode-team
npm ci
npm run build:agents   # regenerate agents.json from the template source
npm run check:agents   # fail if agents.json is stale
npm test
```

Project-aware behavior is implemented in `packages/opencode-team/src/project.js`:
when a location has `team/team.yaml`, the plugin adds that project's commands,
source roots, and context to the global agents. Unsafe commands are filtered
before they become shell permissions.

CI runs the template invariants, package tests, generated-agent drift check, and
`npm pack --dry-run`.

## Layout

```text
opencode-team-template/
├── control/
│   ├── prompts/{leader,phase-lead,worker-*}.md
│   ├── schemas/team.schema.json
│   ├── state/{task,board,board-phase,report,command-request}.md
│   └── templates/
│       ├── packs/{generic,node,python,laravel}.yaml
│       └── project-README.md
├── bin/{init-team,build-team,validate-team,smoke-team,team-manifest}
├── bin/lib/team-lib.js
├── bin/vendor/js-yaml/       # vendored MIT parser, no npm install needed
└── tests/fixtures/
```

A bootstrapped project gets `team/control/`, `bin/` runtime scripts,
`.opencode/agents/`, `.agent/team/`, `AGENTS.md`, and `opencode.json`.

## Team shape

- 1 leader (`project.name`, primary agent).
- 5 phase leads: discovery, analysis, specialists, implementation, verification.
- 28 workers: scanners, analysts, implementers, verifiers, one ops runner.
- Depth 2: leader → phase lead → worker.
- Fast path: baseline, backend analysis, backend implementation, tests, runner, ops.
- Shared read-only runner: `team-verify-ops`.

## Security model

Every generated agent starts with:

```yaml
- { action: "*", resource: "*", effect: "deny" }
```

Only explicit rules are added. The project floor (`policies`) denies:

- `sudo`,
- `rm -rf`,
- shell redirection and `--output`,
- effective MCP server/tool denies,
- selected skills (for example `browser`).

Secrets (`.env`, keys, certificates, SSH material) are denied in agent rules and
covered by top-level `base_permissions`. Logs and SQLite are denied per agent;
only observability/runtime workers get `read_allow` for `storage/logs/**`.

Shell profiles are lists of prefixes ending in `*`. Lists in `commands.*` expand
to one entry per item, so backend and frontend commands can coexist without
`bash -c`, pipes, `&&`, `;`, or `$()`. `commands.autoload` is the only source for
an autoload rebuild; dependency installs/updates and destructive Git commands
are rejected by the validator and the runtime allow-list.

`npm run` moves trust to `package.json` scripts; review them. `npx`/`npm exec`
(and `pnpm dlx`/`yarn dlx`/`bunx`) require `--no-install` or `--offline`.

## Configuration ownership

`opencode.json` is generated/merged from `team/team.yaml`, not hand-edited.
Generated entries are appended after existing ones so a generated deny wins
(last-match). If an existing `default_agent` differs, the builder keeps it and
warns. `experimental.subagent_depth` is set to `2`.

## Tests and fixtures

- `tests/fixtures/agents/policy-allow-shell.md` — H3/R4 policy override fixture.
- `tests/fixtures/mcp/mock.md` — R3 mock-MCP fixture guidance.

The validator covers: schema shape, IDs/prefixes, phase mapping, fast path,
shared subagents, C2 shell-policy invariant, H5 forbidden, H5b dependency guard,
H5c runner guard, F4 autoload source, F6 branch guard, V1 redirection policy,
F1 read_allow, R10 MCP conflicts, generated frontmatter, manifest hashes, and
`opencode.json` merge/depth.

## Design notes

- Agent IDs come from flat file names; `name:` in frontmatter is not used.
- The template generates a per-project leader. The optional npm plugin registers
  a namespaced global leader (`global-app-entity`) and `global-team-*` agents,
  so it can coexist with per-project teams.
- `policies` has four independent categories: `shell`, `stack`, `mcp`, `skills`.
- The policy floor is intentionally small and cannot be widened by an agent.
- `bin/team-manifest` is the only supported inventory/hash helper; it excludes
  secrets, logs, SQLite, and uploads.
- Reports are unique per task/phase/agent/wave to avoid write collisions.
