/// <reference types="astro/client" />
import type { APIRoute } from 'astro';
import { fontData } from 'astro:assets';
import theme from '/theme/article.scss?inline';

declare const __SITE_FONTS__: { name: string; cssVariable: keyof typeof fontData; fallbacks: string[] }[];

// On the website `<Font>` in the layout declares the fonts and their variables. The admin only loads this stylesheet.
const fontCss = __SITE_FONTS__.map(({ name, cssVariable, fallbacks }) => {
  const faces = fontData[cssVariable].map(({ src, weight, style }) => {
    const urls = src.map(({ url, format }) => `url("${url}")` + (format ? ` format("${format}")` : ''));
    return `@font-face { font-family: "${name}"; font-weight: ${weight}; font-style: ${style}; font-display: swap; src: ${urls.join(', ')}; }`;
  });
  return [...faces, `:root { ${cssVariable}: ${[`"${name}"`, ...fallbacks].join(', ')}; }`].join('\n');
});

export const GET: APIRoute = () => new Response([...fontCss, theme].join('\n'), {
  headers: { 'Content-Type': 'text/css; charset=utf-8', 'Cache-Control': 'no-store' },
});
