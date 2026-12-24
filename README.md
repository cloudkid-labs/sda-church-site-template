# SDA church site template

This repository is the starter for an independent church website. It uses the shared `@cloudkid-labs/sda-church-site-core` React components and includes a bilingual CMS for adding, editing, enabling, and removing pages and page sections. Each church gets its own repository, CMS content bucket, Cloudflare Worker, domain, and deployment.

## Create a site

1. After this repository is enabled as a GitHub template, choose **Use this template** to create a new church repository.
2. Give the repository a church-specific name, then clone it.
3. Configure npm access to GitHub Packages. Add a classic token with `read:packages` to your local environment as `NODE_AUTH_TOKEN`.
4. Run `npm run setup` to set the church name, slug, domain, timezone, colors, map addresses and coordinates, package name, and Worker name.
5. Run `npm install`.
6. Create the R2 bucket named by `wrangler.jsonc`, add repository secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`, and set `PUBLIC_SITE_URL` as a repository variable. The workflows use `GITHUB_TOKEN` to read the shared package when repository package access allows it; otherwise add `GH_PACKAGES_READ_TOKEN` with `read:packages`.
7. In Cloudflare, protect `/admin*` and `/api/cms/*` with an Access application and restrict it to the church's authorized editors. Leave `/api/public/*` public. Confirm the Worker has no `workers.dev` endpoint, then dispatch **Deploy church site**.

Do not deploy while the sample configuration remains. `npm run setup` creates a custom domain route and an R2 bucket name, but the domain must belong to the church and be active in the same Cloudflare account. Create the bucket before deploying.

## Local development

```sh
npm install
npm run dev
```

The Astro preview shows the sample pages. To exercise CMS writes locally, run `npm run worker:dev`; Wrangler uses local R2 emulation. The editor and write API rely on Cloudflare Access in production.

## CMS content

Open `/admin` after configuring Access. The editor can add or remove pages, publish or hide them from navigation, add or remove text, callout, card, and map sections, edit Afrikaans and English copy, and save changes to the church's R2 bucket. The map uses the church address, coordinates, and directions links configured during setup. Public pages read only published and enabled content from `/api/public/pages`. CMS writes use `/api/cms/pages`, which must remain behind Access.

Page and section layout is shared through the core package; each site owns its content and theme. The core provides text, callout, card-grid, FAQ, image, link-list, and map blocks. Church-specific integrations stay in that church's repo.

## Visibility configuration

Set optional keys in `src/site.json` under `visibility`. Missing keys remain visible; `false` hides that element and its descendants. Use dotted keys such as:

```json
{
  "visibility": {
    "language.switcher": false,
    "navigation.brand": false,
    "page.home.title": false,
    "page.home.block.service-times.card.0.title": false
  }
}
```

The shared core applies keys to navigation, page headings and intros, CMS blocks and their nested fields, cards, FAQs, links, and map details. The key paths use each block's `id`; indexed blocks use their current position. This file is build-time configuration, so changes need a deploy. Page and block visibility can also be changed in the CMS editor.

The template uses Core's `ChurchLocaleProvider` and `ChurchLanguageSwitcher`. The configured default locale is rendered first for hydration, then a visitor's saved choice is restored across page navigation. Custom React components can read and change that same choice with `useChurchLocale()`.

## Optional galleries

The starter hides galleries until configured. It uses Core's paged homepage
grid, photo viewer, video player and shared editor layout. A church can choose:

- **Use an existing archive:** set `archiveHref` and add public album summaries
  in `src/data/home-galleries.js` (each has `href`, `cover`, ISO `date`,
  and bilingual `title`). The homepage starts with three albums and adds
  three per **Load More** click. **All Galleries** opens the archive.
- **Manage albums in the starter:** set `managed: true` in the same file.
  Reserve `/gallery/` for the built-in archive. Keep the CMS R2 bucket private
  and protect both `/admin*` and `/api/cms/*` with the configured Cloudflare
  Access application. Keep the published `/gallery/*` and `/media/gallery/*`
  routes public; their Worker checks the published snapshot before serving any
  media. Use site-specific R2 buckets and Access settings in each environment.

For managed uploads, add these binding keys at the top level of Wrangler
configuration (and separately under any named environments):

```json
{
  "images": { "binding": "IMAGES" },
  "media": { "binding": "MEDIA" }
}
```

Use **Gallery editor** in `/admin/`: enter the date and both titles, save a draft,
upload media, choose a cover photo, then publish. Save, Publish and Delete are
immediately above the upload area. JPEG/PNG are limited to 5 MiB each. MP4s are
limited to 180 seconds and 25 MiB; Cloudflare Media downsamples them to fit
960×540 and stores up to three playable parts for longer clips. Media
Transformations may incur Cloudflare usage charges; verify the plan before
enabling them. Nothing is published automatically.
Set `home.photo-galleries: false` under visibility to hide only the homepage section.

## Newsletter signup

Core's `CmsPage` renders the configurable newsletter form on the home page when `site.newsletter.enabled` is true. The starter leaves it disabled. To enable it, update `src/site.json` with the public Turnstile site key and the church's localized copy. Add a working privacy policy route and set `privacyHref`.

```json
{
  "newsletter": {
    "enabled": true,
    "endpoint": "/api/newsletter",
    "turnstileSiteKey": "public-site-key",
    "privacyHref": "/privacy/",
    "copy": {
      "title": { "af": "Bly op hoogte", "en": "Stay in touch" },
      "consent": { "af": "Ek stem in om nuusbriewe te ontvang.", "en": "I agree to receive newsletters." }
    }
  }
}
```

The template Worker endpoint is an optional Brevo example. Set `NEWSLETTER_LIST_ID` and `TURNSTILE_HOSTNAMES` in `wrangler.jsonc`, choose a rate-limit namespace ID unique within the Cloudflare account, and add `BREVO_API_KEY` and `TURNSTILE_SECRET_KEY` with `npx wrangler secret put`. Configure the Turnstile site key for the site's hostname. The endpoint stays disabled until all settings and the rate limiter are present; it validates consent and Turnstile before adding a contact to the configured Brevo list. Keep production and development lists and credentials separate. Core handles the public form; the Worker owns the provider and secrets.

## Core update policy

Dependabot checks GitHub Packages weekly. Add `GH_PACKAGES_READ_TOKEN` as a Dependabot secret. The included workflow enables auto-merge for patch and minor updates within the current major version only after the build succeeds. Major updates stay open for church review. Protect `main` and require the `Build church site / build` and `Require review for major core updates / major-core-review` checks; the latter remains failed until a maintainer approves a major update. Enable GitHub auto-merge in the repository settings.

## Independent deployment

The template only contains the site application and deployment workflow. Cloudflare resources and secrets are created separately in each church account. The deploy workflow is manual by default, so creating a repository from this template does not publish a site.

## Optional Board Mail notification

Use `await buildBoardNotification(site, enquiry)` from
`src/worker/boardNotification.js` in a validated enquiry or Board Mail handler.
It returns an English subject, a plain-text fallback, and responsive HTML
with the SDA beige and navy palette. The visitor's original message appears
in a dedicated beige panel. The adapter does not create a mail route, set
recipients, or grant sign-in access.

Pass your church's name and HTTPS origin, with an optional email, address,
and sign-in path (default: `/login`). The default `BOARD_MAIL_LOGIN_GUIDE`
uses the three bundled screenshots from the Struisbaai site under
`public/images/login/`: open the mobile menu, select Sign in (Teken in),
then select Continue with Google. On desktop, skip opening the mobile menu.
Pass your own `site.screenshots` for different controls or an empty array to
omit the guide. Images and sign-in links always use your own site origin.

For Cloudflare Email, pass the returned `subject`, `text`, and `html`
with your configured sender and recipient. For Brevo, map `text` to
`textContent` and `html` to `htmlContent`. The email uses hosted images,
not inline MIME parts or separate files; the guide links remain usable if
an email client blocks remote images.

## Optional release checks

The build checks that Astro generated an HTML homepage. The manual deploy also
offers an optional **smoke** check against the configured `PUBLIC_SITE_URL`.
It checks the homepage without signing in, following redirects or submitting
anything. It is off by default; no church is switched to a new release gate.

For an existing site, adopt `scripts/release.mjs` and the
`scripts/release/checks.mjs` helper with `parse5` as a development dependency.
Configure reviewed, same-origin GET assertions for your environment, for example:

```json
{
  "smoke": [
    { "path": "/", "status": 200, "contentType": "text/html" },
    { "path": "/api/health", "status": 200, "contentType": "application/json", "version": "1.2.3" }
  ]
}
```

Run `node scripts/release.mjs smoke "$PUBLIC_SITE_URL" config.json`. Match the
health response/version and the anonymous route statuses to the actual site;
do not use a production URL for a devtest check. This helper does not load auth
tokens, replace existing deep smoke tests, or relax a blocked response to a pass.

To opt into CSP generation, add exactly one indented
`# CSP-PLACEHOLDER` line under `/*` in `public/_headers` and pass a config
containing `csp.directives` (ordered directive names with arrays of source
tokens, including `script-src`) to `node scripts/release.mjs build config.json`
after Astro builds. The helper copies the exact source policy and adds the
built inline script hashes (also to `script-src-elem` when configured); it does
not choose allowed hosts, relax headers, or
change indexing rules. On sites with an existing CSP generator, compare old and
new generated headers for devtest and production builds before switching the
wrapper. Compare effective CSP and preview indexing behavior in devtest first,
then run both old and new liveness checks before replacing the production gate.
Keep all zone bindings, route/host settings, CSP source allowances and auth rules
in the site.

## Optional authenticated Board Mail integration

This starter does not provision mailboxes or a members login. When a church adds Board Mail, use the shared `@cloudkid-labs/sda-church-site-core/board-mail` policy module. Verify the session on every route, require the existing mailbox send permission (not CMS admin access), restrict mutations to the same mailbox and preserve protected identities. Both Trash and Restore require same-origin mutation requests; permanent deletion requires a visible record already in Trash and explicit confirmation. After a successful mutation, remove the affected row from the on-screen Trash list and refresh its data. Test the normal and denied paths with synthetic mail in a separate test bucket; never test permanent deletion against real messages.
