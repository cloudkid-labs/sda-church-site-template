import { createHash } from 'node:crypto';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parse } from 'parse5';

const CSP_MARKER = '# CSP-PLACEHOLDER';
const cspHeader = /^\s*content-security-policy\s*:/i;

export function inlineScriptHashes(html) {
  const hashes = new Set();
  const normalized = html.replace(/\r\n?/g, '\n');
  const visit = (node) => {
    if (node.tagName === 'script' && !node.attrs.some(({ name }) => name === 'src')) {
      const location = node.sourceCodeLocation;
      if (!location?.startTag || !location?.endTag) throw new Error('Unclosed inline script in built HTML');
      const script = normalized.slice(location.startTag.endOffset, location.endTag.startOffset);
      if (script.trim()) hashes.add(`'sha256-${createHash('sha256').update(script, 'utf8').digest('base64')}'`);
    }
    for (const child of node.childNodes ?? []) visit(child);
  };
  visit(parse(normalized, { sourceCodeLocationInfo: true }));
  return [...hashes].sort();
}

function policies(policy, hashes) {
  if (!policy || typeof policy !== 'object' || Array.isArray(policy) || !Array.isArray(policy['script-src'])) {
    throw new Error('CSP requires explicit directives including script-src');
  }
  return Object.entries(policy).map(([name, values]) => {
    if (!/^[a-z0-9-]+$/.test(name) || !Array.isArray(values) ||
        values.some(v => typeof v !== 'string' || !v || /[;\s\x00-\x1f\x7f]/.test(v))) {
      throw new Error(`Invalid CSP directive: ${name}`);
    }
    const sources = ['script-src', 'script-src-elem'].includes(name) ? [...new Set([...values, ...hashes])] : values;
    return [name, ...sources].join(' ');
  }).join('; ');
}

export function withGeneratedCsp(source, policy, hashes, { requireInlineScripts = true } = {}) {
  const lines = source.split(/\r?\n/);
  const markers = lines.flatMap((line, i) => line.trim() === CSP_MARKER ? [i] : []);
  if (markers.length !== 1) throw new Error('Expected one # CSP-PLACEHOLDER in _headers');
  if (lines.some(line => cspHeader.test(line))) throw new Error('Existing CSP would conflict with generated CSP');
  const i = markers[0];
  const route = lines.slice(0, i).reverse().find(line => /^\S/.test(line) && !line.startsWith('#'));
  if (route?.trim() !== '/*' || !/^\s/.test(lines[i])) throw new Error('CSP placeholder must be indented under /*');
  if (requireInlineScripts && hashes.length === 0) throw new Error('No inline scripts found; refusing to generate CSP');
  if (hashes.some(hash => !/^'sha256-[A-Za-z0-9+/]{43}='$/.test(hash))) throw new Error('Invalid script hash');
  lines[i] = `  Content-Security-Policy: ${policies(policy, hashes)}`;
  return lines.join(source.includes('\r\n') ? '\r\n' : '\n');
}

async function* htmlIn(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const file = join(directory, entry.name);
    if (entry.isDirectory()) yield* htmlIn(file);
    else if (entry.isFile() && entry.name.endsWith('.html')) yield file;
  }
}

export async function checkBuild(dist, csp) {
  const home = await readFile(join(dist, 'index.html'), 'utf8');
  if (!/<html[\s>]/i.test(home) || !home.trim()) throw new Error('Built homepage must be an HTML document');
  if (!csp) return 0;
  const hashes = new Set();
  for await (const file of htmlIn(dist)) {
    for (const hash of inlineScriptHashes(await readFile(file, 'utf8'))) hashes.add(hash);
  }
  const path = join(dist, '_headers');
  const source = await readFile(path, 'utf8');
  await writeFile(path, withGeneratedCsp(source, csp.directives, [...hashes].sort(), csp));
  return hashes.size;
}

function cleanOrigin(value) {
  const url = new URL(value);
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if ((!local && url.protocol !== 'https:') || !/^https?:$/.test(url.protocol) ||
      url.pathname !== '/' || url.username || url.password || url.search || url.hash) {
    throw new Error('Smoke URL must be a bare HTTPS origin (HTTP allowed only for local tests)');
  }
  return url;
}

const MAX_HEALTH_BYTES = 16 * 1024;

async function healthJson(response) {
  const tooLarge = () => new Error(`health JSON exceeds ${MAX_HEALTH_BYTES} bytes`);
  if (Number(response.headers.get('Content-Length')) > MAX_HEALTH_BYTES) throw tooLarge();
  const reader = response.body?.getReader();
  if (!reader) throw new Error('missing health JSON response body');
  const decoder = new TextDecoder();
  let length = 0;
  let text = '';
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return JSON.parse(text + decoder.decode());
      length += value.byteLength;
      if (length > MAX_HEALTH_BYTES) {
        await reader.cancel();
        throw tooLarge();
      }
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    reader.releaseLock();
  }
}

export async function smoke(origin, checks, { fetcher = fetch } = {}) {
  const base = cleanOrigin(origin);
  if (!Array.isArray(checks) || !checks.length || checks.length > 20) throw new Error('Configure from 1 to 20 smoke checks');
  const prepared = checks.map(check => {
    const { path, status = 200, contentType, headers = {}, version } = check;
    if (typeof path !== 'string' || !/^\/(?!\/)[^?\s#\\]*$/.test(path) ||
        !Number.isInteger(status) || status < 200 || status > 599 ||
        (contentType !== undefined && typeof contentType !== 'string')) throw new Error('Invalid smoke check');
    const url = new URL(path, base);
    if (url.origin !== base.origin) throw new Error('Smoke checks cannot leave their origin');
    return { url, path, status, contentType, headers, version };
  });
  return Promise.all(prepared.map(async ({ url, path, status, contentType, headers, version }) => {
    const errors = [];
    try {
      const response = await fetcher(url, { method: 'GET', redirect: 'manual', signal: AbortSignal.timeout(10_000) });
      if (response.status !== status) errors.push(`expected HTTP ${status}; got ${response.status}`);
      if (contentType && (response.headers.get('Content-Type') ?? '').split(';')[0].trim().toLowerCase() !== contentType.toLowerCase()) errors.push(`expected Content-Type ${contentType}`);
      for (const [name, value] of Object.entries(headers)) {
        if (response.headers.get(name) !== value) errors.push(`unexpected ${name} header`);
      }
      try {
        if (version !== undefined && response.status === status) {
          if ((await healthJson(response))?.version !== version) errors.push(`expected health version ${version}`);
        }
      } finally {
        if (response.body && !response.bodyUsed) await response.body.cancel();
      }
    } catch (error) {
      errors.push(`GET failed: ${error.message}`);
    }
    return { path, ok: !errors.length, errors };
  }));
}
