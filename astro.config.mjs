// @ts-check
import { globSync, readFileSync } from "node:fs";
import { defineConfig } from "astro/config";
import { satteri } from "@astrojs/markdown-satteri";
import sitemap from "@astrojs/sitemap";
import pagefind from "astro-pagefind";
import { videoEmbeds } from "./src/lib/video-embeds.mjs";

const site = "https://fanny1000110.github.io";

// Last change of each post, for the sitemap.
const lastmod = new Map(
  globSync("src/content/posts/**/*.md").map((file) => {
    const frontmatter = readFileSync(file, "utf8").split(/^---$/m)[1] ?? "";
    const field = (/** @type {string} */ name) =>
      frontmatter.match(new RegExp(`^${name}:\\s*["']?([^"'\\s]+)`, "m"))?.[1];
    const id = file
      .replaceAll("\\", "/")
      .replace("src/content/posts/", "")
      .replace(/(\/index)?\.md$/, "");
    return [`${site}/blog/${id}/`, field("updatedDate") ?? field("date")];
  }),
);

// Tells browsers how wide post images are displayed (see --max-width and --gap
// in global.css), so phones don't download the desktop size.
const imageSizes = {
  name: "image-sizes",
  element: {
    filter: ["img"],
    visit(/** @type {any} */ node, /** @type {any} */ ctx) {
      ctx.setProperty(node, "sizes", "auto, (min-width: 768px) 720px, calc(100vw - 48px)");
    },
  },
};

// https://astro.build/config
export default defineConfig({
  site,
  output: "static",
  // GitHub Pages redirects /page to /page/, so always link to the latter.
  trailingSlash: "always",
  compressHTML: true,
  image: {
    layout: "constrained",
    breakpoints: [480, 800, 1200],
  },
  markdown: {
    processor: satteri({ mdastPlugins: [videoEmbeds], hastPlugins: [imageSizes] }),
  },
  // Inline the small site stylesheet (just over the 4kB default) so it isn't
  // render-blocking, while keeping Pagefind's 32kB stylesheet external.
  vite: {
    build: {
      assetsInlineLimit: 8192,
    },
  },
  integrations: [
    sitemap({
      serialize(item) {
        const date = lastmod.get(item.url);
        return date ? { ...item, lastmod: new Date(date).toISOString() } : item;
      },
    }),
    // Keep a single search index, even if a post is written in another language.
    pagefind({ indexConfig: { forceLanguage: "fr" } }),
  ],
});
