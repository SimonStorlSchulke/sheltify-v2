const isProd =
  (import.meta as any).env?.ENVIRONMENT === 'production' ||
  (typeof window !== 'undefined' &&
    !window.location.origin.startsWith('http://localhost'));

const apiUrl = isProd ? 'https://editor.sheltify.de/api/' : 'http://localhost:3000/api/';

export const config = {
  apiUrl,
  uploadsUrl: `${apiUrl}uploads/`,
  staticUrl: `${apiUrl}static/`,
};
