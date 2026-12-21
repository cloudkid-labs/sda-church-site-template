const id = 'sda-cms-snapshot';

export function embedCmsSnapshot(value) {
  const serialized = JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026');
  return `<script type="application/json" id="${id}">${serialized}</script>`;
}

export function readCmsSnapshot(document) {
  const block = document.getElementById(id);
  if (!block || block.getAttribute('type') !== 'application/json') return null;
  try {
    const value = JSON.parse(block.textContent);
    return Array.isArray(value?.pages) && typeof value?.slug === 'string' ? value : null;
  } catch {
    return null;
  }
}
