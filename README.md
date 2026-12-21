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

## Optional homepage photo galleries

In `src/data/home-galleries.js`, set `archiveHref` to the church's existing
gallery archive and add its public albums to `albums`. Each entry takes
`href`, `cover` (a thumbnail URL), `date` (ISO `YYYY-MM-DD`), and a
localized `title` such as `{ af: 'Jeugsabbat', en: 'Youth Sabbath' }`.
The homepage sorts newest first, renders three cards per desktop row, and shows
**Load More** and **All Galleries** beneath the cards. Set the visibility key
`home.photo-galleries` to `false` to hide it.

The starter ships with no albums, so the section is hidden until configured.
This config displays public galleries only; it does not create the archive,
upload media or replace a church's existing publishing tools.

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
