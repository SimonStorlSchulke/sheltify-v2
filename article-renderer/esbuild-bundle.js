import esbuild from "esbuild";
import sveltePlugin from "esbuild-svelte";
import path from "node:path";
import { readFile } from "node:fs/promises";

// Mirrors Vite's `?raw` suffix, which the websites use when importing the same sources.
const rawPlugin = {
  name: "raw",
  setup(build) {
    build.onResolve({ filter: /\?raw$/ }, (args) => ({
      path: path.resolve(args.resolveDir, args.path.slice(0, -"?raw".length)),
      namespace: "raw",
    }));
    build.onLoad({ filter: /.*/, namespace: "raw" }, async (args) => ({
      contents: await readFile(args.path, "utf8"),
      loader: "text",
      watchFiles: [args.path],
    }));
  },
};

esbuild
  .build({
    entryPoints: ["./components"],
    bundle: true,
    outfile: "dist/web-components.js",
    loader: { ".webp": "dataurl" },
    plugins: [
      rawPlugin,
      sveltePlugin({
        compilerOptions: {
        customElement: true,
       },
        // components are rendered once, so capturing only the initial prop value is intended
        filterWarnings: (warning) => warning.code !== "state_referenced_locally",
      }),
    ],
    logLevel: "info",
  })
  .catch(() => process.exit(1));