// @ts-check
import { defineConfig } from "astro/config";
import sitemap from "@astrojs/sitemap";
import pagefind from "astro-pagefind";

// https://astro.build/config
export default defineConfig({
  site: "https://fanny1000110.github.io",
  output: "static",
  trailingSlash: "never",
  compressHTML: true,
  // Inline the small site stylesheet (just over the 4kB default) so it isn't
  // render-blocking, while keeping Pagefind's 32kB stylesheet external.
  vite: {
    build: {
      assetsInlineLimit: 8192,
    },
  },
  integrations: [sitemap(), pagefind()],
});
