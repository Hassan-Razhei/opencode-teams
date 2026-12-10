# opencode-global-team

An OpenCode plugin package that registers the global team at runtime:

- `global-app-entity` (primary leader)
- 33 `global-team-*` phase leads and workers
- a safe `team_manifest` tool

It does not copy agent files, set a default agent, or add global policies.
Build/Plan remain unchanged.

## Install locally

```bash
mkdir -p ~/.config/opencode/plugins/opencode-team
cp -r package.json package-lock.json src ~/.config/opencode/plugins/opencode-team/
cd ~/.config/opencode/plugins/opencode-team
npm install
```

Add to `~/.config/opencode/opencode.json`:

```json
{
  "$schema": "https://opencode.ai/config.json",
  "experimental": { "subagent_depth": 2 },
  "plugins": ["./plugins/opencode-team"]
}
```

`subagent_depth: 2` is required for the leader → phase lead → worker chain. The
plugin API cannot set it.

Check:

```bash
opencode plugin list
opencode api get /api/agent
```

`global-app-entity` should be primary; the `global-team-*` agents should be
subagents.

## Publish

This package lives in:

```text
https://github.com/Hassan-Razhei/opencode-teams
```

The GitHub Actions workflow `.github/workflows/publish.yml` publishes on a
`v*` tag. Add an npm automation/granular token with publish permission as the
`NPM_TOKEN` repository secret, then push a tag:

```bash
git tag v0.1.0
git push origin v0.1.0
```

The workflow runs `npm ci`, `npm test`, and
`npm publish --access public --provenance`.

After publishing:

```bash
opencode plugin add opencode-global-team
```

Keep `@opencode/plugin` compatible with the OpenCode version you target.

## Security

Each agent carries its own permissions, including shell denies for `sudo`,
`rm -rf`, redirection, and `--output`. There are no global policies, so Build,
Plan, and manual sessions in other projects are unaffected.

The `team_manifest` tool scans `ctx.location.directory`, reads
`team/team.yaml` when present (otherwise default source roots), and excludes
`.env`, keys, certificates, SSH material, logs, SQLite, vendor, node_modules,
and build output.

## Project-specific commands

The global team is stack-neutral: test/lint/static/build commands are not
configured. Implementers use edit/read tools and `COMMAND REQUEST`. For
project-specific commands and state, run `init-team`/`build-team` in that
project; the global plugin remains available everywhere.
