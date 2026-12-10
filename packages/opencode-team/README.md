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

## First publish

The package lives in:

```text
https://github.com/Hassan-Razhei/opencode-teams
```

Trusted publishing requires the package to exist. Publish `0.1.0` once with
interactive npm login and 2FA:

```bash
cd packages/opencode-team
npm login --auth-type=web
npm publish --access public
```

Then configure trusted publishing for future CI releases:

```bash
npm trust github opencode-global-team \
  --file publish.yml \
  --repo Hassan-Razhei/opencode-teams \
  --allow-publish \
  --yes
```

This requires npm >= 11.15.0, write access to the package, and account-level
2FA.

After that, `.github/workflows/publish.yml` publishes on a `v*` tag with OIDC
and provenance; no `NPM_TOKEN` is needed.

```bash
git tag v0.1.1
git push origin v0.1.1
```

## Why not NPM_TOKEN?

npm is restricting tokens that bypass 2FA: account changes from Aug 2026 and
direct publishing from Jan 2027. Trusted publishing via GitHub Actions OIDC
avoids long-lived publish tokens.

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
