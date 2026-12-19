import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import test from 'node:test';
import { BOARD_MAIL_LOGIN_GUIDE, buildBoardNotification } from '../src/worker/boardNotification.js';

const site = {
  origin: 'https://church.example',
  loginPath: '/board/sign-in',
  name: 'Example SDA Church',
};
const enquiry = {
  topic: 'Enquiry', name: 'Visitor', message: '<b>Hallo</b> & welcome\nSecond line',
  submittedAt: '2026-12-19', recordId: 'record-123',
};

test('renders a complete branded HTML email with the escaped visitor message on beige', async () => {
  const result = await buildBoardNotification(site, enquiry);
  assert.match(result.html, /^<!doctype html>\s*<html lang="en">/);
  assert.match(result.html, /<td bgcolor="#f6f2e9"[^>]*>\s*<h2[^>]*>Their message<\/h2>\s*<p[^>]*>&lt;b&gt;Hallo&lt;\/b&gt; &amp; welcome<br>Second line/);
  assert.ok(result.html.includes('href="https://church.example/board/sign-in"'));
  assert.ok(result.html.includes('Consent record: record-123'));
  assert.ok(result.text.includes(enquiry.message));
  assert.ok(result.text.includes('https://church.example/board/sign-in'));
  assert.ok(!('attachments' in result));
  assert.doesNotMatch(result.html, /src="cid:|sdatygerberg\.co\.za|sdastruisbaai\.co\.za/);
});

test('includes the bundled same-origin images and fallback links in order by default', async () => {
  const result = await buildBoardNotification(site, enquiry);
  assert.equal((result.html.match(/<img src="/g) ?? []).length, 3);
  let last = -1;
  for (const { path, label } of BOARD_MAIL_LOGIN_GUIDE) {
    const bytes = await readFile(new URL(`../public${path}`, import.meta.url));
    assert.equal(bytes.subarray(1, 4).toString(), 'PNG');
    const url = `${site.origin}${path}`;
    const next = result.html.indexOf(`src="${url}" alt="${label}"`);
    assert.ok(next > last);
    last = next;
    assert.ok(result.html.includes(`href="${url}"`));
    assert.ok(result.text.includes(url));
  }
});

test('supports a custom guide or no guide, while rejecting off-site image URLs', async () => {
  const custom = await buildBoardNotification({ ...site, screenshots: [{ path: '/custom.png', label: 'Custom' }] }, enquiry);
  assert.match(custom.html, /src="https:\/\/church\.example\/custom\.png"/);
  assert.doesNotMatch(custom.html, /board-mail-sign-in-1/);
  const none = await buildBoardNotification({ ...site, screenshots: [] }, enquiry);
  assert.doesNotMatch(none.html, /<img|Sign-in guide/);
  await assert.rejects(buildBoardNotification({ ...site, screenshots: [{ path: '//elsewhere.example/guide.png', label: 'Off-site' }] }, enquiry));
});
