import type { APIRoute } from 'astro';
import { cms } from '@shared/cms/sheltify-access.ts';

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

async function siteBaseUrl(): Promise<string> {
  const { SiteUrl } = await cms.tenantConfig;
  if (!SiteUrl) {
    throw new Error('SiteUrl is missing in the tenant configuration');
  }
  return SiteUrl.endsWith('/') ? SiteUrl : SiteUrl + '/';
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

  const urls = new Set((await sitemapPaths()).map(path => new URL(path.replace(/^\/+/, ''), baseUrl).href));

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
