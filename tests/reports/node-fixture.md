# Node fixture report

Date: 2026-12-10
Target: `/tmp/opencode/report-node` (isolated bootstrap)
Template: `control/templates/packs/node.yaml`

## Bootstrap and validation

```bash
node bin/init-team --name=app-entity --stack=node --target=/tmp/opencode/report-node
cd /tmp/opencode/report-node
node bin/validate-team --files
```

Result: 34 agents; `0 error(s), 0 warning(s)`.

## Checks

- `project.stack: node`.
- `commands.test`: `npm run test:run`.
- `commands.lint`: `npm run lint`.
- `commands.static`: `npx --no-install tsc --noEmit`.
- `commands.build`: `npm run build`.
- `commands.deps`: `npm ls --depth=0`.
- `commands.autoload`: null; the implement profile has no autoload entry.
- Generated agents contain no Laravel/Artisan/PHPStan/Pint/Composer terms.
- `npm` is expected in this pack and is allowed by the leakage check for
  non-generic stacks.
- `experimental.subagent_depth: 2`; `default_agent: app-entity`.
- The generated deploy is idempotent; repeated `build-team --all` keeps 6
  policies and 10 base permissions.
