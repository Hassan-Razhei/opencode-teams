'use strict';

const fs = require('fs');
const path = require('path');

let yaml;
try {
  yaml = require(path.join(__dirname, '..', 'vendor', 'js-yaml'));
} catch (error) {
  throw new Error('js-yaml is missing from bin/vendor/js-yaml');
}

const KINDS = ['scanner', 'analyst', 'implementer', 'verifier', 'ops'];
const LEAD_KINDS = ['leader', 'phase_lead'];
const SKILL_KINDS = ['leader', 'phase_lead', ...KINDS];
const RUNNERS = [
  { re: /(^|[\s;|&])npx(?=\s|$)/, name: 'npx' },
  { re: /(^|[\s;|&])bunx(?=\s|$)/, name: 'bunx' },
  { re: /(^|[\s;|&])npm\s+exec(?=\s|$)/, name: 'npm exec' },
  { re: /(^|[\s;|&])pnpm\s+dlx(?=\s|$)/, name: 'pnpm dlx' },
  { re: /(^|[\s;|&])yarn\s+dlx(?=\s|$)/, name: 'yarn dlx' },
];
const SAFE_EXEC_FLAG = /(^|\s)--(?:no-install|offline)(?=\s|$)/;
const DEP_RE = /\b(composer|npm|yarn|pnpm|pip|bundle|cargo|go|gem)\s+(install|require|update|remove|add|uninstall|ci|get)\b/;
const C2_RE = /\b(composer|npm|git\s+push|migrate|seeds|install|require|update|remove)\b/;

function requireYaml() {
  return yaml;
}

function fail(message) {
  const error = new Error(message);
  error.isValidation = true;
  throw error;
}

