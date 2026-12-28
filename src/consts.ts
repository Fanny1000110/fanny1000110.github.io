export const SITE = {
  title: "Fanny Bouton",
  url: "https://fanny1000110.github.io",
  description: "Fanny Bouton's personal website",
  author: "Fanny Bouton",
  defaultTheme: "dark" as "dark" | "light",
  // Google Analytics measurement ID (G-XXXXXXXXXX). Leave empty to disable.
  gaId: "" as string,
  ogImage: "/ogimage.png",
  themeColor: "#37383e",
} as const;

export const HOME_INFO = {
  title: "Fanny Bouton",
  content: "Coming soon...",
} as const;

export type NavItem = { name: string; url: string };

export const NAV: NavItem[] = [
  { name: "Home", url: "/" },
  { name: "Blog", url: "/blog" },
  { name: "About", url: "/about" },
  { name: "Links", url: "/links" },
  { name: "Archives", url: "/archives" },
  { name: "Search", url: "/search" },
];

export type SocialItem = { name: string; url: string };

// Supported names: linkedin, x, facebook, instagram, github, rss
// (icons live in src/components/SocialIcons.astro).
export const SOCIAL: SocialItem[] = [
  { name: "github", url: "https://github.com/Fanny1000110" },
  { name: "rss", url: "/rss.xml" },
];
