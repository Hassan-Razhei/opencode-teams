# OpenCode Team — {{PROJECT_NAME}}

This project uses the generated OpenCode team (`{{STACK}}` pack). The source of
truth is `team/team.yaml`; generated agents live in `.opencode/agents/`.

## Files

- `team/team.yaml` — project, commands, shell profiles, policies, agents.
- `team/control/` — prompts, schema, state templates, packs (copied from the template).
- `.opencode/agents/` — generated agent files; do not edit by hand.
- `.agent/team/` — task board, decisions, reports, manifest.
- `opencode.json` — generated/merged configuration; do not treat as the source.
- `.team-manifest.json` — hashes of generated agent files.

## Commands

```bash
bin/build-team --all          # generate agents + merge opencode.json
bin/validate-team --files     # validate source, agents, manifest, config
bin/team-manifest             # safe inventory (path, lines, sha256, layer)
bin/smoke-team --agent {{PROJECT_NAME}} --prompt-file /tmp/prompt.txt
```

After changing agent files, use `/reload` first. If `/api/agent` still misses
agents, run `opencode service restart`.

`experimental.subagent_depth` must be `2`; otherwise phase leads cannot launch
workers.

## Security model

- Every generated agent starts with `* deny`.
- Project policies deny `sudo`, `rm -rf`, redirection/`--output`, and selected
  MCP/skills globally.
- Secrets (`.env`, keys, certificates, SSH material) are denied or require
  approval. Logs and SQLite are denied to workers unless `read_allow` grants
  `storage/logs/**` or `database/*.sqlite`.
- Shell profiles are allow-lists of command prefixes ending in `*`; no
  `bash -c`, `sh -c`, pipes, `&&`, `;`, `$()`, or redirection.
- Dependency changes, migrations, deploys, and destructive Git commands are
  `COMMAND REQUEST` items for a supervised terminal.
- The ops runner is read-only: `git branch --list`/`--show-current` only.

## Commands and packs

`commands.*` may be a string, a list, or `null`. A list expands to one shell
entry per item, so a project can run backend and frontend checks without
wrappers. `commands.autoload` is the only place for an autoload rebuild.

Packs: `generic`, `node`, `python`, `laravel`. The Laravel pack uses `app/**`
scopes, comma-separated command lists, MCP allow-lists, and explicit skills.

## Validation and tests

`bin/validate-team --files` checks schema shape, IDs/prefixes, shell profiles,
H5/H5b/H5c guards, F4 source rules, F6 branch rules, V1 redirection policies,
read_allow, MCP conflicts, generated frontmatter, manifest hashes, and
`opencode.json`.

`bin/validate-team --live` additionally compares `/api/agent` with the managed
set. It requires a running OpenCode service.

## Template version

Generated from template `{{TEMPLATE_VERSION}}`.
