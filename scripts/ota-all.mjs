#!/usr/bin/env node
/**
 * Publish one OTA update to every school, one school at a time.
 *
 * Schools are discovered from schools/*.config.json, so a new school is
 * included automatically once its config + EAS profiles exist. Each school
 * gets its own `eas update` run with SCHOOL_ID / EXPO_PUBLIC_SCHOOL_ID
 * pinned to that school and published to its own branch/channel
 * (<school-id>-preview or <school-id>-production) — a bundle branded for
 * one school can never land on another school's channel.
 *
 * Usage:
 *   node scripts/ota-all.mjs [preview|production] [--message "..."]
 *                            [--only id,id] [--continue-on-error] [--dry-run]
 *
 * Default environment is production. By default the run stops at the
 * first failed school and reports what succeeded / failed / was not
 * attempted; pass --continue-on-error to try every school anyway.
 * Exit code is non-zero if any school failed.
 */
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://insti-flow-backend.vercel.app';

function parseArgs(argv) {
  const opts = { env: 'production', message: null, only: null, continueOnError: false, dryRun: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === 'preview' || arg === 'production') opts.env = arg;
    else if (arg === '--message' || arg === '-m') opts.message = argv[++i];
    else if (arg.startsWith('--message=')) opts.message = arg.slice('--message='.length);
    else if (arg === '--only') opts.only = (argv[++i] || '').split(',').map((s) => s.trim()).filter(Boolean);
    else if (arg.startsWith('--only=')) opts.only = arg.slice('--only='.length).split(',').map((s) => s.trim()).filter(Boolean);
    else if (arg === '--continue-on-error') opts.continueOnError = true;
    else if (arg === '--dry-run') opts.dryRun = true;
    else if (arg === '--help' || arg === '-h') {
      console.log('Usage: node scripts/ota-all.mjs [preview|production] [--message "..."] [--only id,id] [--continue-on-error] [--dry-run]');
      process.exit(0);
    } else {
      console.error(`Unknown argument: ${arg}`);
      process.exit(2);
    }
  }
  if (!opts.message) opts.message = `OTA ${opts.env} ${new Date().toISOString().slice(0, 10)}`;
  return opts;
}

function loadSchools() {
  const dir = join(root, 'schools');
  return readdirSync(dir)
    .filter((f) => f.endsWith('.config.json'))
    .sort()
    .map((file) => {
      const config = JSON.parse(readFileSync(join(dir, file), 'utf8'));
      const fileId = file.replace(/\.config\.json$/, '');
      if (!config.id) throw new Error(`schools/${file}: missing "id"`);
      if (config.id !== fileId) {
        throw new Error(`schools/${file}: id "${config.id}" does not match file name "${fileId}"`);
      }
      return config;
    });
}

function preflight(schools, env) {
  const eas = JSON.parse(readFileSync(join(root, 'eas.json'), 'utf8'));
  const problems = [];
  for (const school of schools) {
    const profileName = `${school.id}-${env}`;
    const profile = eas.build?.[profileName];
    if (!school.easProjectId) {
      problems.push(`${school.id}: no easProjectId in schools/${school.id}.config.json (run eas init first)`);
    }
    if (!profile) {
      problems.push(`${school.id}: no "${profileName}" build profile in eas.json`);
    } else if (profile.channel !== profileName) {
      problems.push(
        `${school.id}: profile "${profileName}" channel is "${profile.channel}", expected "${profileName}"`,
      );
    }
  }
  return problems;
}

function publish(school, opts) {
  const branch = `${school.id}-${opts.env}`;
  const env = {
    ...process.env,
    SCHOOL_ID: school.id,
    EXPO_PUBLIC_SCHOOL_ID: school.id,
    APP_ENV: opts.env,
    EXPO_PUBLIC_APP_ENV: opts.env === 'preview' ? 'staging' : 'production',
    EXPO_PUBLIC_API_URL: API_URL,
  };
  const args = [
    'update',
    '--branch', branch,
    '--environment', opts.env,
    '--platform', 'all',
    '--message', opts.message,
  ];
  console.log(`\n=== ${school.name || school.id} (${school.id}) -> branch ${branch} ===`);
  console.log(`$ SCHOOL_ID=${school.id} eas ${args.join(' ')}`);
  if (opts.dryRun) return { school, status: 'dry-run' };
  rmSync(join(root, 'dist'), { recursive: true, force: true });
  const result = spawnSync('eas', args, { cwd: root, env, stdio: 'inherit' });
  if (result.error) {
    console.error(`Failed to start eas: ${result.error.message}`);
    return { school, status: 'failed' };
  }
  return { school, status: result.status === 0 ? 'published' : 'failed' };
}

const opts = parseArgs(process.argv.slice(2));
let schools = loadSchools();
if (opts.only) {
  const known = new Set(schools.map((s) => s.id));
  const unknown = opts.only.filter((id) => !known.has(id));
  if (unknown.length) {
    console.error(`Unknown school id(s): ${unknown.join(', ')}. Known: ${[...known].join(', ')}`);
    process.exit(2);
  }
  schools = schools.filter((s) => opts.only.includes(s.id));
}
if (!schools.length) {
  console.error('No schools found in schools/*.config.json');
  process.exit(2);
}

const problems = preflight(schools, opts.env);
if (problems.length) {
  console.error('OTA not started — fix these first:');
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}

console.log(
  `Publishing ${opts.env} OTA to ${schools.length} school(s): ${schools.map((s) => s.id).join(', ')}`,
);
console.log(`Message: ${opts.message}${opts.dryRun ? ' (dry run — nothing will be published)' : ''}`);

const results = [];
for (const school of schools) {
  const result = publish(school, opts);
  results.push(result);
  if (result.status === 'failed' && !opts.continueOnError) {
    console.error(`\nStopped: ${school.id} failed. Remaining schools were not attempted.`);
    break;
  }
}

console.log('\n--- OTA summary ---');
for (const school of schools) {
  const r = results.find((x) => x.school.id === school.id);
  console.log(`  ${school.id}: ${r ? r.status : 'not attempted'}`);
}
const failed = results.filter((r) => r.status === 'failed');
process.exit(failed.length ? 1 : 0);
