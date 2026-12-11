#!/usr/bin/env node
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PACKAGE_ROOT = path.resolve(__dirname, "..");
const REPO_ROOT = path.resolve(PACKAGE_ROOT, "..", "..");
const CHECK = process.argv.includes("--check");
const require = createRequire(import.meta.url);
const lib = require(path.join(REPO_ROOT, "bin", "lib", "team-lib.js"));
const yaml = lib.requireYaml();

const PREFIX = "global-";

function prefixId(value) {
  return `${PREFIX}${value}`;
}

function prefixedSpec(source) {
  const spec = JSON.parse(JSON.stringify(source));
  spec.project.name = prefixId(spec.project.name);
  for (const lead of spec.phase_leads) {
    lead.id = prefixId(lead.id);
    lead.prefix = prefixId(lead.prefix);
  }
  for (const worker of spec.workers) {
    worker.id = prefixId(worker.id);
  }
  spec.fast_path = spec.fast_path.map(prefixId);
  spec.shared_subagents = spec.shared_subagents.map(prefixId);
  for (const example of spec.routing.examples) {
    example.agents = example.agents.map(prefixId);
  }
  return spec;
}

function parseAgent(file, id, kind, shellProfile) {
  const text = fs.readFileSync(file, "utf8");
  if (!text.startsWith("---\n")) throw new Error(`${file}: missing frontmatter`);
  const end = text.indexOf("\n---\n", 4);
  if (end === -1) throw new Error(`${file}: unterminated frontmatter`);
  const data = yaml.load(text.slice(4, end));
  let system = text.slice(end + 5).replace(/^\n+/, "");
  system = system.replace(/bin\/team-manifest/g, "the `team_manifest` tool");

  data.permissions = (data.permissions || []).filter(
    (rule) => !(rule.action === "shell" && String(rule.resource).includes("team-manifest"))
  );
  if (id === "global-team-discovery-architecture") {
    data.permissions.push({ action: "team_manifest", resource: "*", effect: "allow" });
  }
  for (const rule of [
    { action: "shell", resource: "sudo*", effect: "deny" },
    { action: "shell", resource: "rm -rf*", effect: "deny" },
    { action: "shell", resource: "*>*", effect: "deny" },
    { action: "shell", resource: "*--output=*", effect: "deny" },
    { action: "shell", resource: "*--output *", effect: "deny" },
  ]) {
    if (!data.permissions.some((item) => item.action === rule.action && item.resource === rule.resource && item.effect === rule.effect)) {
      data.permissions.push(rule);
    }
  }

  return {
    id,
    description: data.description,
    mode: data.mode,
    steps: data.steps,
    ...(data.model ? { model: data.model } : {}),
    kind,
    shellProfile,
    permissions: data.permissions,
    system,
  };
}

function generate() {
  const pack = lib.readYaml(path.join(REPO_ROOT, "control", "templates", "packs", "generic.yaml"));
  const spec = prefixedSpec(pack);
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "opencode-team-agents-"));

  try {
    fs.mkdirSync(path.join(temp, "team"), { recursive: true });
    fs.cpSync(path.join(REPO_ROOT, "control"), path.join(temp, "team", "control"), { recursive: true });
    fs.cpSync(path.join(REPO_ROOT, "bin"), path.join(temp, "bin"), { recursive: true });
    fs.writeFileSync(path.join(temp, "team", "team.yaml"), lib.dumpYaml(spec), "utf8");
    execFileSync(process.execPath, [path.join(temp, "bin", "build-team"), "--all"], {
      cwd: temp,
      stdio: "pipe",
    });

    const agentsDir = path.join(temp, ".opencode", "agents");
    const phaseById = new Map(spec.phase_leads.map((lead) => [lead.id, lead]));
    const workerById = new Map(spec.workers.map((worker) => [worker.id, worker]));
    const agents = [];
    for (const file of fs.readdirSync(agentsDir).filter((name) => name.endsWith(".md")).sort()) {
      const id = file.slice(0, -3);
      if (id === spec.project.name) {
        agents.push(parseAgent(path.join(agentsDir, file), id, "leader", "none"));
      } else if (phaseById.has(id)) {
        agents.push(parseAgent(path.join(agentsDir, file), id, "phase", "none"));
      } else if (workerById.has(id)) {
        const worker = workerById.get(id);
        agents.push(parseAgent(path.join(agentsDir, file), id, "worker", worker.shell_profile || "none"));
      } else {
        throw new Error(`unexpected generated agent: ${id}`);
      }
    }
    agents.sort((left, right) => left.id.localeCompare(right.id));
    return `${JSON.stringify(agents, null, 2)}\n`;
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
}

const output = generate();
const target = path.join(PACKAGE_ROOT, "src", "agents.json");

if (CHECK) {
  const current = fs.existsSync(target) ? fs.readFileSync(target, "utf8") : "";
  if (current !== output) {
    console.error("agents.json is out of date; run npm run build:agents");
    process.exit(1);
  }
  console.log("agents.json is up to date");
} else {
  fs.writeFileSync(target, output, "utf8");
  console.log(`wrote ${path.relative(REPO_ROOT, target)}`);
}
