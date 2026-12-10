import assert from "node:assert/strict";
import fs from "node:fs";

const agents = JSON.parse(fs.readFileSync(new URL("../src/agents.json", import.meta.url), "utf8"));
assert.equal(agents.length, 34, "expected 34 agents");
assert.ok(agents.some((agent) => agent.id === "global-app-entity" && agent.mode === "primary"), "leader missing");
assert.equal(agents.filter((agent) => agent.id.startsWith("global-team-")).length, 33, "subagent count");
const discovery = agents.find((agent) => agent.id === "global-team-discovery-architecture");
assert.ok(discovery.permissions.some((rule) => rule.action === "team_manifest" && rule.effect === "allow"), "manifest tool permission missing");
console.log("agents ok");
