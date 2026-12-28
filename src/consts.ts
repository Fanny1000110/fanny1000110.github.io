export const SITE = {
  title: "Fanny Bouton",
  url: "https://fanny1000110.github.io",
  description: "Le site personnel de Fanny Bouton",
  author: "Fanny Bouton",
  // Google Analytics measurement ID (G-XXXXXXXXXX). Leave empty to disable.
  gaId: "" as string,
  ogImage: "/ogimage.png",
  // Browser toolbar: same as --background in src/styles/global.css.
  themeColor: { light: "#ffffff", dark: "#161618" },
} as const;

// Shown on the legal notice and privacy policy pages.
export const LEGAL = {
  publisher: "Fanny Bouton",
  // Public contact address. While empty, the pages link to LinkedIn instead.
  email: "" as string,
} as const;

export const HOME_INFO = {
  title: "Fanny Bouton",
  content: "Bientôt en ligne…",
} as const;

export type NavItem = { name: string; url: string };

export const NAV: NavItem[] = [
  { name: "Accueil", url: "/" },
  { name: "Blog", url: "/blog/" },
  { name: "À propos", url: "/about/" },
  { name: "Liens", url: "/links/" },
  { name: "Archives", url: "/archives/" },
  { name: "Recherche", url: "/search/" },
];

export type SocialItem = { name: string; url: string };

// Supported names: linkedin, x, facebook, instagram, github, rss
// (icons live in src/components/SocialIcons.astro).
export const SOCIAL: SocialItem[] = [
  { name: "linkedin", url: "https://www.linkedin.com/in/fannybouton/" },
  { name: "x", url: "https://x.com/fannysparty" },
  { name: "facebook", url: "https://www.facebook.com/fannysparty/" },
  { name: "github", url: "https://github.com/Fanny1000110" },
  { name: "rss", url: "/rss.xml" },
];
