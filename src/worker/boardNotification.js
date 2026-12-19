import { boardNotificationUrl, renderBoardNotification } from '@cloudkid-labs/sda-church-site-core/board-notification';

/**
 * Opt-in adapter for a church's validated enquiry handler. The template does
 * not expose a mail endpoint or pick recipient addresses, accounts, or assets.
 */
export async function buildBoardNotification(site, enquiry, assets) {
  const attachments = (await Promise.all((site.screenshots ?? []).map(async screenshot => {
    if (!assets || !screenshot.contentId) return null;
    try {
      const url = boardNotificationUrl(site.origin, screenshot.path);
      const response = await assets.fetch(new Request(url));
      if (!response.ok || response.headers.get('content-type')?.split(';')[0] !== 'image/png') return null;
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (bytes.length === 0 || bytes.length > 2 * 1024 * 1024) return null;
      let binary = '';
      for (const byte of bytes) binary += String.fromCharCode(byte);
      return {
        content: btoa(binary), contentId: screenshot.contentId, disposition: 'inline', type: 'image/png',
        filename: new URL(url).pathname.split('/').at(-1),
      };
    } catch {
      return null;
    }
  }))).filter(Boolean);
  const message = renderBoardNotification(site, enquiry, {
    inlineContentIds: attachments.map(({ contentId }) => contentId),
  });
  return { ...message, ...(attachments.length ? { attachments } : {}) };
}
