'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const lib = require('../bin/lib/team-lib');

const ROOT = path.resolve(__dirname, '..');
const PACKS = path.join(ROOT, 'control', 'templates', 'packs');

function pack(name) {
  return lib.readYaml(path.join(PACKS, `${name}.yaml`));
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function validate(spec) {
  lib.validateSourceSpec(spec);
  lib.validateInvariants(spec);
}

test('all packs satisfy the source invariants', () => {
  for (const name of ['generic', 'node', 'python', 'laravel']) {
    assert.doesNotThrow(() => validate(pack(name)), `${name} pack should validate`);
  }
});

test('generic pack has 34 agents', () => {
  const spec = pack('generic');
  assert.equal(1 + spec.phase_leads.length + spec.workers.length, 34);
});

test('npx requires an offline flag', () => {
  const spec = clone(pack('generic'));
  spec.commands.test = ['npx eslint'];
  assert.throws(() => validate(spec), /H5c/);
  spec.commands.test = ['npx --no-install eslint'];
  assert.doesNotThrow(() => validate(spec));
});

test('npm exec requires an offline flag', () => {
  const spec = clone(pack('generic'));
  spec.commands.test = ['npm exec eslint'];
  assert.throws(() => validate(spec), /H5c/);
  spec.commands.test = ['npm exec --no-install eslint'];
  assert.doesNotThrow(() => validate(spec));
});

test('dependency changes are rejected', () => {
  const spec = clone(pack('generic'));
  spec.commands.test = ['npm install'];
  assert.throws(() => validate(spec), /H5b/);
});

test('composer dump-autoload is only allowed in commands.autoload', () => {
  const spec = clone(pack('generic'));
  spec.commands.test = ['composer dump-autoload'];
  assert.throws(() => validate(spec), /F4/);
  spec.commands.test = null;
  spec.commands.autoload = ['composer dump-autoload'];
  assert.doesNotThrow(() => validate(spec));
});

test('F6 rejects a broad git branch allow', () => {
  const spec = clone(pack('generic'));
  spec.commands.ops_read_only = ['git branch*'];
  assert.throws(() => validate(spec), /F6/);
});

test('F6 accepts only list/show-current', () => {
  const spec = clone(pack('generic'));
  assert.ok(spec.commands.ops_read_only.includes('git branch --list*'));
  assert.ok(spec.commands.ops_read_only.includes('git branch --show-current*'));
  assert.ok(!spec.commands.ops_read_only.includes('git branch*'));
});

test('V1 output redirection policies are required', () => {
  const spec = clone(pack('generic'));
  spec.policies.shell = spec.policies.shell.filter((rule) => rule.resource !== 'shell:*--output *');
  assert.throws(() => validate(spec), /V1/);
});

test('C2 rejects composer/npm in policies.shell', () => {
  const spec = clone(pack('generic'));
  spec.policies.shell.push({ action: 'tool.use', resource: 'shell:composer require *', effect: 'deny' });
  assert.throws(() => validate(spec), /C2/);
});

test('read_allow is limited to logs/SQLite', () => {
  const spec = clone(pack('generic'));
  spec.workers[0].read_allow = ['.env'];
  assert.throws(() => validate(spec), /read_allow/);
});

test('logs read_allow is accepted', () => {
  const spec = clone(pack('generic'));
  const worker = spec.workers.find((item) => item.id === 'team-specialist-observability');
  assert.deepEqual(worker.read_allow, ['storage/logs/**']);
  assert.doesNotThrow(() => validate(spec));
});

test('R10 rejects an MCP tool that is both allowed and denied', () => {
  const spec = clone(pack('generic'));
  spec.mcp.allow = ['mock_echo'];
  spec.policies.mcp.deny_tools = ['mock_echo'];
  assert.throws(() => validate(spec), /R10/);
});

test('list commands expand to multiple shell entries', () => {
  const spec = clone(pack('laravel'));
  const profiles = lib.expandProfiles(spec);
  assert.ok(profiles.implement.includes('php artisan test*'));
  assert.ok(profiles.implement.includes('npm run test:run*'));
  assert.ok(profiles.implement.includes('composer dump-autoload*'));
});

test('null commands disappear from profiles', () => {
  const spec = clone(pack('generic'));
  const profiles = lib.expandProfiles(spec);
  assert.deepEqual(profiles.implement.filter((entry) => entry.includes('{{')), []);
  assert.ok(profiles.implement.includes('git status*'));
});

test('M1 normalizes a trailing star instead of doubling it', () => {
  const spec = clone(pack('generic'));
  spec.commands.test = ['php artisan test*'];
  const profiles = lib.expandProfiles(spec);
  assert.ok(profiles.implement.includes('php artisan test*'));
  assert.ok(!profiles.implement.includes('php artisan test**'));
});

test('H5 rejects a forbidden command in a profile', () => {
  const spec = clone(pack('generic'));
  spec.shell_profiles.read = ['git push*'];
  assert.throws(() => validate(spec), /H5/);
});
