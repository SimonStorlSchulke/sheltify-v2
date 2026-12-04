// @ts-check
import { defineConfig } from 'astro/config';
import svelte from '@astrojs/svelte';
import articleTheme from './shared/article-theme-integration.mjs';

// https://astro.build/config
export default defineConfig({
    srcDir: './', // Allow flexible src paths
    integrations: [svelte(), articleTheme()],
    vite: {
        envPrefix: ['PUBLIC_', 'ENVIRONMENT'],
        resolve: {
            alias: {
                '@shared': new URL('./shared', import.meta.url).pathname,
            },
        },
    },
});
