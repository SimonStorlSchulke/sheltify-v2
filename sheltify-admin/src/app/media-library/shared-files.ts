/** Query parameter the service worker (src/pwa/sw.js) adds when it redirects to the media library after a share */
export const SHARED_FILES_PARAM = 'geteilt';

/** Must match the cache name in src/pwa/sw.js */
const SHARED_FILES_CACHE = 'geteilte-dateien';

/** Returns the files shared to the admin from another app and removes them from the cache */
export async function takeSharedFiles(): Promise<File[]> {
  if (!('caches' in window) || !await caches.has(SHARED_FILES_CACHE)) return [];

  const cache = await caches.open(SHARED_FILES_CACHE);
  const fileIndex = (request: Request) => Number(new URL(request.url).pathname.split('/').pop());
  const requests = [...await cache.keys()].sort((a, b) => fileIndex(a) - fileIndex(b));
  const files = await Promise.all(requests.map(async (request, index) => {
    const response = await cache.match(request);
    if (!response) return undefined;
    const name = decodeURIComponent(response.headers.get('X-File-Name') ?? '') || `geteilt-${index + 1}`;
    const type = response.headers.get('Content-Type') ?? '';
    return new File([await response.blob()], name, { type });
  }));

  await caches.delete(SHARED_FILES_CACHE);
  return files.filter(file => file !== undefined);
}
