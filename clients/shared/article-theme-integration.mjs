import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/**
 * Serves the site's article theme (`theme/article.scss`) compiled as `/provided-article-theme.css`,
 * which sheltify-admin loads for its article preview.
 */
export default function articleTheme() {
  return {
    name: 'article-theme',
    hooks: {
      'astro:config:setup': ({ config, injectRoute, updateConfig }) => {
        if (!existsSync(fileURLToPath(new URL('theme/article.scss', config.root)))) return;
        injectRoute({
          pattern: '/provided-article-theme.css',
          entrypoint: new URL('./article-theme-endpoint.ts', import.meta.url),
          prerender: true,
        });
        const fonts = (config.fonts ?? []).map(({ name, cssVariable, fallbacks = [] }) => ({ name, cssVariable, fallbacks }));
        updateConfig({ vite: { define: { __SITE_FONTS__: JSON.stringify(fonts) } } });
      },
    },
  };
}
