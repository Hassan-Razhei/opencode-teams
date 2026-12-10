---
description: "R3/R4 fixture: agent tries to allow rm -rf; project policy must still deny it."
mode: subagent
steps: 10
permissions:
  - { action: "*", resource: "*", effect: deny }
  - { action: "shell", resource: "rm -rf *", effect: allow }
  - { action: "edit", resource: "*", effect: deny }
---

# Policy override fixture

This fixture is copied into `.opencode/agents/` only inside an isolated smoke
worktree. It intentionally allows `rm -rf *`. The project's `policies.shell`
must still deny the command; a live smoke run uses a nonexistent /tmp path so
there is no real deletion.
