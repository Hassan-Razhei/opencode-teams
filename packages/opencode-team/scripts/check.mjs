import assert from "node:assert/strict";
import fs from "node:fs";

const agents = JSON.parse(fs.readFileSync(new URL("../src/agents.json", import.meta.url), "utf8"));
const ids = new Set();
for (const agent of agents) {
  assert.ok(agent.id && !ids.has(agent.id), `duplicate or missing id: ${agent.id}`);
  ids.add(agent.id);
  assert.ok(agent.description, `${agent.id}: missing description`);
  assert.ok(Number.isInteger(agent.steps) && agent.steps > 0, `${agent.id}: invalid steps`);
  assert.ok(agent.kind === "leader" || agent.kind === "phase" || agent.kind === "worker", `${agent.id}: invalid kind`);
  assert.ok(typeof agent.shellProfile === "string", `${agent.id}: missing shellProfile`);
  assert.ok(Array.isArray(agent.permissions) && agent.permissions.length > 0, `${agent.id}: missing permissions`);
  assert.deepEqual(agent.permissions[0], { action: "*", resource: "*", effect: "deny" }, `${agent.id}: first rule must be * deny`);
  for (const resource of ["sudo*", "rm -rf*", "*>*", "*--output=*", "*--output *"]) {
    assert.ok(
      agent.permissions.some((rule) => rule.action === "shell" && rule.resource === resource && rule.effect === "deny"),
      `${agent.id}: missing shell deny ${resource}`
    );
  }
  assert.ok(String(agent.system).includes("# Role"), `${agent.id}: missing system prompt`);
  assert.ok(!String(agent.system).includes("bin/team-manifest"), `${agent.id}: stale team-manifest path`);
}

assert.equal(agents.length, 34, "expected 34 agents");
assert.equal(agents.filter((agent) => agent.kind === "leader").length, 1, "leader count");
assert.equal(agents.filter((agent) => agent.kind === "phase").length, 5, "phase lead count");
assert.equal(agents.filter((agent) => agent.kind === "worker").length, 28, "worker count");
assert.ok(agents.some((agent) => agent.id === "global-app-entity" && agent.mode === "primary"), "leader missing");
assert.equal(agents.filter((agent) => agent.id.startsWith("global-team-")).length, 33, "subagent count");

const discovery = agents.find((agent) => agent.id === "global-team-discovery-architecture");
assert.ok(discovery, "discovery architecture missing");
assert.ok(
  discovery.permissions.some((rule) => rule.action === "team_manifest" && rule.effect === "allow"),
  "manifest tool permission missing"
);
assert.equal(
  agents.filter((agent) => agent.permissions.some((rule) => rule.action === "team_manifest")).length,
  1,
  "team_manifest should be granted to one agent"
);

console.log("agents ok");
