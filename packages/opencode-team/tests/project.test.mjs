import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { applyProjectConfig, loadProjectConfig } from "../src/project.js";

function tempProject() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "opencode-team-project-"));
  fs.mkdirSync(path.join(root, "team"), { recursive: true });
  fs.writeFileSync(
    path.join(root, "team", "team.yaml"),
    [
      "project:",
      "  name: sample",
      "  stack: laravel",
      "  source_roots: [app, resources, database, tests]",
      "commands:",
      "  test: [php artisan test, npm run test:run]",
      "  lint: [vendor/bin/pint --dirty --format agent]",
      "  static: [vendor/bin/phpstan analyse]",
      "  build: [npm run build]",
      "  autoload: [composer dump-autoload]",
      "  ops_read_only: [git status*, php artisan queue:failed*]",
      "",
    ].join("\n"),
    "utf8"
  );
  return root;
}

function fakeAgent(id, kind, shellProfile, permissions) {
  return {
    id,
    kind,
    shellProfile,
    description: id,
    mode: kind === "leader" ? "primary" : "subagent",
    steps: 10,
    permissions,
    system: "# Role\n",
  };
}

const base = [
  { action: "*", resource: "*", effect: "deny" },
  { action: "shell", resource: "*", effect: "deny" },
  { action: "shell", resource: "sudo*", effect: "deny" },
  { action: "shell", resource: "rm -rf*", effect: "deny" },
  { action: "shell", resource: "*>*", effect: "deny" },
  { action: "shell", resource: "*--output=*", effect: "deny" },
  { action: "shell", resource: "*--output *", effect: "deny" },
];

test("loadProjectConfig returns project commands", () => {
  const root = tempProject();
  const project = loadProjectConfig(root);
  assert.equal(project.name, "sample");
  assert.equal(project.stack, "laravel");
  assert.deepEqual(project.sourceRoots, ["app", "resources", "database", "tests"]);
  assert.equal(project.commands.test.length, 2);
});

test("loadProjectConfig returns null without team.yaml", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "opencode-team-empty-"));
  assert.equal(loadProjectConfig(root), null);
});

function implPermissions() {
  return [
    base[0],
    { action: "edit", resource: "*", effect: "deny" },
    { action: "edit", resource: "src/**", effect: "allow" },
    { action: "edit", resource: "tests/**", effect: "deny" },
    base[1],
    { action: "shell", resource: "git status*", effect: "allow" },
    ...base.slice(2),
  ];
}

test("applyProjectConfig adds project shell commands", () => {
  const project = loadProjectConfig(tempProject());
  const impl = fakeAgent("global-team-impl-backend", "worker", "implement", implPermissions());
  const [resolved] = applyProjectConfig([impl], project);
  for (const command of [
    "php artisan test*",
    "npm run test:run*",
    "vendor/bin/pint --dirty --format agent*",
    "vendor/bin/phpstan analyse*",
    "npm run build*",
    "composer dump-autoload*",
  ]) {
    assert.ok(
      resolved.permissions.some((rule) => rule.action === "shell" && rule.resource === command && rule.effect === "allow"),
      `missing shell allow ${command}`
    );
  }
  const lastRule = resolved.permissions[resolved.permissions.length - 1];
  assert.equal(lastRule.resource, "*--output *", "security denies must remain last");
});

test("applyProjectConfig adds project edit roots before deny_scope", () => {
  const project = loadProjectConfig(tempProject());
  const impl = fakeAgent("global-team-impl-backend", "worker", "implement", implPermissions());
  const [resolved] = applyProjectConfig([impl], project);
  const appIndex = resolved.permissions.findIndex((rule) => rule.action === "edit" && rule.resource === "app/**");
  const denyTestsIndex = resolved.permissions.findIndex((rule) => rule.action === "edit" && rule.resource === "tests/**" && rule.effect === "deny");
  assert.ok(appIndex !== -1, "missing app edit allow");
  assert.ok(appIndex < denyTestsIndex, "app allow must come before tests deny");
});

test("ops agent gets ops_read_only commands", () => {
  const project = loadProjectConfig(tempProject());
  const ops = fakeAgent("global-team-verify-ops", "worker", "ops", [
    ...base,
    { action: "shell", resource: "git status*", effect: "allow" },
  ]);
  const [resolved] = applyProjectConfig([ops], project);
  assert.ok(resolved.permissions.some((rule) => rule.resource === "php artisan queue:failed*" && rule.effect === "allow"));
});

test("no-shell agents do not gain shell", () => {
  const project = loadProjectConfig(tempProject());
  const coverage = fakeAgent("global-team-verify-coverage", "worker", "none", [...base]);
  const [resolved] = applyProjectConfig([coverage], project);
  assert.ok(!resolved.permissions.some((rule) => rule.action === "shell" && rule.effect === "allow"));
});

test("project context is appended to system prompt", () => {
  const project = loadProjectConfig(tempProject());
  const leader = fakeAgent("global-app-entity", "leader", "none", [...base]);
  const [resolved] = applyProjectConfig([leader], project);
  assert.ok(resolved.system.includes("# Project configuration"));
  assert.ok(resolved.system.includes("Project: sample (laravel)"));
  assert.ok(resolved.system.includes("php artisan test"));
});

test("unsafe project commands are ignored", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "opencode-team-unsafe-"));
  fs.mkdirSync(path.join(root, "team"), { recursive: true });
  fs.writeFileSync(
    path.join(root, "team", "team.yaml"),
    [
      "project:",
      "  name: unsafe",
      "  stack: laravel",
      "  source_roots: [app, tests]",
      "commands:",
      "  test: [php artisan test, git push origin main, npx eslint, npx --no-install eslint]",
      "  ops_read_only: [git status*, rm -rf *]",
      "",
    ].join("\n"),
    "utf8"
  );
  const project = loadProjectConfig(root);
  const impl = fakeAgent("global-team-impl-backend", "worker", "implement", implPermissions());
  const [resolved] = applyProjectConfig([impl], project);
  const allowed = resolved.permissions.filter((rule) => rule.action === "shell" && rule.effect === "allow").map((rule) => rule.resource);
  assert.ok(allowed.includes("php artisan test*"));
  assert.ok(allowed.includes("npx --no-install eslint*"));
  assert.ok(!allowed.includes("git push origin main*"));
  assert.ok(!allowed.includes("npx eslint*"));
  assert.ok(!allowed.includes("rm -rf *"));
  assert.ok(!resolved.system.includes("git push origin main"));
});
