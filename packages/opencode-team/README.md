# opencode-global-team

An OpenCode plugin package that registers the global team at runtime:

- `global-app-entity` (primary leader)
- 33 `global-team-*` phase leads and workers
- a safe `team_manifest` tool

It does not copy agent files, set a default agent, or add global policies.
Build/Plan remain unchanged.

## Install from npm

```bash
opencode plugin add opencode-global-team
```

After `opencode plugin add`, the global config contains:

```json
{
  "$schema": "https://opencode.ai/config.json",
  "experimental": { "subagent_depth": 2 },
  "plugins": ["opencode-global-team"]
}
```

`subagent_depth: 2` is required for the leader → phase lead → worker chain. The
plugin API cannot set it.

## Install from source

```bash
mkdir -p ~/.config/opencode/plugins/opencode-team
cp -r package.json package-lock.json src ~/.config/opencode/plugins/opencode-team/
cd ~/.config/opencode/plugins/opencode-team
npm install
```

Then use `"plugins": ["./plugins/opencode-team"]` in the global config.

Check:

```bash
opencode plugin list
opencode api get /api/agent
```

`global-app-entity` should be primary; the `global-team-*` agents should be
subagents.

## Project-aware configuration

When the plugin loads in a location with `team/team.yaml`, it reads the project
commands and source roots and adapts the global team at runtime:

- implementers gain `test`, `lint`, `static`, `build`, and `autoload` shell
  allows from `commands.*`;
- verifiers gain test/static/build;
- the static specialist gains static/lint;
- baseline gains test/static/deps;
- ops/runtime/observability gain `ops_read_only`;
- implementers gain edit access for the project's source roots (for example
  `app/**` in a Laravel project);
- the project name, stack, source roots, and commands are appended to each
  agent's system context.

Security denies (`sudo`, `rm -rf`, redirection, `--output`) are inserted before
the project allows, so they still win.

Without `team/team.yaml`, the team falls back to the generic read-only profile
and `COMMAND REQUEST`.

## Generated agents

`src/agents.json` is generated from the template source, not edited by hand:

```bash
npm run build:agents
npm run check:agents
```

`build:agents` runs `bin/build-team` in a temporary project, adds the
`team_manifest` permission and the shell security floor, and writes the JSON.
`check:agents` fails if the committed file is stale. CI runs both the check and
the package tests.

## Package and releases

The published npm package is `opencode-global-team`. The GitHub repository is
the source and release history.

Update an installation:

```bash
opencode plugin update opencode-global-team
```

Or pin a version:

```bash
opencode plugin add opencode-global-team@0.1.2
```

## Security

Each agent carries its own permissions, including shell denies for `sudo`,
`rm -rf`, redirection, and `--output`. There are no global policies, so Build,
Plan, and manual sessions in other projects are unaffected.

The `team_manifest` tool scans `ctx.location.directory`, reads
`team/team.yaml` when present (otherwise default source roots), and excludes
`.env`, keys, certificates, SSH material, logs, SQLite, vendor, node_modules,
and build output.

## Project-specific commands

If a project has no `team/team.yaml`, the global team stays stack-neutral:
test/lint/static/build commands are not configured, and implementers use
edit/read tools plus `COMMAND REQUEST`.

For full generated state (`bin/`, prompts, manifests) run `init-team` /
`build-team` in that project; the global plugin remains available everywhere.
The plugin reads only `team/team.yaml`; it does not generate project files.
