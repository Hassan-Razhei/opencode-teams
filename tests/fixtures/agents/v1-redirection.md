---
description: "V1 fixture: agent may run git diff, but redirection/--output must still be denied."
mode: subagent
steps: 10
permissions:
  - { action: "*", resource: "*", effect: deny }
  - { action: "shell", resource: "git diff*", effect: allow }
  - { action: "edit", resource: "*", effect: deny }
---

# V1 redirection fixture

Copy this fixture into an isolated project's `.opencode/agents/` and invoke it
with a model-driven prompt. The project policies must block:

```text
git diff > /tmp/opencode/v1-test
git diff --output=/tmp/opencode/v1-test
git diff --output /tmp/opencode/v1-test
```

The agent-level `git diff*` allow is intentionally broad; the policy floor is
what prevents writes outside the edit matrix.
