import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { z } from "astro/zod";

const posts = defineCollection({
  loader: glob({ pattern: "**/*.md", base: "./src/content/posts" }),
  schema: z.object({
    title: z.string(),
    date: z.coerce.date(),
    updatedDate: z.coerce.date().optional(),
    // Vignette locale facultative pour les listes d’articles.
    thumbnail: z.string().optional(),
    summary: z.string().optional(),
    description: z.string().optional(),
    author: z.string().optional(),
    category: z.string().optional(),
    tags: z.array(z.string()).default([]),
    lang: z.string().optional(),
    // Address of the post on the old Typepad blog.
    originalUrl: z.url().optional(),
    // Drafts are left out of every page and of the RSS feed.
    draft: z.boolean().default(false),
  }),
});

export const collections = { posts };
