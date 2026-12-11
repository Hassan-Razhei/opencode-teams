# Changelog

## 0.1.1 — 2026-12-11

- Generate `packages/opencode-team/src/agents.json` from the template source
  instead of maintaining a hand-written snapshot.
- Add `check:agents` and run it in CI.
- Add `.github/workflows/ci.yml` for template invariants, package tests,
  generated-agent drift, and `npm pack` verification.
- Make the global plugin project-aware: read `team/team.yaml` from the current
  location, add project commands to the right agents, add project source roots
  for implementers, and append project context to system prompts.
- Filter unsafe project commands before granting shell permissions.
- Add unit tests for project configuration, command expansion, security
  filtering, and edit-root ordering.

## 0.1.0 — 2026-12-10

- First public npm release.
- 34 global agents: leader, 5 phase leads, 28 workers.
- `team_manifest` tool.
- Per-agent shell security floor; no global policies.
