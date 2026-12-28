import { readFile } from "node:fs/promises";
import path from "node:path";
import type { APIRoute, GetStaticPaths } from "astro";
import { getPublishedPosts } from "../../../../../lib/posts";

// Astro only bundles the images a post embeds. This publishes the other files a
// post links to (videos, full-size pictures...) from the post's own folder, at
// /blog/YYYY/MM/slug/file.
export const getStaticPaths = (async () => {
  const posts = await getPublishedPosts();
  return posts.flatMap((post) => {
    const [year, month, slug] = post.id.split("/");
    const links = (post.body ?? "").matchAll(/\]\(\/blog\/([^()\s]+)\/([^()\s/]+\.\w+)\)/g);
    const files = new Set([...links].filter((m) => m[1] === post.id).map((m) => m[2]));
    return [...files].map((file) => ({
      params: { year, month, slug, file },
      props: { source: path.join(path.dirname(post.filePath!), file) },
    }));
  });
}) satisfies GetStaticPaths;

export const GET: APIRoute = async ({ props }) =>
  new Response(new Uint8Array(await readFile(props.source)), {
    headers: { "Content-Type": "application/octet-stream" },
  });
