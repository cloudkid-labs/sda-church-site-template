import assert from 'node:assert/strict';
import test from 'node:test';
import { buildBoardNotification } from '../src/worker/boardNotification.js';

const site = {
  origin: 'https://church.example',
  name: 'Example SDA Church',
  screenshots: [{ path: '/sign-in.png', label: 'How to sign in', contentId: 'guide@church.example' }],
};
const enquiry = { topic: 'Enquiry', name: 'Visitor', message: '<b>Hallo</b>', submittedAt: '2026-12-19' };
test('embeds local images only when fetched, keeping plain links either way', async () => {
  const assets = { async fetch(request) {
    assert.equal(request.url, 'https://church.example/sign-in.png');
    return new Response(new Uint8Array([137, 80, 78, 71]), { headers: { 'Content-Type': 'image/png' } });
  } };
  const message = await buildBoardNotification(site, enquiry, assets);
  const fallback = await buildBoardNotification(site, enquiry);
  assert.equal(message.attachments[0].disposition, 'inline');
  assert.match(message.html, /src="cid:guide@church.example"/);
  assert.match(message.html, /&lt;b&gt;Hallo&lt;\/b&gt;/);
  assert.equal(fallback.attachments, undefined);
  assert.doesNotMatch(fallback.html, /src="cid:/);
  assert.match(fallback.text, /https:\/\/church\.example\/sign-in\.png/);
});
