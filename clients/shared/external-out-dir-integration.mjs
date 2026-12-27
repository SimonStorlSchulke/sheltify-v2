import { cp, mkdir, readdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

/**
 * For an output directory outside of the working directory, Astro keeps its temporary build files in
 * `<cwd>/.astro`, which all sites share, and moves assets from there with `rename`. Building two sites
 * at once or onto another file system would fail.
 * Such builds therefore go into `dist/.build/<site>` first and are copied to the output directory at the end.
 * Has to be the last integration, so the output of the others is copied too.
 */
export default function externalOutDir() {
  let target;

  return {
    name: 'external-out-dir',
    hooks: {
      'astro:config:setup': ({ command, config, updateConfig }) => {
        const outDir = fileURLToPath(config.outDir);
        const relative = path.relative(process.cwd(), outDir);
        // the relative path to another drive on Windows is absolute
        const isExternal = relative.startsWith('..') || path.isAbsolute(relative);
        if (command !== 'build' || !isExternal) return;
        target = outDir;
        const site = path.basename(fileURLToPath(config.root));
        updateConfig({ outDir: pathToFileURL(path.resolve('dist/.build', site) + path.sep) });
      },
      'astro:build:done': async ({ dir, logger }) => {
        if (!target) return;
        await mkdir(target, { recursive: true });
        for (const entry of await readdir(target)) {
          await rm(path.join(target, entry), { recursive: true, force: true });
        }
        await cp(dir, target, { recursive: true });
        await rm(dir, { recursive: true, force: true });
        logger.info(`copied the site to ${target}`);
      },
    },
  };
}
