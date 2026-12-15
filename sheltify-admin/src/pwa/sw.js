// Receives images shared from other apps (Web Share Target, see manifest.webmanifest).
// The files are parked in the Cache Storage, the media library picks them up from there.
// Everything else goes to the network untouched: the admin is not meant to work offline.

const SHARE_TARGET_PATH = '/media/teilen';
const SHARED_FILES_CACHE = 'geteilte-dateien';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));

self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method === 'POST' && url.origin === self.location.origin && url.pathname === SHARE_TARGET_PATH) {
    event.respondWith(receiveSharedFiles(event.request));
  }
});

async function receiveSharedFiles(request) {
  const formData = await request.formData();
  const files = formData.getAll('files').filter(file => file instanceof File);

  await caches.delete(SHARED_FILES_CACHE);
  const cache = await caches.open(SHARED_FILES_CACHE);
  await Promise.all(files.map((file, index) => cache.put(`/geteilt/${index}`, new Response(file, {
    headers: {
      'Content-Type': file.type || 'application/octet-stream',
      'X-File-Name': encodeURIComponent(file.name),
    },
  }))));

  return Response.redirect('/media?geteilt=1', 303);
}
