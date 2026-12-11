import fs from "node:fs";
import path from "node:path";
import yaml from "./vendor/js-yaml/index.js";

const SECURITY_DENIES = new Set(["sudo*", "rm -rf*", "*>*", "*--output=*", "*--output *"]);
const COMMAND_KEYS = ["test", "lint", "static", "build", "deps", "autoload"];

const UNSAFE_COMMAND = /(^|\s)(rm|sudo|chmod|chown)\b|(\||&&|;|\$\(|`)|config:show|git\s+(push|reset|clean|checkout|branch\s+-(?:d|D|m|M|c|C|f))|(composer|npm|yarn|pnpm|pip|bundle|cargo|go|gem)\s+(install|require|update|remove|add|uninstall|ci|get)\b|(php\s+artisan\s+)?(migrate|db:|tinker|queue:work|serve)\b|deploy/i;

function isSafeCommand(command) {
  if (!command || UNSAFE_COMMAND.test(command)) return false;
  if (/\b(npx|npm\s+exec|pnpm\s+dlx|yarn\s+dlx|bunx)\b/.test(command) && !/--no-install|--offline/.test(command)) {
    return false;
  }
  return true;
}

function expandValue(value) {
  if (value === null || value === undefined) return [];
  const items = Array.isArray(value) ? value : [value];
  return items
    .filter((item) => typeof item === "string" && item.trim())
    .map((item) => {
      let text = item.trim();
      while (text.endsWith("*")) text = text.slice(0, -1).trimEnd();
      return text ? `${text}*` : "";
    })
    .filter((item) => item && isSafeCommand(item));
}

function normalize(data, root) {
  const project = data && data.project ? data.project : {};
  const commands = data && data.commands ? data.commands : {};
  return {
    root,
    name: typeof project.name === "string" ? project.name : path.basename(root),
    stack: typeof project.stack === "string" ? project.stack : "generic",
    sourceRoots: Array.isArray(project.source_roots)
      ? project.source_roots.filter((item) => typeof item === "string" && item.trim())
      : [],
    commands,
  };
}

export function loadProjectConfig(root) {
  const file = path.join(root, "team", "team.yaml");
  if (!fs.existsSync(file)) return null;
  try {
    return normalize(yaml.load(fs.readFileSync(file, "utf8")), root);
  } catch {
    return null;
  }
}

export function commandEntries(project, key) {
  if (!project || !project.commands) return [];
  return expandValue(project.commands[key]);
}

function shellCommandsFor(agent, project) {
  const hasShellAllow = (agent.permissions || []).some((rule) => rule.action === "shell" && rule.effect === "allow");
  if (!hasShellAllow) return [];
  const id = agent.id;
  if (id.startsWith("global-team-impl-")) {
    return ["test", "lint", "static", "build", "autoload"].flatMap((key) => commandEntries(project, key));
  }
  if (id === "global-team-verify-runner" || id === "global-team-verify-reviewer") {
    return ["test", "static", "build"].flatMap((key) => commandEntries(project, key));
  }
  if (id === "global-team-specialist-static") {
    return ["static", "lint"].flatMap((key) => commandEntries(project, key));
  }
  if (id === "global-team-discovery-baseline") {
    return ["test", "static", "deps"].flatMap((key) => commandEntries(project, key));
  }
  if (id === "global-team-verify-ops" || id === "global-team-discovery-runtime" || id === "global-team-specialist-observability") {
    return commandEntries(project, "ops_read_only");
  }
  return [];
}

function editRootsFor(agent, project) {
  const roots = new Set(project.sourceRoots || []);
  const wanted = [];
  const id = agent.id;
  if (id === "global-team-impl-backend") wanted.push("app", "src");
  else if (id === "global-team-impl-frontend") wanted.push("app", "src", "resources");
  else if (id === "global-team-impl-db") wanted.push("database");
  else if (id === "global-team-impl-tests") wanted.push("tests");
  else if (id === "global-team-impl-integration") wanted.push(...roots);
  else if (id === "global-team-impl-docs") wanted.push("docs");
  else return [];
  return wanted
    .filter((root) => roots.has(root) || root === "docs")
    .map((root) => `${root}/**`);
}

function insertBeforeSecurity(permissions, rules) {
  const index = permissions.findIndex(
    (rule) => rule.action === "shell" && rule.effect === "deny" && SECURITY_DENIES.has(rule.resource)
  );
  const at = index === -1 ? permissions.length : index;
  let offset = 0;
  for (const rule of rules) {
    const exists = permissions.some(
      (item) => item.action === rule.action && item.resource === rule.resource && item.effect === rule.effect
    );
    if (!exists) {
      permissions.splice(at + offset, 0, rule);
      offset += 1;
    }
  }
}

function insertEditRoots(permissions, roots) {
  if (!roots.length) return;
  const firstShell = permissions.findIndex((rule) => rule.action === "shell");
  const denyScope = permissions.findIndex(
    (rule) => rule.action === "edit" && rule.effect === "deny" && rule.resource !== "*"
  );
  const candidates = [firstShell, denyScope].filter((value) => value !== -1);
  const at = candidates.length ? Math.min(...candidates) : permissions.length;
  let offset = 0;
  for (const root of roots) {
    const exists = permissions.some(
      (rule) => rule.action === "edit" && rule.resource === root && rule.effect === "allow"
    );
    if (!exists) {
      permissions.splice(at + offset, 0, { action: "edit", resource: root, effect: "allow" });
      offset += 1;
    }
  }
}

function commandSummary(project) {
  const lines = [];
  for (const key of COMMAND_KEYS) {
    const value = project.commands[key];
    if (value === null || value === undefined) continue;
    const items = (Array.isArray(value) ? value : [value]).filter(isSafeCommand);
    if (!items.length) continue;
    lines.push(`- ${key}: ${items.map((item) => `\`${item}\``).join(", ")}`);
  }
  return lines.length ? lines.join("\n") : "- Not configured (use COMMAND REQUEST).";
}

function projectContext(project) {
  return [
    "",
    "# Project configuration",
    `- Project: ${project.name} (${project.stack})`,
    `- Source roots: ${project.sourceRoots.length ? project.sourceRoots.join(", ") : "not declared"}`,
    "- Configured commands:",
    commandSummary(project),
    "",
  ].join("\n");
}

export function applyProjectConfig(agents, project) {
  if (!project) return agents;
  const context = projectContext(project);
  return agents.map((agent) => {
    const next = {
      ...agent,
      permissions: (agent.permissions || []).map((rule) => ({ ...rule })),
    };
    const shellCommands = [...new Set(shellCommandsFor(next, project))];
    if (shellCommands.length) {
      insertBeforeSecurity(
        next.permissions,
        shellCommands.map((command) => ({ action: "shell", resource: command, effect: "allow" }))
      );
    }
    const editRoots = [...new Set(editRootsFor(next, project))];
    if (editRoots.length) insertEditRoots(next.permissions, editRoots);
    next.system = `${next.system || ""}${context}`;
    return next;
  });
}
