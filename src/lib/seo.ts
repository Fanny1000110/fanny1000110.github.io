import path from "node:path";
import type { ImageMetadata } from "astro";
import { getImage } from "astro:assets";
import { SITE, SOCIAL } from "../consts";
import type { Post } from "./posts";

const absolute = (url: string) => new URL(url, SITE.url).href;
const PERSON_ID = absolute("/#person");

export const person = {
  "@type": "Person",
  "@id": PERSON_ID,
  name: SITE.author,
  url: absolute("/"),
  sameAs: SOCIAL.map((s) => s.url).filter((url) => /^https?:/.test(url)),
};

export const website = {
  "@type": "WebSite",
  "@id": absolute("/#website"),
  name: SITE.title,
  url: absolute("/"),
  description: SITE.description,
  publisher: { "@id": PERSON_ID },
};

export function breadcrumbs(items: [name: string, url: string][]) {
  return {
    "@type": "BreadcrumbList",
    itemListElement: items.map(([name, url], i) => ({
      "@type": "ListItem",
      position: i + 1,
      name,
      item: absolute(url),
    })),
  };
}

type ShareImage = { url: string; width: number; height: number; alt: string };

export function blogPosting({ id, data }: Post, image?: string) {
  return {
    "@type": "BlogPosting",
    headline: data.title,
    description: data.description ?? data.summary,
    datePublished: data.date.toISOString(),
    dateModified: (data.updatedDate ?? data.date).toISOString(),
    inLanguage: data.lang ?? "fr",
    author:
      !data.author || data.author === SITE.author
        ? person
        : { "@type": "Person", name: data.author },
    image: image && absolute(image),
    articleSection: data.category,
    keywords: data.tags.length ? data.tags : undefined,
    mainEntityOfPage: absolute(`/blog/${id}/`),
  };
}

const postImages = import.meta.glob<{ default: ImageMetadata }>(
  "/src/content/posts/**/*.{webp,jpg,jpeg,png}",
);

async function localImages(post: Post) {
  const dir = path.posix.dirname(`/${post.filePath}`);
  const links = (post.body ?? "").matchAll(/!\[(?:\\.|[^\]\\])*\]\(\.\/([^)\s]+)\)/g);
  const images = await Promise.all(
    [...links].map(([, file]) => postImages[`${dir}/${decodeURIComponent(file)}`]?.()),
  );
  return images.flatMap((image) => image?.default ?? []);
}

/** The first image of a post that is large enough to share, cropped to 1.91:1. */
export async function shareImage(post: Post): Promise<ShareImage | undefined> {
  for (const src of await localImages(post)) {
    const width = Math.min(1200, src.width, Math.floor(src.height * (1200 / 630)));
    if (width < 600) continue;
    const height = Math.round(width * (630 / 1200));
    const image = await getImage({ src, width, height, fit: "cover", format: "jpeg", layout: "none" });
    return { url: image.src, width, height, alt: post.data.title };
  }
}

/** Address of a post's first image, whatever its size, for structured data. */
export async function firstImage(post: Post): Promise<string | undefined> {
  const [src] = await localImages(post);
  return src && (await getImage({ src, layout: "none" })).src;
}
