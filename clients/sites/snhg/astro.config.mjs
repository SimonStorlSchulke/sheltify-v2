import baseConfig from '../../astro.config.mjs';
import { defineConfig, fontProviders } from "astro/config";

const isProduction = process.env?.ENVIRONMENT === "production";

export default defineConfig({
    ...baseConfig,
    root: "./sites/snhg",
    outDir: isProduction
        ? "/var/www/sheltify/client-snhg"
        : "../../dist/snhg",
    fonts: [
        {
            provider: fontProviders.local(),
            name: 'Manrope',
            cssVariable: '--font-manrope',
            fallbacks: ['system-ui'],
            options: {
                variants: [
                    { weight: 400, style: 'normal', src: ['./assets/fonts/manrope-v23-latin-regular.woff2'] },
                ],
            },
        },
        {
            provider: fontProviders.local(),
            name: 'Quicksand',
            cssVariable: '--font-quicksand',
            fallbacks: ['Helvetica', 'sans-serif'],
            options: {
                variants: [
                    { weight: 400, style: 'normal', src: ['./assets/fonts/quicksand-v37-latin-regular.woff2'] },
                    { weight: 500, style: 'normal', src: ['./assets/fonts/quicksand-v37-latin-500.woff2'] },
                    { weight: 700, style: 'normal', src: ['./assets/fonts/quicksand-v37-latin-700.woff2'] },
                ],
            },
        },
    ],
});
