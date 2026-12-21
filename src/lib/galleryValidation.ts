import { isCmsSlug } from '@cloudkid-labs/sda-church-site-core/cms';

export function isValidSlug(slug: unknown): slug is string {
  return typeof slug === 'string' && slug.length <= 60 && isCmsSlug(slug);
}

export function isIsoDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const instant = new Date(value + 'T00:00:00Z');
  return Number.isFinite(instant.getTime()) && instant.toISOString().slice(0, 10) === value;
}
