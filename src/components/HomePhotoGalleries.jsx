import React from 'react';
import { localize } from '@cloudkid-labs/sda-church-site-core';
import { PagedGalleryGrid } from '@cloudkid-labs/sda-church-site-core/gallery';
import { homeGalleries } from '../data/home-galleries.js';
import { site } from '../site-config.js';
import { galleryPhotoUrl } from '../lib/gallery';

const copy = {
  af: { browse: 'Fotogalerye', empty: 'Daar is nog geen fotogalerye nie.', loadMore: 'Laai meer', allGalleries: 'Alle galerye' },
  en: { browse: 'Photo galleries', empty: 'There are no photo galleries yet.', loadMore: 'Load More', allGalleries: 'All Galleries' },
};

export function HomePhotoGalleries({ locale, published = [] }) {
  const { managed } = homeGalleries;
  const archiveHref = managed ? '/gallery/' : homeGalleries.archiveHref;
  const albums = managed ? published.map(album => ({
    ...album, href: '/gallery/' + album.slug + '/', cover: galleryPhotoUrl(album.slug, album.cover, 'thumb'),
  })) : homeGalleries.albums;
  if (!archiveHref || !albums.length) return null;
  const labels = copy[locale] ?? copy[site.defaultLocale] ?? copy.en;
  const dates = new Intl.DateTimeFormat(locale === 'af' ? 'af-ZA' : 'en-ZA', { dateStyle: 'long', timeZone: 'UTC' });
  const galleries = [...albums].sort((a, b) => b.date.localeCompare(a.date)).map(album => ({
    href: album.href,
    cover: album.cover,
    title: localize(album.title, locale, site.defaultLocale),
    date: album.date,
    dateLabel: dates.format(new Date(album.date + 'T00:00:00Z')),
  }));
  return React.createElement('section', { 'aria-labelledby': 'home-galleries-title' },
    React.createElement('h2', { id: 'home-galleries-title' }, labels.browse),
    React.createElement(PagedGalleryGrid, { galleries, labels, archiveHref }),
  );
}
