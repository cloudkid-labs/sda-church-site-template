import React from 'react';
import { renderToString } from 'react-dom/server';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { isCmsSlug, validateCmsPage } from '@cloudkid-labs/sda-church-site-core/cms';
import { localize } from '@cloudkid-labs/sda-church-site-core';
import { ChurchApp } from '../components/ChurchApp.jsx';
import { DEFAULT_PAGES } from '../data/default-pages.js';
import { site } from '../site-config.js';
import { handleNewsletter } from './newsletter.js';
import { homeGalleries } from '../data/home-galleries.js';
import { publicGalleryList, publishedGallery, serveGalleryPhoto, serveGalleryVideo,
  serveDraftGalleryPhoto, serveDraftGalleryVideo, handleGalleries, readGalleryJson } from './gallery';

const json = (value, status = 200) => new Response(JSON.stringify(value), {
  status,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
});

let accessJwks;
let accessJwksIssuer;

async function editorIdentity(request, env) {
  const hostname = new URL(request.url).hostname;
  if (hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]') return 'local-development';
  const teamDomain = env.CF_ACCESS_TEAM_DOMAIN?.trim();
  const audience = env.CF_ACCESS_AUD?.trim();
  const token = request.headers.get('CF-Access-Jwt-Assertion');
  if (!teamDomain || !audience || !token || !/^[a-z0-9.-]+$/i.test(teamDomain)) return null;
  const issuer = `https://${teamDomain}`;
  if (!accessJwks || accessJwksIssuer !== issuer) {
    accessJwks = createRemoteJWKSet(new URL(`${issuer}/cdn-cgi/access/certs`));
    accessJwksIssuer = issuer;
  }
  try {
    const { payload } = await jwtVerify(token, accessJwks, { issuer, audience });
    return payload.sub || payload.email || 'access-editor';
  } catch {
    return null;
  }
}

async function getPages(bucket) {
  const merged = new Map(DEFAULT_PAGES.map((page) => [page.slug, page]));
  const removed = await bucket.list({ prefix: 'deleted/' });
  for (const object of removed.objects) merged.delete(object.key.slice('deleted/'.length));
  const saved = await bucket.list({ prefix: 'pages/' });
  for (const object of saved.objects) {
    const slug = object.key.slice('pages/'.length, -'.json'.length);
    const stored = await bucket.get(object.key);
    if (stored) merged.set(slug, await stored.json());
  }
  return [...merged.values()];
}

async function getPublicPages(bucket) {
  return (await getPages(bucket)).filter((page) => page.enabled !== false && page.status !== 'draft');
}

async function cms(request, env) {
  const url = new URL(request.url);
  const slug = url.searchParams.get('slug');
  if (!(await editorIdentity(request, env))) return json({ error: 'unauthorized' }, 401);
  if (request.method === 'GET') {
    const pages = await getPages(env.CMS);
    if (slug) return json(pages.find((page) => page.slug === slug) ?? { error: 'not found' }, pages.some((page) => page.slug === slug) ? 200 : 404);
    return json(pages);
  }

  if (request.method === 'PUT') {
    const size = Number(request.headers.get('content-length') ?? 0);
    if (size > 65536) return json({ error: 'page is too large' }, 413);
    let input;
    try { input = await request.json(); } catch { return json({ error: 'invalid JSON' }, 400); }
    const result = validateCmsPage(input);
    if (!result.ok) return json({ error: 'invalid page', fields: result.errors }, 400);
    await env.CMS.delete(`deleted/${result.value.slug}`);
    await env.CMS.put(`pages/${result.value.slug}.json`, JSON.stringify(result.value), {
      httpMetadata: { contentType: 'application/json; charset=utf-8' },
    });
    return json(result.value);
  }

  if (request.method === 'DELETE') {
    if (!isCmsSlug(slug)) return json({ error: 'invalid slug' }, 400);
    await env.CMS.delete(`pages/${slug}.json`);
    await env.CMS.put(`deleted/${slug}`, 'removed');
    return new Response(null, { status: 204 });
  }

  return json({ error: 'method not allowed' }, 405);
}

function slugForPath(pathname) {
  const parts = pathname.split('/').filter(Boolean);
  return parts[0] ?? 'home';
}

function serialize(value) {
  return JSON.stringify(value).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
}

async function notFound(url, env, request) {
  const response = await env.ASSETS.fetch(new Request(new URL('/404.html', url), request));
  return new Response(response.body, { status: 404, headers: response.headers });
}

