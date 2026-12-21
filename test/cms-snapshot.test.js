import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse } from 'parse5';
import { embedCmsSnapshot, readCmsSnapshot } from '../src/lib/cms-snapshot.js';

test('SSR CMS content uses a non-executable JSON block and round trips markup literally', () => {
  const value = { pages: [{ title: '</script><script>run()</script> $& 🎉' }], slug: 'home' };
  const serialized = embedCmsSnapshot(value);
  assert.match(serialized, /^<script type="application\/json" id="sda-cms-snapshot">/);
  assert.equal((serialized.match(/<\/script>/g) ?? []).length, 1);
  const root = parse(serialized);
  const block = root.childNodes.find(node => node.nodeName === 'html').childNodes.find(node => node.nodeName === 'head').childNodes[0];
  const document = { getElementById: (id) => id === block.attrs.find(item => item.name === 'id').value
    ? { getAttribute: (name) => block.attrs.find(item => item.name === name)?.value, textContent: block.childNodes[0].value } : null };
  assert.deepEqual(readCmsSnapshot(document), value);
});

test('missing, malformed, untyped, or incomplete CMS snapshots safely fall back', () => {
  assert.equal(readCmsSnapshot({ getElementById: () => null }), null);
  for (const [type, content] of [['application/json', '{'], ['text/javascript', '{}'], ['application/json', '{"slug":"home"}']]) {
    assert.equal(readCmsSnapshot({ getElementById: () => ({ getAttribute: () => type, textContent: content }) }), null);
  }
});
