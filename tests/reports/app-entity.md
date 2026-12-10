# app-entity — generic pack report

Date: 2026-12-10
Stack: `generic`
Project: `/home/z/Documents/0-project/app-entity`
Template: `/home/z/Documents/0-project/opencode-team-template`

## Bootstrap

```bash
node bin/init-team --name=app-entity --stack=generic --target=/home/z/Documents/0-project/app-entity
```

Result:

- 34 generated agents: 1 leader + 5 phase leads + 28 workers.
- `default_agent: app-entity`.
- `experimental.subagent_depth: 2`.
- `opencode.json`: 10 base permissions + 6 policies (sudo, rm -rf, `>`, `--output=`, `--output `, browser skill).
- `.team-manifest.json`: 34 agent hashes.
- `.agent/team/` templates present; `.team-backup/` and `.agent/team/` added to `.gitignore`.
- `AGENTS.md` contains the protected `opencode-team` block.

## Validation

```bash
cd /home/z/Documents/0-project/app-entity
node bin/validate-team --files
node bin/validate-team --files --live
```

Result: `0 error(s), 0 warning(s)` for both.

`--live` fallback: `/api/agent` is empty for a fresh location in this
environment, so the validator verified the 34 files and created a registration
probe session for each managed agent with `opencode api --standalone`. All 34
agents were registrable.

## Security checks

- First permission of every generated agent: `* deny`.
- `execute`, web/browser, and `external_directory` are denied.
- `*.env`, `.env.*`, keys, PEM, SSH material, `.git/objects/**`, logs, and SQLite
  are denied per agent.
- Only `team-discovery-runtime` and `team-specialist-observability` have
  `read_allow: ["storage/logs/**"]`; the allow is rendered after the deny.
- `ops_read_only` uses `git branch --list*` and `git branch --show-current*`,
  not `git branch*`.
- `policies.shell` denies `sudo`, `rm -rf`, `>`, `--output=`, and `--output `.
- Dependency installs/updates, autoload outside `commands.autoload`, and
  destructive Git commands are rejected by the source validator.
- `commands.*` are null in the generic pack; profiles keep only Git/read-only
  entries. The leader must treat G4/G5 as `NOT_CONFIGURED`.

## Invariant tests

```bash
cd /home/z/Documents/0-project/opencode-team-template
node --test tests/invariants.test.js
```

Result: 15 passed, 0 failed. Covers all four packs, H5, H5b, H5c, F4, F6, V1,
C2, F1 read_allow, R10, list expansion, and null commands.

## Live policy probes

An isolated project (`/tmp/opencode/policy-live`) was bootstrapped from the
template and given the `policy-allow-shell.md` fixture. A model-driven shell
call was attempted:

```text
rm -rf /tmp/opencode/policy-test-nonexistent
```

Result: `Blocked by configuration policy` (H3/R4). No deletion occurred.

A second isolated fixture (`tests/fixtures/agents/v1-redirection.md`) allowed
`git diff*` and attempted:

```text
git diff > /tmp/opencode/v1-test
git diff --output=/tmp/opencode/v1-test
git diff --output /tmp/opencode/v1-test
```

All three were blocked by configuration policy (V1). No file was created.

## Not executed live

- A model-driven G4/G5 `NOT_CONFIGURED` gate conversation was not run; the
  board/leader templates contain the status and the rule.

## R2 merge smoke

A temporary `opencode.json` with `shell:sudo * allow` was merged. The generated
`deny` was appended after the allow, and the final last-match result was deny.
Repeated builds are idempotent: generated rules are de-duplicated and appear
exactly once.
