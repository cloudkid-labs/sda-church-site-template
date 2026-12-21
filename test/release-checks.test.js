import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { checkBuild, inlineScriptHashes, smoke, withGeneratedCsp } from '../scripts/release/checks.mjs';

const hash = (body) => `'sha256-${createHash('sha256').update(body).digest('base64')}'`;
const sample = '/*\n  Referrer-Policy: same-origin\n  # CSP-PLACEHOLDER\n/custom\n  X-Test: custom\n';
const directives = { 'default-src': ["'self'"], 'script-src': ["'self'", 'https://scripts.example.test'], 'media-src': ["'self'"] };

test('attributes, comments, external scripts, and newlines are parsed accurately', () => {
  const html = '<!--<script>ignore me</script>--><script data-src="/not-external">run(1)\r\n</script>' +
    '<SCRIPT Src = "/external.js">ignore()</SCRIPT><script>run(1)\n</script>';
  assert.deepEqual(inlineScriptHashes(html), [hash('run(1)\n')]);
});

test('CSP keeps the explicit sources and unrelated path/header rules', () => {
  const h = hash('run()');
  const out = withGeneratedCsp(sample, directives, [h]);
  assert.match(out, /Referrer-Policy: same-origin/);
  assert.match(out, /\/custom\n  X-Test: custom/);
  assert.ok(out.includes(`script-src 'self' https://scripts.example.test ${h}; media-src 'self'`));
  assert.equal(out.includes(CSP_MARKER), false);
  assert.throws(() => withGeneratedCsp('/admin\n  # CSP-PLACEHOLDER', directives, [h]), /indented under/);
  assert.throws(() => withGeneratedCsp(sample + '  Content-Security-Policy: object-src none\n', directives, [h]), /conflict/);
  assert.throws(() => withGeneratedCsp(sample, directives, []), /No inline scripts/);
  assert.throws(() => withGeneratedCsp(sample, { 'script-src': ["'self';\nimg-src *"] }, [h]), /Invalid CSP/);
});
const CSP_MARKER = '# CSP-PLACEHOLDER';

test('build check leaves the headers untouched until CSP is explicitly opted in', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'sda-release-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await assert.rejects(checkBuild(root), /ENOENT/);
  await writeFile(join(root, 'index.html'), '<html><body><script>run()</script></body></html>');
  await writeFile(join(root, '_headers'), sample);
  assert.equal(await checkBuild(root), 0);
  assert.equal(await readFile(join(root, '_headers'), 'utf8'), sample);
  assert.equal(await checkBuild(root, { directives }), 1);
  assert.ok((await readFile(join(root, '_headers'), 'utf8')).includes(hash('run()')));
});

test('smoke checks explicit status, headers, content type and deployed version', async () => {
  const requests = [];
  const fetcher = async (url, init) => {
    requests.push({ url: url.href, method: init.method, redirect: init.redirect });
    if (url.pathname === '/api/health') return Response.json({ version: '1.2.3' });
    return new Response(null, { status: 401, headers: { 'cache-control': 'no-store' } });
  };
  const results = await smoke('https://example.test', [
    { path: '/api/health', status: 200, contentType: 'application/json', version: '1.2.3' },
    { path: '/admin', status: 401, headers: { 'cache-control': 'no-store' } },
    { path: '/private', status: 200 },
  ], { fetcher });
  assert.deepEqual(results.map(value => value.ok), [true, true, false]);
  assert.equal(results[2].errors[0], 'expected HTTP 200; got 401');
  assert.deepEqual(requests.map(({ method, redirect }) => [method, redirect]), Array(3).fill(['GET', 'manual']));
  await assert.rejects(smoke('https://example.test', [{ path: '//outside.test' }], { fetcher }), /Invalid smoke check/);
  await assert.rejects(smoke('https://example.test', [{ path: '/\\outside.test' }], { fetcher }), /Invalid smoke check/);
  await assert.rejects(smoke('https://user:pass@example.test', [{ path: '/' }], { fetcher }), /bare HTTPS origin/);
  const stale = await smoke('https://example.test', [{ path: '/api/health', version: '9.9.9' }], { fetcher });
  assert.equal(stale[0].ok, false);
});

test('script-src-elem also gets hashes, and chunked health JSON is bounded', async () => {
  const h = hash('run()');
  const out = withGeneratedCsp(sample, { ...directives, 'script-src-elem': ["'self'"] }, [h]);
  assert.ok(out.includes(`script-src-elem 'self' ${h}`));
  let cancelled = false;
  const response = new Response(new ReadableStream({
    start(controller) {
      controller.enqueue(new Uint8Array(12_000));
      controller.enqueue(new Uint8Array(8_000));
    },
    cancel() { cancelled = true; },
  }));
  const [result] = await smoke('https://example.test', [{ path: '/api/health', version: '1.2.3' }], { fetcher: async () => response });
  assert.equal(result.ok, false);
  assert.match(result.errors[0], /health JSON exceeds 16384 bytes/);
  assert.equal(cancelled, true);
});
