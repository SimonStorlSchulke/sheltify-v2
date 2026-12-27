// @ts-check
import { defineConfig } from 'astro/config';
import svelte from '@astrojs/svelte';
import articleTheme from './shared/article-theme-integration.mjs';
import externalOutDir from './shared/external-out-dir-integration.mjs';

// https://astro.build/config
export default defineConfig({
    srcDir: './', // Allow flexible src paths
    integrations: [svelte(), articleTheme(), externalOutDir()],
    // The default 'jsx' drops line breaks between inline elements, which joins words and closes gaps.
    compressHTML: true,
    vite: {
        envPrefix: ['PUBLIC_', 'ENVIRONMENT'],
        resolve: {
            alias: {
                '@shared': new URL('./shared', import.meta.url).pathname,
            },
        },
    },
});
