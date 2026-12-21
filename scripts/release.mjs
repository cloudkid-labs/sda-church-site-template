#!/usr/bin/env node
import { readFile } from 'node:fs/promises';
import { checkBuild, smoke } from './release/checks.mjs';

try {
  const [mode, ...args] = process.argv.slice(2);
  if (mode === 'build' && args.length <= 1) {
    const config = args[0] ? JSON.parse(await readFile(args[0], 'utf8')) : {};
    const hashes = await checkBuild('dist', config.csp);
    console.log(`Verified built homepage${config.csp ? ` and generated CSP with ${hashes} inline script hash(es)` : ''}.`);
  } else if (mode === 'smoke' && args.length >= 1 && args.length <= 2) {
    const [origin, configPath] = args;
    const defaults = [{ path: '/', status: 200, contentType: 'text/html' }];
    const checks = configPath ? JSON.parse(await readFile(configPath, 'utf8')).smoke : defaults;
    const results = await smoke(origin, checks);
    for (const { path, ok, errors } of results) console.log(ok ? `OK ${path}` : `FAIL ${path}: ${errors.join('; ')}`);
    if (results.some(({ ok }) => !ok)) process.exitCode = 1;
  } else {
    throw new Error('Usage: node scripts/release.mjs build [config.json] | smoke <origin> [config.json]');
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
