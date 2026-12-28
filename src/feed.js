import rss from "@astrojs/rss";
import { SITE } from "./consts";
import { getPublishedPosts } from "./lib/posts";

const MAX_ITEMS = 20;

export async function feed(context) {
  const posts = (await getPublishedPosts()).slice(0, MAX_ITEMS);

  return rss({
    title: SITE.title,
    description: SITE.description,
    site: context.site,
    customData: "<language>fr</language>",
    items: posts.map((post) => ({
      title: post.data.title,
      description: post.data.description ?? post.data.summary,
      pubDate: post.data.date,
      link: `/blog/${post.id}/`,
    })),
  });
}