async function renderPage(request, env) {
  const url = new URL(request.url);
  const slug = slugForPath(url.pathname);
  const pages = await getPublicPages(env.CMS);
  const page = pages.find((candidate) => candidate.slug === slug);
  let publishedGalleries;
  let galleryPayload;
  if (homeGalleries.managed && (slug === 'home' || slug === 'gallery')) {
    publishedGalleries = await publicGalleryList(env.CMS);
    if (slug === 'gallery') {
      const galleryRoute = /^\/gallery(?:\/([a-z0-9]+(?:-[a-z0-9]+)*))?\/?$/.exec(url.pathname);
      if (!galleryRoute) return notFound(url, env, request);
      if (galleryRoute[1]) {
        const gallery = await publishedGallery(env.CMS, galleryRoute[1]);
        if (!gallery) return notFound(url, env, request);
        galleryPayload = { gallery, slug: galleryRoute[1] };
      } else galleryPayload = { galleries: publishedGalleries };
    }
  }
  if (!page && !galleryPayload) return notFound(url, env, request);
  const htmlResponse = await env.ASSETS.fetch(new Request(new URL('/index.html', url), request));
  if (!htmlResponse.ok) return htmlResponse;

  const rendered = renderToString(React.createElement(ChurchApp, {
    initialPages: pages,
    initialSlug: slug,
    initialLoaded: true,
    forceAdmin: false,
    publishedGalleries,
    galleryPayload,
  }));
  const snapshot = serialize({ pages, slug, publishedGalleries, galleryPayload });
  const title = localize(galleryPayload?.gallery?.title ?? (galleryPayload ? {af:'Fotogalery',en:'Photo gallery'} : page.title), site.defaultLocale, site.defaultLocale);
  const canonical = new URL(url.pathname.endsWith('/') ? url.pathname : `${url.pathname}/`, site.url || url.origin).href;
  let html = await htmlResponse.text();
  const app = /(<div id="app">)[\s\S]*?(<\/div>\s*<script[^>]*id="cms-root-end")/;
  if (!app.test(html)) return new Response('Page unavailable', { status: 503, headers: { 'cache-control': 'no-store' } });
  html = html.replace(app, (_match, open, close) => `${open}${rendered}${close}`);
  html = html.replace(/<title>[\s\S]*?<\/title>/, `<title>${escapeHtml(title)}</title>`);
  html = html.replace(/<link rel="canonical"[^>]*>/, `<link rel="canonical" href="${escapeHtml(canonical)}" />`);
  html = html.replace('</head>', `<script>window.__SDA_CMS_SNAPSHOT__=${snapshot};</script></head>`);
  const headers = new Headers(htmlResponse.headers);
  headers.set('content-type', 'text/html; charset=utf-8');
  for (const field of ['etag', 'last-modified', 'content-length', 'content-encoding']) headers.delete(field);
  headers.set('cache-control', galleryPayload || publishedGalleries ? 'no-store' : 'public, max-age=60, stale-while-revalidate=300');
  return new Response(request.method === 'HEAD' ? null : html, { status: 200, headers });
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]);
}

function isAssetPath(pathname) {
  return pathname.startsWith('/_astro/') || /\.[a-z0-9]{1,8}$/i.test(pathname);
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === '/api/public/pages') {
      if (request.method !== 'GET') return json({ error: 'method not allowed' }, 405);
      const slug = url.searchParams.get('slug');
      const pages = await getPublicPages(env.CMS);
      if (slug) return json(pages.find((page) => page.slug === slug) ?? { error: 'not found' }, pages.some((page) => page.slug === slug) ? 200 : 404);
      return json(pages);
    }
    if (url.pathname === '/api/newsletter') return handleNewsletter(request, env);
    if (url.pathname === '/api/cms/pages') return cms(request, env);
    if (url.pathname.startsWith('/api/cms/gallery') || url.pathname === '/api/cms/galleries') {
      if (!homeGalleries.managed) return json({ error: 'not found' }, 404);
      const actor = await editorIdentity(request, env);
      if (!actor) return json({ error: 'unauthorized' }, 401);
      if (!env.CMS) return json({ error: 'storage unavailable' }, 503);
      if (url.pathname === '/api/cms/galleries') return handleGalleries(request, env, env.CMS, actor, readGalleryJson);
      if (url.pathname === '/api/cms/gallery-photo') return serveDraftGalleryPhoto(request, env.CMS);
      if (url.pathname === '/api/cms/gallery-video') return serveDraftGalleryVideo(request, env.CMS);
      return json({ error: 'not found' }, 404);
    }
    if (url.pathname.startsWith('/media/gallery/')) {
      if (!homeGalleries.managed) return new Response(null, { status: 404, headers: { 'cache-control': 'no-store' } });
      return /\/clip(?:-[23])?\.mp4$/.test(url.pathname)
        ? serveGalleryVideo(request, env) : serveGalleryPhoto(request, env, ctx);
    }
    if (['/admin', '/admin/', '/admin/index.html'].includes(url.pathname)) {
      if (!(await editorIdentity(request, env))) return json({ error: 'unauthorized' }, 401);
      return env.ASSETS.fetch(new Request(new URL('/admin/index.html', url), request));
    }
    if (isAssetPath(url.pathname)) return env.ASSETS.fetch(request);
    if (request.method !== 'GET' && request.method !== 'HEAD') return json({ error: 'method not allowed' }, 405);
    return renderPage(request, env);
  },
};
