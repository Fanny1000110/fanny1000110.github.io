import { getCollection } from "astro:content";

export const POSTS_PER_PAGE = 20;

/** Every post except drafts, newest first. */
export async function getPublishedPosts() {
  const posts = await getCollection("posts", ({ data }) => !data.draft);
  return posts.sort((a, b) => b.data.date.valueOf() - a.data.date.valueOf());
}

let firstYear: Promise<number | undefined> | undefined;

/** Year of the oldest post. Computed once, as every page shows it. */
export function getFirstYear() {
  firstYear ??= getPublishedPosts().then((posts) => posts.at(-1)?.data.date.getUTCFullYear());
  return firstYear;
}

// Post dates are stored as UTC, so format them as UTC wherever the site is built.
export const formatDate = new Intl.DateTimeFormat("fr-FR", {
  year: "numeric",
  month: "long",
  day: "numeric",
  timeZone: "UTC",
}).format;

export const formatDay = new Intl.DateTimeFormat("fr-FR", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
}).format;

const monthName = new Intl.DateTimeFormat("fr-FR", { month: "long", timeZone: "UTC" });

/** Month with a capital, as it is only used in titles and lists. */
export function formatMonth(date: Date) {
  const name = monthName.format(date);
  return name[0].toUpperCase() + name.slice(1);
}

/** URL name of a tag. Case, accents and punctuation don't matter: "Sony" = "sony". */
export function tagSlug(tag: string) {
  return tag
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/\+/g, " plus ")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-|-$/g, "");
}

/** Published posts by tag, newest first, named after the most used spelling. */
export async function getTags() {
  const tags = new Map<
    string,
    { posts: Awaited<ReturnType<typeof getPublishedPosts>>; spellings: Map<string, number> }
  >();
  for (const post of await getPublishedPosts()) {
    for (const tag of post.data.tags) {
      const slug = tagSlug(tag);
      if (!slug) continue;
      if (!tags.has(slug)) tags.set(slug, { posts: [], spellings: new Map() });
      const { posts, spellings } = tags.get(slug)!;
      if (posts.at(-1) !== post) posts.push(post);
      spellings.set(tag, (spellings.get(tag) ?? 0) + 1);
    }
  }
  return [...tags].map(([slug, { posts, spellings }]) => ({
    slug,
    posts,
    name: [...spellings].sort((a, b) => b[1] - a[1])[0][0],
  }));
}

export type Post = Awaited<ReturnType<typeof getPublishedPosts>>[number];

/** Years that have posts, newest first, each with its months in calendar order. */
export async function getArchive() {
  const years = new Map<string, Map<string, Post[]>>();
  for (const post of await getPublishedPosts()) {
    const [year, month] = post.data.date.toISOString().split("-");
    if (!years.has(year)) years.set(year, new Map());
    const months = years.get(year)!;
    if (!months.has(month)) months.set(month, []);
    months.get(month)!.push(post);
  }
  return [...years].map(([year, months]) => ({
    year,
    count: [...months.values()].reduce((sum, posts) => sum + posts.length, 0),
    months: [...months]
      .map(([month, posts]) => ({
        month,
        name: formatMonth(new Date(`${year}-${month}-01`)),
        url: `/blog/${year}/${month}/`,
        posts,
      }))
      .reverse(),
  }));
}
