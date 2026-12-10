import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import yaml from "./vendor/js-yaml/index.js";

const DEFAULT_ROOTS = ["src", "app", "tests", "config", "routes", "resources", "database", "docs", "scripts"];
const EXCLUDED = new Set([
  ".git", ".team-backup", ".agent", "team", "bin", "node_modules", "vendor",
  "storage/logs", "storage/app", "bootstrap/cache", "dist", "public/build",
]);
const NAME_EXCLUDES = [
  /^\.env($|\.)/, /\.key$/i, /\.pem$/i, /\.p12$/i,
  /(^|\/)(id_rsa|id_dsa|id_ecdsa|id_ed25519)$/i,
  /(^|\/)\.ssh(\/|$)/, /\.sqlite3?$/i,
];

function excluded(relative) {
  const normalized = relative.split(path.sep).join("/");
  for (const segment of EXCLUDED) {
    if (normalized === segment || normalized.startsWith(`${segment}/`) || normalized.includes(`/${segment}/`)) return true;
  }
  return NAME_EXCLUDES.some((pattern) => pattern.test(normalized));
}

function layerFor(relative) {
  const top = relative.split(path.sep)[0];
  return ({ src: "app", app: "app", tests: "tests", config: "config", routes: "routes", resources: "resources", database: "database", docs: "docs" })[top] || top;
}

function walk(root, relative, out) {
  if (excluded(relative)) return;
  const full = path.join(root, relative);
  let stat;
  try { stat = fs.lstatSync(full); } catch { return; }
  if (stat.isSymbolicLink()) return;
  if (stat.isDirectory()) {
    for (const entry of fs.readdirSync(full, { withFileTypes: true })) walk(root, path.join(relative, entry.name), out);
    return;
  }
  if (!stat.isFile()) return;
  let buffer;
  try { buffer = fs.readFileSync(full); } catch { return; }
  const binary = buffer.includes(0);
  const text = binary ? "" : buffer.toString("utf8");
  const lines = text ? text.replace(/\r\n/g, "\n").split("\n").length - (text.endsWith("\n") ? 1 : 0) : 0;
  out.push({
    path: relative.split(path.sep).join("/"),
    lines,
    sha256: crypto.createHash("sha256").update(buffer).digest("hex"),
    layer: layerFor(relative),
  });
}

export function buildManifest(root) {
  const config = path.join(root, "team", "team.yaml");
  let roots = DEFAULT_ROOTS;
  if (fs.existsSync(config)) {
    try { roots = yaml.load(fs.readFileSync(config, "utf8")).project.source_roots || DEFAULT_ROOTS; } catch { roots = DEFAULT_ROOTS; }
  }
  const out = [];
  for (const sourceRoot of roots) {
    if (typeof sourceRoot !== "string") continue;
    walk(root, sourceRoot === "." ? "" : sourceRoot, out);
  }
  out.sort((a, b) => a.path.localeCompare(b.path));
  return out;
}

export function makeManifestTool(root) {
  return {
    name: "team_manifest",
    description: "Safely inventory project files: path, lines, sha256, layer. Excludes secrets, logs, SQLite, vendor, and build output.",
    input: { type: "object", properties: {}, additionalProperties: false },
    execute: async () => ({ content: JSON.stringify(buildManifest(root), null, 2) }),
  };
}
