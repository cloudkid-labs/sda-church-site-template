import React from 'react';
import { hydrateRoot } from 'react-dom/client';
import { ChurchApp } from '../components/ChurchApp.jsx';
import { DEFAULT_PAGES } from '../data/default-pages.js';
import { readCmsSnapshot } from '../lib/cms-snapshot.js';

const snapshot = readCmsSnapshot(document);
const pathSlug = window.location.pathname.split('/').filter(Boolean)[0];
const initialProps = snapshot
  ? { initialPages: snapshot.pages, initialSlug: snapshot.slug, initialLoaded: true, publishedGalleries: snapshot.publishedGalleries, galleryPayload: snapshot.galleryPayload }
  : { initialPages: DEFAULT_PAGES, initialSlug: pathSlug ?? 'home', initialLoaded: true };
initialProps.forceAdmin = window.location.pathname.replace(/\/$/, '') === '/admin';
hydrateRoot(document.getElementById('app'), React.createElement(ChurchApp, initialProps));
