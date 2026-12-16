import type { APIRoute } from 'astro';
import { cms } from '@shared/cms/sheltify-access.ts';
import { absolutePageUrl, siteBaseUrl } from '@shared/cms/site-url.ts';

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

async function sitemapPaths(): Promise<string[]> {
  const [pages, blogs, animals] = await Promise.all([
    cms.getStaticPathsPages(),
    cms.getStaticPathsBlogs(),
    cms.getStaticPathsAnimals(),
  ]);

  return [
    '/',
    ...pages.map(({ params }) => '/' + params.path),
    ...blogs.map(({ params }) => '/blog/' + params.title),
    ...animals.map(({ params }) => '/tierartikel/' + params.animalNames),
  ];
}

export const robotsTxt: APIRoute = async () => {
  const sitemapUrl = new URL('sitemap.xml', await siteBaseUrl()).href;
  const text = ['User-agent: *', 'Allow: /', '', `Sitemap: ${sitemapUrl}`, ''].join('\n');

  return new Response(text, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
};

export const sitemapXml: APIRoute = async () => {
  const baseUrl = await siteBaseUrl();

  const urls = new Set((await sitemapPaths()).map(path => absolutePageUrl(baseUrl, path)));

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...Array.from(urls, url => `  <url><loc>${escapeXml(url)}</loc></url>`),
    '</urlset>',
    '',
  ].join('\n');

  return new Response(xml, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  });
};