function assert(condition, message) {
  if (!condition) fail(message);
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function assertKeys(object, allowed, context) {
  assert(isPlainObject(object), `${context} must be an object`);
  const set = new Set(allowed);
  for (const key of Object.keys(object)) {
    assert(set.has(key), `${context}.${key} is not allowed`);
  }
}

function readYaml(file) {
  if (!fs.existsSync(file)) fail(`missing ${file}`);
  try {
    return yaml.load(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    fail(`invalid YAML in ${file}: ${error.message}`);
  }
}

function readText(file) {
  if (!fs.existsSync(file)) fail(`missing ${file}`);
  return fs.readFileSync(file, 'utf8');
}

function dumpYaml(value) {
  return yaml.dump(value, { lineWidth: -1, noRefs: true, quotingType: '"' });
}

function normalizeStar(value, addStar = true) {
  let text = String(value).trim();
  while (text.endsWith('*')) text = text.slice(0, -1).trimEnd();
  if (!text) fail('empty command after removing trailing *');
  return addStar ? `${text}*` : text;
}

function commandItems(commands, key) {
  if (!Object.prototype.hasOwnProperty.call(commands, key)) {
    fail(`unknown commands key: ${key}`);
  }
  const value = commands[key];
  if (value === null || value === undefined) return [];
  if (typeof value === 'string') return [value];
  if (Array.isArray(value)) {
    for (const item of value) {
      if (typeof item !== 'string') fail(`commands.${key} must contain strings`);
    }
    return value.slice();
  }
  fail(`commands.${key} must be a string, a list, or null`);
}

function expandProfileEntry(entry, commands) {
  if (typeof entry !== 'string') fail('shell profile entries must be strings');
  const text = entry.trim();
  const match = text.match(/^\{\{commands\.([A-Za-z0-9_]+)\}\}(\*)?$/);
  if (!match) return [text];
  const [, key, star] = match;
  return commandItems(commands, key).map((item) => (star ? normalizeStar(item, true) : item.trim()));
}

function expandProfiles(spec) {
  const commands = spec.commands || {};
  const expanded = {};
  for (const [name, entries] of Object.entries(spec.shell_profiles || {})) {
    if (!Array.isArray(entries)) fail(`shell_profiles.${name} must be a list`);
    const values = [];
    for (const entry of entries) {
      for (const value of expandProfileEntry(entry, commands)) {
        if (value) values.push(value);
      }
    }
    expanded[name] = values;
  }
  return expanded;
}

function literalProfileEntries(spec) {
  const out = [];
  for (const [name, entries] of Object.entries(spec.shell_profiles || {})) {
    for (const entry of entries) {
      if (typeof entry !== 'string') fail(`shell_profiles.${name} must contain strings`);
      if (!entry.includes('{{')) out.push({ profile: name, entry });
    }
  }
  return out;
}

function patternToRegex(pattern) {
  const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
  return new RegExp(`^${escaped}$`);
}

function matchesForbidden(value, forbidden) {
  return (forbidden || []).some((pattern) => patternToRegex(pattern).test(value));
}

function containsDumpAutoload(value) {
  return /composer\s+dump-autoload/.test(value);
}

function normalizeDependencyText(value) {
  const tokens = value.split(/\s+/).filter(Boolean);
  const kept = tokens.filter((token) => {
    if (token === '--no-install' || token === '--offline') return false;
    if (token.startsWith('--no-')) return false;
    return true;
  });
  return kept.join(' ');
}

function dependencyOffence(value) {
  const normalized = normalizeDependencyText(value);
  const match = normalized.match(DEP_RE);
  return match ? match[0] : null;
}

function runnerOffence(value) {
  for (const runner of RUNNERS) {
    if (runner.re.test(value)) {
      if (!SAFE_EXEC_FLAG.test(value)) {
        return `${runner.name} without --no-install/--offline`;
      }
    }
  }
  return null;
}

function validateShellEntry(value, context) {
  assert(typeof value === 'string' && value.trim().length > 0, `${context}: empty shell entry`);
  const text = value.trim();
  assert(text !== '*', `${context}: bare * is not allowed`);
  assert(!text.startsWith('*'), `${context}: leading * is not allowed`);
  assert(text.endsWith('*'), `${context}: shell entry must end with * (${text})`);
  assert(!/^(?:bash|sh)\s+-c\b/.test(text), `${context}: bash/sh -c wrapper is not allowed`);
  assert(!/(\||&&|;|\$\(|`)/.test(text), `${context}: wrappers are not allowed (${text})`);
  assert(!/(^|\s)>\s*|>>?/.test(text), `${context}: redirection is not allowed in a shell profile (${text})`);
  assert(!/--output(?:=|\s)/.test(text), `${context}: --output is not allowed in a shell profile (${text})`);
  assert(!text.includes('config:show'), `${context}: config:show is forbidden`);
  assert(!/^(?:rm|sudo|chmod|chown)\b/.test(text), `${context}: destructive shell entry is not allowed (${text})`);
}

function validateReadAllow(paths, agentId) {
  if (paths === undefined || paths === null) return;
  assert(Array.isArray(paths), `${agentId}: read_allow must be a list`);
  for (const item of paths) {
    assert(typeof item === 'string' && item.length > 0, `${agentId}: invalid read_allow entry`);
    const allowed = ['storage/logs/**', 'database/*.sqlite'];
    assert(allowed.includes(item), `${agentId}: read_allow must be storage/logs/** or database/*.sqlite (got ${item})`);
  }
}

function validateCommandsShape(spec) {
  assert(isPlainObject(spec.commands), 'commands must be an object');
  const allowed = new Set(['test', 'lint', 'static', 'build', 'deps', 'autoload', 'ops_read_only', 'forbidden']);
  for (const key of Object.keys(spec.commands)) {
    assert(allowed.has(key), `commands.${key} is not allowed`);
  }
  for (const key of allowed) {
    if (!Object.prototype.hasOwnProperty.call(spec.commands, key)) {
      fail(`commands.${key} is required (use null for unset)`);
    }
  }
  for (const key of ['test', 'lint', 'static', 'build', 'deps', 'autoload']) {
    const value = spec.commands[key];
    assert(value === null || typeof value === 'string' || Array.isArray(value), `commands.${key} must be string/list/null`);
    if (Array.isArray(value)) {
      for (const item of value) assert(typeof item === 'string' && item.length > 0, `commands.${key} must contain strings`);
    }
    if (typeof value === 'string') assert(value.trim().length > 0, `commands.${key} must not be empty`);
  }
  for (const key of ['ops_read_only', 'forbidden']) {
    const value = spec.commands[key];
    assert(Array.isArray(value) && value.length > 0, `commands.${key} must be a non-empty list`);
    for (const item of value) assert(typeof item === 'string' && item.length > 0, `commands.${key} must contain strings`);
  }
}

function validatePolicyShape(spec) {
  assert(isPlainObject(spec.policies), 'policies must be an object');
  assertKeys(spec.policies, ['shell', 'stack', 'mcp', 'skills'], 'policies');
  for (const key of ['shell', 'stack']) {
    assert(Array.isArray(spec.policies[key]), `policies.${key} must be a list`);
    for (const rule of spec.policies[key]) {
      assertKeys(rule, ['action', 'resource', 'effect'], `policies.${key} entry`);
      assert(typeof rule.action === 'string' && rule.action.length > 0, `policies.${key}: action is required`);
      assert(typeof rule.resource === 'string' && rule.resource.length > 0, `policies.${key}: resource is required`);
      assert(rule.effect === 'allow' || rule.effect === 'deny', `policies.${key}: effect must be allow|deny`);
    }
  }
  assertKeys(spec.policies.mcp, ['deny_servers', 'deny_tools'], 'policies.mcp');
  assert(Array.isArray(spec.policies.mcp.deny_servers), 'policies.mcp.deny_servers must be a list');
  assert(Array.isArray(spec.policies.mcp.deny_tools), 'policies.mcp.deny_tools must be a list');
  assertKeys(spec.policies.skills, ['deny'], 'policies.skills');
  assert(Array.isArray(spec.policies.skills.deny), 'policies.skills.deny must be a list');
}

function validateProject(spec) {
  assertKeys(spec.project, ['name', 'stack', 'root', 'state_dir', 'agents_dir', 'instructions', 'model', 'language', 'source_roots'], 'project');
  for (const key of ['name', 'stack', 'state_dir', 'agents_dir', 'instructions']) {
    assert(typeof spec.project[key] === 'string' && spec.project[key].length > 0, `project.${key} is required`);
  }
  assert(['generic', 'node', 'python', 'laravel'].includes(spec.project.stack), `unknown stack: ${spec.project.stack}`);
  assert(!spec.project.name.includes('/'), 'project.name must be a flat agent id');
  assert(Array.isArray(spec.project.source_roots) && spec.project.source_roots.length > 0, 'project.source_roots is required');
}

function validateSourceSpec(spec) {
  assert(isPlainObject(spec), 'team.yaml must be an object');
  assertKeys(spec, [
    'version', 'template_version', 'project', 'commands', 'shell_profiles',
    'policies', 'base_permissions', 'skills', 'mcp', 'steps', 'model_profiles',
    'guidance', 'phase_leads', 'workers', 'shared_subagents', 'fast_path', 'routing',
  ], 'team.yaml');
  assert(spec.version === 1, 'version must be 1');
  assert(typeof spec.template_version === 'string', 'template_version is required');
  validateProject(spec);
  validateCommandsShape(spec);
  validatePolicyShape(spec);

  assert(Array.isArray(spec.base_permissions), 'base_permissions must be a list');
  for (const rule of spec.base_permissions) {
    assertKeys(rule, ['action', 'resource', 'effect'], 'base_permissions entry');
    assert(typeof rule.action === 'string' && rule.action.length > 0, 'base_permissions.action is required');
    assert(typeof rule.resource === 'string' && rule.resource.length > 0, 'base_permissions.resource is required');
    assert(['allow', 'deny', 'ask'].includes(rule.effect), 'base_permissions.effect must be allow|deny|ask');
  }

  assertKeys(spec.skills, SKILL_KINDS, 'skills');
  for (const kind of SKILL_KINDS) {
    assert(Array.isArray(spec.skills[kind]), `skills.${kind} must be a list`);
    for (const skill of spec.skills[kind]) assert(typeof skill === 'string' && skill.length > 0, `skills.${kind} must contain strings`);
  }

  assertKeys(spec.mcp, ['allow', 'prefer'], 'mcp');
  assert(Array.isArray(spec.mcp.allow), 'mcp.allow must be a list');
  assert(Array.isArray(spec.mcp.prefer), 'mcp.prefer must be a list');

  assertKeys(spec.steps, [...LEAD_KINDS, ...KINDS], 'steps');
  for (const kind of [...LEAD_KINDS, ...KINDS]) {
    assert(Number.isInteger(spec.steps[kind]) && spec.steps[kind] > 0, `steps.${kind} must be a positive integer`);
  }

  assertKeys(spec.model_profiles, [...LEAD_KINDS, ...KINDS], 'model_profiles');
  for (const kind of [...LEAD_KINDS, ...KINDS]) {
    const value = spec.model_profiles[kind];
    assert(value === null || (typeof value === 'string' && value.includes('/')), `model_profiles.${kind} must be provider/model or null`);
  }

  assertKeys(spec.guidance, ['small', 'medium', 'large', 'audit'], 'guidance');
  for (const bucket of ['small', 'medium', 'large', 'audit']) {
    assertKeys(spec.guidance[bucket], ['workers', 'waves'], `guidance.${bucket}`);
    assert(Number.isInteger(spec.guidance[bucket].workers) && spec.guidance[bucket].workers > 0, `guidance.${bucket}.workers must be positive`);
    assert(Number.isInteger(spec.guidance[bucket].waves) && spec.guidance[bucket].waves > 0, `guidance.${bucket}.waves must be positive`);
  }

  assert(Array.isArray(spec.phase_leads) && spec.phase_leads.length > 0, 'phase_leads are required');
  assert(Array.isArray(spec.workers) && spec.workers.length > 0, 'workers are required');

  const ids = new Set([spec.project.name]);
  const phases = new Map();
  const prefixes = new Set();
  for (const lead of spec.phase_leads) {
    assertKeys(lead, ['id', 'phase', 'prefix', 'board', 'steps', 'description'], 'phase lead');
    for (const key of ['id', 'phase', 'prefix', 'board', 'description']) {
      assert(typeof lead[key] === 'string' && lead[key].length > 0, `phase lead ${lead.id || '?'}: ${key} is required`);
    }
    assert(!lead.id.includes('/'), `${lead.id}: phase lead id must be flat`);
    assert(!ids.has(lead.id), `duplicate agent id: ${lead.id}`);
    assert(!phases.has(lead.phase), `duplicate phase: ${lead.phase}`);
    assert(!prefixes.has(lead.prefix), `duplicate prefix: ${lead.prefix}`);
    assert(Number.isInteger(lead.steps) && lead.steps > 0, `${lead.id}: steps must be positive`);
    ids.add(lead.id);
    phases.set(lead.phase, lead);
    prefixes.add(lead.prefix);
  }

  const workerIds = new Set();
  for (const worker of spec.workers) {
    assertKeys(worker, ['id', 'phase', 'kind', 'shell_profile', 'steps', 'description', 'scope', 'deny_scope', 'writes_state', 'read_allow', 'special_focus', 'model'], 'worker');
    assert(typeof worker.id === 'string' && worker.id.length > 0, 'worker id is required');
    assert(!worker.id.includes('/'), `${worker.id}: worker id must be flat`);
    assert(!ids.has(worker.id), `duplicate agent id: ${worker.id}`);
    assert(KINDS.includes(worker.kind), `${worker.id}: invalid kind ${worker.kind}`);
    assert(typeof worker.description === 'string' && worker.description.length > 0, `${worker.id}: description is required`);
    assert(Array.isArray(worker.scope) && worker.scope.length > 0, `${worker.id}: scope is required`);
    assert(Number.isInteger(worker.steps) && worker.steps > 0, `${worker.id}: steps must be positive`);
    const lead = phases.get(worker.phase);
    assert(lead, `${worker.id}: phase ${worker.phase} has no phase lead`);
    assert(worker.id.startsWith(lead.prefix), `${worker.id}: does not start with phase prefix ${lead.prefix}`);
    const profile = worker.shell_profile || 'none';
    assert(spec.shell_profiles && Object.prototype.hasOwnProperty.call(spec.shell_profiles, profile), `${worker.id}: unknown shell profile ${profile}`);
    if (worker.kind === 'ops') assert(profile === 'ops', `${worker.id}: ops workers must use the ops profile`);
    validateReadAllow(worker.read_allow, worker.id);
    ids.add(worker.id);
    workerIds.add(worker.id);
  }

  assert(Array.isArray(spec.fast_path), 'fast_path must be a list');
  for (const id of spec.fast_path) {
    assert(workerIds.has(id), `fast_path references unknown worker: ${id}`);
    assert(!spec.phase_leads.some((lead) => lead.id === id), `fast_path must not include a phase lead: ${id}`);
  }
  assert(Array.isArray(spec.shared_subagents), 'shared_subagents must be a list');
  for (const id of spec.shared_subagents) {
    assert(workerIds.has(id), `shared_subagents references unknown worker: ${id}`);
  }
  for (const id of spec.shared_subagents) {
    assert(ids.has(id), `shared_subagents references unknown agent: ${id}`);
  }

  assertKeys(spec.routing, ['examples'], 'routing');
  assert(Array.isArray(spec.routing.examples), 'routing.examples must be a list');
  for (const example of spec.routing.examples) {
    assertKeys(example, ['request', 'agents'], 'routing example');
    assert(typeof example.request === 'string' && example.request.length > 0, 'routing example request is required');
    assert(Array.isArray(example.agents) && example.agents.length > 0, 'routing example agents are required');
    for (const id of example.agents) {
      assert(ids.has(id), `routing example references unknown agent: ${id}`);
    }
  }
}

function validateInvariants(spec) {
  const commands = spec.commands;
  const forbidden = commands.forbidden;
  const profiles = expandProfiles(spec);

  // C2: shell policies must not contain dependency/deploy operations.
  for (const key of ['shell', 'stack']) {
    for (const rule of spec.policies[key]) {
      const text = `${rule.action} ${rule.resource}`;
      assert(!C2_RE.test(text), `C2: policies.${key} contains a forbidden shell operation: ${text}`);
    }
  }

  // V1: redirection guards must be present in the shell policy.
  const shellResources = new Set(spec.policies.shell.map((rule) => rule.resource));
  assert(shellResources.has('shell:*>*'), 'V1: policies.shell must deny shell:*>*');
  const hasOutputEq = shellResources.has('shell:*--output=*');
  const hasOutputSpace = shellResources.has('shell:*--output *');
  assert(hasOutputEq && hasOutputSpace, 'V1: policies.shell must deny both --output= and --output ');

  // F6: ops must not use a broad or destructive git branch allow.
  const ops = commands.ops_read_only || [];
  for (const item of ops) {
    if (/^git branch(?:\s|\*|$)/.test(item) && !/^git branch --(?:list|show-current)(?:\s|$|\*)/.test(item)) {
      fail(`F6: commands.ops_read_only may only allow git branch --list/--show-current (got ${item})`);
    }
  }
  for (const pattern of ['git branch -d*', 'git branch -D*', 'git branch -m*', 'git branch -M*', 'git branch -c*', 'git branch -C*', 'git branch -f*']) {
    assert(forbidden.includes(pattern), `F6: commands.forbidden must include ${pattern}`);
  }

  // F4: composer dump-autoload is allowed only through commands.autoload.
  for (const [key, items] of Object.entries(commands)) {
    if (key === 'autoload') continue;
    for (const item of commandItems(commands, key)) {
      assert(!containsDumpAutoload(item), `F4: composer dump-autoload is only allowed in commands.autoload (found in commands.${key})`);
    }
  }

  // Commands: F2 types, H5b/H5c.
  for (const [key, items] of Object.entries(commands)) {
    if (key === 'ops_read_only' || key === 'forbidden') continue;
    for (const item of commandItems(commands, key)) {
      const dependency = dependencyOffence(item);
      assert(!dependency, `H5b: dependency operation in commands.${key}: ${dependency}`);
      const runner = runnerOffence(item);
      assert(!runner, `H5c: ${runner} in commands.${key}`);
    }
  }
  for (const item of commands.ops_read_only) {
    validateShellEntry(item, 'commands.ops_read_only');
    assert(!matchesForbidden(item, forbidden), `H5: forbidden command in commands.ops_read_only: ${item}`);
    const dependency = dependencyOffence(item);
    assert(!dependency, `H5b: dependency operation in commands.ops_read_only: ${dependency}`);
    const runner = runnerOffence(item);
    assert(!runner, `H5c: ${runner} in commands.ops_read_only`);
  }
  for (const pattern of forbidden) {
    assert(typeof pattern === 'string' && pattern.endsWith('*'), `commands.forbidden must use a trailing * (${pattern})`);
  }

  // Profile entries: F2, H5, H5b, H5c, F4 literal source.
  for (const [name, entries] of Object.entries(profiles)) {
    for (const entry of entries) {
      validateShellEntry(entry, `shell_profiles.${name}`);
      assert(!matchesForbidden(entry, forbidden), `H5: forbidden command in shell_profiles.${name}: ${entry}`);
      const dependency = dependencyOffence(entry);
      assert(!dependency, `H5b: dependency operation in shell_profiles.${name}: ${dependency}`);
      const runner = runnerOffence(entry);
      assert(!runner, `H5c: ${runner} in shell_profiles.${name}`);
    }
  }
  for (const { profile, entry } of literalProfileEntries(spec)) {
    assert(!containsDumpAutoload(entry), `F4: composer dump-autoload must come from commands.autoload, not shell_profiles.${profile}`);
  }

  // R10: no MCP tool allowed and denied at the same time.
  const denyTools = new Set(spec.policies.mcp.deny_tools || []);
  for (const tool of spec.mcp.allow || []) {
    assert(!denyTools.has(tool), `R10: ${tool} is both allowed and denied`);
    for (const server of spec.policies.mcp.deny_servers || []) {
      assert(!tool.startsWith(`${server}_`), `R10: ${tool} belongs to denied server ${server}`);
    }
  }

  // Skills must be explicit, never a wildcard.
  for (const kind of SKILL_KINDS) {
    for (const skill of spec.skills[kind]) {
      assert(skill !== '*', `skills.${kind} must not contain *`);
    }
  }
}

function commandSummary(commands) {
  const labels = ['test', 'lint', 'static', 'build', 'deps', 'autoload'];
  const lines = [];
  for (const key of labels) {
    const value = commands[key];
    if (value === null || value === undefined) continue;
    const items = Array.isArray(value) ? value : [value];
    lines.push(`- ${key}: ${items.map((item) => `\`${item}\``).join(', ')}`);
  }
  return lines.length ? lines.join('\n') : '- Not configured (use COMMAND REQUEST).';
}

function normalizeCommandList(value) {
  if (value === null || value === undefined) return [];
  return Array.isArray(value) ? value.slice() : [value];
}

function mergeMissing(base, current) {
  if (Array.isArray(base)) return Array.isArray(current) ? current : base;
  if (!isPlainObject(base)) return current === undefined ? base : current;
  const result = isPlainObject(current) ? { ...current } : {};
  for (const [key, value] of Object.entries(base)) {
    if (!(key in result)) {
      result[key] = value;
    } else if (isPlainObject(value) && isPlainObject(result[key])) {
      result[key] = mergeMissing(value, result[key]);
    }
  }
  return result;
}

function sha256(text) {
  return require('crypto').createHash('sha256').update(text).digest('hex');
}

function listFiles(root, relative) {
  const full = path.join(root, relative);
  if (!fs.existsSync(full)) return [];
  const stat = fs.statSync(full);
  if (stat.isFile()) return [relative];
  if (!stat.isDirectory()) return [];
  const out = [];
  for (const entry of fs.readdirSync(full, { withFileTypes: true })) {
    if (entry.name === '.git' || entry.name === 'node_modules' || entry.name === 'vendor' || entry.name === '.team-backup') continue;
    const child = path.join(relative, entry.name);
    if (entry.isDirectory()) out.push(...listFiles(root, child));
    else if (entry.isFile()) out.push(child);
  }
  return out;
}

module.exports = {
  KINDS,
  LEAD_KINDS,
  SKILL_KINDS,
  readYaml,
  readText,
  dumpYaml,
  normalizeStar,
  commandItems,
  expandProfileEntry,
  expandProfiles,
  literalProfileEntries,
  matchesForbidden,
  containsDumpAutoload,
  dependencyOffence,
  runnerOffence,
  validateShellEntry,
  validateReadAllow,
  validateSourceSpec,
  validateInvariants,
  commandSummary,
  normalizeCommandList,
  mergeMissing,
  sha256,
  listFiles,
  isPlainObject,
  assert,
  fail,
  requireYaml,
};
