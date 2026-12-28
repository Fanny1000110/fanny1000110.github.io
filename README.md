# fanny1000110.github.io

Fanny Bouton's personal website, running on [fanny1000110.github.io](https://fanny1000110.github.io/).
Built with [Astro](https://astro.build/) and [Pagefind](https://pagefind.app/) for search, hosted on GitHub Pages.

## Development

```sh
npm install
npm run dev      # local dev server
npm run build    # type-check and build to dist/
npm run preview  # serve the production build
```

## Editing

- Site title, menu, social links: `src/consts.ts`
- Blog posts: add `src/content/posts/YYYY/MM/slug/index.md`, with its images next to it (`![alt](./photo.webp)`).
  Link to other files such as videos with `/blog/YYYY/MM/slug/file.ext`. `draft: true` hides a post from the site.
- 2004–2018 posts were imported from Typepad by `scripts/import-typepad.mjs`. Running it again with `--force` overwrites any edits to them.
- SEO metadata (structured data, share images): `src/lib/seo.ts`. Internal links end with `/`, as GitHub Pages redirects the others.
- Colors and styles: everything is in `src/styles/global.css`, with the light and dark colors at the top
- Legal pages: `src/pages/mentions-legales.astro` and `confidentialite.astro`; the contact address is `LEGAL.email` in `src/consts.ts`
- Videos: paste the `<iframe>` in a post as usual, it only loads with the visitor's consent
- About and Links pages: `src/pages/about.astro`, `src/pages/links.astro`

## Deployment

Every push to `main` builds, tags and publishes the site (`.github/workflows/deploy.yml`).
This requires **Settings → Pages → Source** to be set to **GitHub Actions**.
