import { existsSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import * as sass from 'sass';

const THEME_PATH = '/provided-article-theme.css';

/**
 * Serves the site's article theme (`theme/article.scss`) compiled as `/provided-article-theme.css`,
 * which sheltify-admin loads for its article preview.
 * The dev server compiles it on every request, so theme changes show up after reloading the admin.
 * Builds write it into the output directory.
 */
export default function articleTheme() {
  let source = '';

  const compile = () => sass.compile(source).css;

  return {
    name: 'article-theme',
    hooks: {
      'astro:config:setup': ({ config }) => {
        source = fileURLToPath(new URL('theme/article.scss', config.root));
      },
      'astro:server:setup': ({ server, logger }) => {
        if (!existsSync(source)) return;
        server.middlewares.use((req, res, next) => {
          if (req.url?.split('?')[0] !== THEME_PATH) return next();
          res.setHeader('Content-Type', 'text/css; charset=utf-8');
          res.setHeader('Cache-Control', 'no-store');
          try {
            res.end(compile());
          } catch (error) {
            logger.error(String(error));
            res.statusCode = 500;
            res.end(`/* ${String(error).replaceAll('*/', '* /')} */`);
          }
        });
      },
      'astro:build:done': async ({ dir, logger }) => {
        if (!existsSync(source)) return;
        await writeFile(new URL(THEME_PATH.slice(1), dir), compile());
        logger.info(`wrote ${THEME_PATH}`);
      },
    },
  };
}
