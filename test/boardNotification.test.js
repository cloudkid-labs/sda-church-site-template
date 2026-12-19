import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import test from 'node:test';
import { BOARD_MAIL_LOGIN_GUIDE, buildBoardNotification } from '../src/worker/boardNotification.js';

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


test('embeds the three bundled sign-in steps in order', async () => {
  const guide = { ...site, screenshots: BOARD_MAIL_LOGIN_GUIDE };
  const message = await buildBoardNotification(guide, enquiry, { async fetch(request) {
    const png = await readFile(new URL(`../public${new URL(request.url).pathname}`, import.meta.url));
    return new Response(png, { headers: { 'content-type': 'image/png' } });
  } });
  assert.deepEqual(message.attachments.map(({ filename }) => filename), [
    'board-mail-sign-in-1-open-menu.png',
    'board-mail-sign-in-2-select-sign-in.png',
    'board-mail-sign-in-3-continue-with-google.png',
  ]);
  for (const { path, contentId } of BOARD_MAIL_LOGIN_GUIDE) {
    assert.ok(message.html.includes(`src="cid:${contentId}"`));
    assert.ok(message.text.includes(`https://church.example${path}`));
  }
});
