# Laravel pack report

Date: 2026-12-10
Target: `/tmp/opencode/report-laravel` (isolated bootstrap)
Template: `control/templates/packs/laravel.yaml`

## Bootstrap and validation

```bash
node bin/init-team --name=app-entity --stack=laravel --target=/tmp/opencode/report-laravel
cd /tmp/opencode/report-laravel
node bin/validate-team --files
```

Result: 34 agents; `0 error(s), 0 warning(s)`.

## Pack checks

- `project.source_roots`: `app`, `tests`, `config`, `routes`, `resources`,
  `database`.
- Worker scopes use `app/**` (not `src/**`).
- `commands.test`: `php artisan test` + `npm run test:run`.
- `commands.lint`: `vendor/bin/pint --dirty --format agent` +
  `npx --no-install eslint`.
- `commands.static`: `vendor/bin/phpstan analyse` +
  `npx --no-install tsc --noEmit`.
- `commands.build`: `npm run build`.
- `commands.deps`: `composer show` + `npm ls --depth=0`.
- `commands.autoload`: `composer dump-autoload`; it appears in the implement
  profile only, and the validator accepts it through the `autoload` source.
- `commands.ops_read_only` adds `php artisan queue:failed*` and
  `php artisan route:list*`.
- `forbidden` adds `php artisan config:show*`, `php artisan migrate*`,
  `php artisan db:*`, `php artisan tinker*`, `php artisan queue:work*`, and
  `php artisan serve*`.
- MCP allow-list: `database-schema`, `search-docs`, `get-absolute-url`.
- MCP denies: `database-query`, `read-log-entries`, `last-error`, `browser-logs`.
- Skills: 5 explicit implementer skills; no `skill: *`.
- `team-specialist-observability` has `read_allow: ["storage/logs/**"]`.
- `team-verify-ops` uses the ops profile and has the safe branch commands.

## Not executed live

- The MCP tool deny override was not run against a live server; the generated
  `policies` and `mcp.allow` rules are present and validated. Use
  `tests/fixtures/mcp/mock.md` or the live Laravel MCP server for the runtime
  probe.
- Model-driven test/lint/static commands were not executed; the generated shell
  rules were validated statically.
