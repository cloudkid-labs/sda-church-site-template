import React from 'react';
import { GalleryAlbumGrid, GalleryGrid, GalleryVideoGrid } from '@cloudkid-labs/sda-church-site-core/gallery';
import { ChurchLanguageSwitcher } from '@cloudkid-labs/sda-church-site-core/locale';
import { galleryCopy } from '../data/galleryCopy';
import { galleryPhotoUrl, galleryVideoUrl } from '../lib/gallery';
import { site } from '../site-config';
const h = React.createElement;

export function GalleryScreen({ locale, payload }) {
  const { gallery, slug, galleries } = payload;
  const copy = galleryCopy[locale] ?? galleryCopy.en;
  const dates = new Intl.DateTimeFormat(locale === 'af' ? 'af-ZA' : 'en-ZA', { dateStyle: 'long', timeZone: 'UTC' });
  const format = date => dates.format(new Date(date + 'T00:00:00Z'));
  const back = h('a', { href: gallery ? '/gallery/' : '/' }, gallery ? copy.back : copy.home);
  return h('div', { className: 'sda-site', style: { '--sda-primary': site.theme.primary, '--sda-accent': site.theme.accent } },
    h(ChurchLanguageSwitcher, { site, className: 'template-language' }),
    h('main', { id: 'main', className: 'sda-page' },
      back,
      h('h1', null, gallery?.title[locale] ?? copy.title),
      gallery ? h(React.Fragment, null,
        h('time', { dateTime: gallery.date }, format(gallery.date)),
        h(GalleryGrid, { labels: copy, photos: gallery.photos.map(photo => ({
          thumbnail: galleryPhotoUrl(slug, photo.id, 'thumb'), full: galleryPhotoUrl(slug, photo.id, 'full'),
          width: photo.width, height: photo.height, alt: photo.alt[locale], caption: photo.caption[locale],
        })) }),
        h(GalleryVideoGrid, { labels: copy, videos: (gallery.videos ?? []).map(clip => ({
          src: galleryVideoUrl(slug, clip.id), poster: galleryPhotoUrl(slug, gallery.cover, 'thumb'),
          caption: clip.caption[locale],
          parts: Array.from({ length: (clip.parts ?? 1) - 1 }, (_, i) => galleryVideoUrl(slug, clip.id, i + 2)),
        })) }),
      ) : h(GalleryAlbumGrid, { labels: copy, galleries: galleries.map(album => ({
        href: '/gallery/' + album.slug + '/', date: album.date, dateLabel: format(album.date),
        cover: galleryPhotoUrl(album.slug, album.cover, 'thumb'), title: album.title[locale],
      })) }),
    ),
  );
}
