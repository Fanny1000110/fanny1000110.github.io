// Converts the Typepad (Movable Type) export into Astro posts.
//
//   node scripts/import-typepad.mjs [--force]
//
// Each post becomes src/content/posts/YYYY/MM/slug/index.md, with the images and
// files it references next to it. --force deletes and rewrites the imported years,
// including any manual edits made to them since.
import fs from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import domino from "@mixmark-io/domino";
import sharp from "sharp";
import TurndownService from "turndown";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const EXPORT = path.join(ROOT, "archive/Unnamed_Comet_Asset.txt");
const MEDIA = path.join(ROOT, "archive/export-60856121110981090-DUWk");
const REPORT = path.join(ROOT, "archive/import-report.md");
const POSTS = path.join(ROOT, "src/content/posts");
const BLOG_HOST = "fannyb.typepad.com";
const AUTHORS = { "1000110 alias Fanny": "Fanny Bouton" };
const MAX_WIDTH = 1600;
// The export also has a few JPEGs saved without an extension.
const IMAGE_EXT = /(\.(jpe?g?|png|gif|bmp)|(^|\/)[^./]+)$/i;
// Services whose markup only works inside a dead widget or a private session.
const JUNK_HOSTS = /(^|\.)(slide\.com|mail\.google\.com|gstatic\.com|googleusercontent\.com)$/;
// Players that no longer have the video or show, and what to say instead.
const DEAD_PLAYERS = { "www.bfmtv.com": "vidéo", "radiovillageinnovation.com": "émission" };
// YouTube, Dailymotion and Vimeo videos that were gone in December 2026.
const DEAD_VIDEOS = new Set(
  JSON.parse(await fs.readFile(new URL("dead-videos.json", import.meta.url), "utf8")),
);

const report = {
  "Missing images": [],
  "Missing files": [],
  "Images that could not be converted": [],
  "Embeds replaced by a link": [],
  "Embeds removed": [],
  "Dead widget images removed": [],
  "Links to old blog pages removed (text kept)": [],
  "Invented titles": [],
};

// ---------- helpers ----------

const safeDecode = (s) => {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
};
const slugify = (s) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/œ/gi, "oe")
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, "-")
    .replace(/^[-_]+|[-_]+$/g, "");
const normUrl = (u) =>
  safeDecode(u.trim())
    .normalize("NFC")
    .replace(/^(https?:)?\/\/(www\.)?/, "")
    .toLowerCase();
const hostOf = (u) => {
  try {
    return new URL(u, `http://${BLOG_HOST}/`).hostname.toLowerCase();
  } catch {
    return "";
  }
};
const clean = (s) => s.replace(/[\s\u00a0]+/g, " ").trim();
const truncate = (s, max) => {
  if (s.length <= max) return s;
  const cut = s.slice(0, max);
  return cut.slice(0, Math.max(cut.lastIndexOf(" "), max / 2)).replace(/[\s,;:.]+$/, "") + "…";
};

function uniqueName(name, taken) {
  const { name: base, ext } = path.parse(name);
  let candidate = name;
  for (let i = 2; taken.has(candidate); i++) candidate = `${base}-${i}${ext}`;
  taken.add(candidate);
  return candidate;
}

// ---------- media lookup ----------

const files = (await fs.readdir(MEDIA, { recursive: true, withFileTypes: true }))
  .filter((e) => e.isFile())
  .map((e) => path.relative(MEDIA, path.join(e.parentPath, e.name)))
  .sort();
const byPath = new Map(files.map((f) => [f.normalize("NFC").toLowerCase(), f]));
const byAssetId = new Map();
for (const f of files) {
  const id = f.match(/6a[0-9a-f]{16,}/)?.[0];
  if (id && !byAssetId.has(id)) byAssetId.set(id, f);
}
const byUrl = new Map();
const assetNames = new Map();
for (const line of (await fs.readFile(path.join(MEDIA, "MANIFEST"), "utf8")).split("\n").slice(1)) {
  const [file, uri, altUri, name] = line.split("\t");
  if (!file) continue;
  for (const u of [uri, altUri]) if (u) byUrl.set(normUrl(u), file);
  if (name) assetNames.set(file, name.trim());
}

function resolveMedia(url) {
  if (!url || hostOf(url) !== BLOG_HOST) return undefined;
  const key = normUrl(url);
  let file = byUrl.get(key);
  const id = url.match(/6a[0-9a-f]{16,}/)?.[0];
  if (!file && id) {
    file =
      byAssetId.get(id) ??
      ["", "-pi", "-popup"].map((s) => byUrl.get(`${BLOG_HOST}/.a/${id}${s}`)).find(Boolean);
  }
  if (!file && !id) {
    const p = key.split("image.html?/").pop().replace(`${BLOG_HOST}/`, "");
    const full = p.replace(/-thumb(?=\.\w+$)/, "");
    file = [p, full, full.replace("fannysworld/images/", "photos/uncategorized/")]
      .map((c) => byPath.get(c))
      .find(Boolean);
  }
  return file && !/\.(html|inc)$/i.test(file) ? file : undefined;
}
const resolveImage = (url) => {
  const f = resolveMedia(url);
  return f && IMAGE_EXT.test(f) ? f : undefined;
};

// ---------- parsing ----------

function parsePost(raw) {
  const [head, ...sections] = raw.split(/^-----\n/m);
  const header = {};
  for (const line of head.split("\n")) {
    const m = line.match(/^([A-Z ]+): ?(.*)$/);
    if (m) header[m[1]] = m[2].trim();
  }
  const section = (name) =>
    sections.find((s) => s.startsWith(`${name}:\n`))?.slice(name.length + 2).trim() ?? "";
  const [, mo, d, y, h, mi, s, ap] = header.DATE.match(
    /(\d+)\/(\d+)\/(\d+) (\d+):(\d+):(\d+) (AM|PM)/,
  );
  const hour = (Number(h) % 12) + (ap === "PM" ? 12 : 0);
  return {
    header,
    html: [section("BODY"), section("EXTENDED BODY")].filter(Boolean).join("\n\n"),
    keywords: section("KEYWORDS"),
    // Original wall-clock time, stored as UTC so the displayed day never shifts.
    date: `${y}-${mo}-${d}T${String(hour).padStart(2, "0")}:${mi}:${s}Z`,
  };
}

// One post had Word markup pasted in twice-escaped; decode it back to HTML.
const unescapeWord = (html) =>
  html.replace(/<p>(&lt;p class=&quot;Mso.*?)<\/p>/gs, (_, inner) =>
    inner.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&"),
  );

// Movable Type turned blank lines into paragraphs in bodies written as plain text.
function applyBreaks(html, mode) {
  if (/<p[\s>]/i.test(html) || !html.includes("\n")) return html;
  const block = /^\s*<\/?(div|table|tr|td|tbody|ul|ol|li|object|param|embed|h\d|blockquote|pre|style|script|center)/i;
  return html
    .split(/\n{2,}/)
    .map((chunk) => {
      if (block.test(chunk)) return chunk;
      const inner = mode === "0" ? chunk : chunk.replace(/([^>\n])\n(?=[^<\n])/g, "$1<br />\n");
      return `<p>${inner}</p>`;
    })
    .join("\n");
}

// ---------- embeds ----------

function videoPlayer(url) {
  let m;
  if ((m = url.match(/youtube(?:-nocookie)?\.com\/(?:v|embed)\/([\w-]{11})/)))
    return `https://www.youtube.com/embed/${m[1]}`;
  if ((m = url.match(/dailymotion\.com\/(?:swf|embed|video)\/(?:video\/)?(x[0-9a-z]{2,7})(?![0-9a-zA-Z])/)))
    return `https://www.dailymotion.com/embed/video/${m[1]}`;
  if ((m = url.match(/vimeo\.com\/(?:video\/|moogaloop\.swf\?.*?clip_id=)(\d+)/)))
    return `https://player.vimeo.com/video/${m[1]}`;
  return undefined;
}

function embedUrls(el) {
  const urls = [];
  for (const n of [el, ...Array.from(el.querySelectorAll("*"))]) {
    for (const a of ["src", "data"]) if (n.getAttribute(a)) urls.push(n.getAttribute(a));
    if (/^(movie|src|data)$/i.test(n.getAttribute("name") ?? "") && n.getAttribute("value"))
      urls.push(n.getAttribute("value"));
  }
  return urls.map((u) => u.trim().replace(/^\/\//, "https://")).filter((u) => /^https?:/.test(u));
}

// ---------- HTML to Markdown ----------

const turndown = new TurndownService({
  headingStyle: "atx",
  codeBlockStyle: "fenced",
  bulletListMarker: "-",
  emDelimiter: "*",
  hr: "---",
});
const baseEscape = turndown.escape.bind(turndown);
turndown.escape = (text) =>
  text
    .split(/(https?:\/\/[^\s<>]+)/)
    .map((part, i) =>
      i % 2
        ? part
        : baseEscape(part)
            .replace(/</g, "\\<")
            .replace(/~/g, "\\~")
            .replace(/&(?=#?\w+;)/g, "&amp;"),
    )
    .join("");

const isWord = (c) => /[\p{L}\p{N}]/u.test(c);
function neighbour(node, dir) {
  let n = node;
  while (n && !n[dir]) {
    n = n.parentNode;
    if (!n || /^(P|DIV|LI|TD|BODY|H\d|BLOCKQUOTE)$/.test(n.nodeName)) return "";
  }
  const s = n?.[dir];
  if (!s || s.nodeName === "BR") return "";
  const t = s.textContent;
  return dir === "nextSibling" ? t.charAt(0) : t.charAt(t.length - 1);
}
function emphasis(tag, mark) {
  return (content, node) =>
    content
      .split(/(\s*\n\s*\n\s*)/)
      .map((part, i) => {
        const text = part.trim();
        if (i % 2 || !text || /^!\[[^\]]*\]\([^)]*\)$/.test(text)) return part;
        const before = neighbour(node, "previousSibling");
        const after = neighbour(node, "nextSibling");
        // CommonMark ignores ** and * when punctuation meets a letter ("**oui !**et").
        const nested = node.parentNode.closest?.("strong, b, em, i");
        const unsafe =
          nested ||
          (before.trim() && !(isWord(text[0]) && !isWord(before))) ||
          (after.trim() && !(isWord(text.at(-1)) && (tag === "strong" || !isWord(after)))) ||
          /^[*_]|[*_]$/.test(text);
        return part.replace(text, () =>
          unsafe ? `<${tag}>${text}</${tag}>` : `${mark}${text}${mark}`,
        );
      })
      .join("");
}
turndown.addRule("strong", { filter: ["strong", "b"], replacement: emphasis("strong", "**") });
turndown.addRule("em", { filter: ["em", "i"], replacement: emphasis("em", "*") });
turndown.addRule("link", {
  filter: (node) => node.nodeName === "A",
  replacement: (content, node) => {
    const href = node.getAttribute("href")?.trim();
    const text = content.replace(/\s*\n\s*/g, " ").trim();
    if (!href || !text) return content;
    const lead = /^\s/.test(content) ? " " : "";
    const trail = /\s$/.test(content) ? " " : "";
    const url = href
      .replace(/\s/g, "%20")
      .replace(/[()<>\\]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
    return `${lead}[${text}](${url})${trail}`;
  },
});
turndown.addRule("image", {
  filter: "img",
  replacement: (_, node) => {
    const src = node.getAttribute("src").replace(/\s/g, "%20").replace(/[()]/g, (c) => (c === "(" ? "%28" : "%29"));
    const alt = clean(node.getAttribute("alt") ?? "").replace(/[\\[\]<>*_`]/g, (c) => `\\${c}`);
    return `![${alt}](${src})`;
  },
});

const unwrap = (el) => {
  while (el.firstChild) el.parentNode.insertBefore(el.firstChild, el);
  el.remove();
};

function convert(post, postIds) {
  const { id } = post;
  const doc = domino.createDocument(
    `<body>${applyBreaks(unescapeWord(post.html), post.header["CONVERT BREAKS"])}</body>`,
  );
  const body = doc.body;
  const taken = new Set(["index.md"]);
  const media = new Map(); // source file -> { name, image }
  const embeds = [];

  const addMedia = (file, image) => {
    const key = `${image}:${file}`;
    if (!media.has(key)) {
      const ext = path.extname(file).toLowerCase();
      const isAsset = /6a[0-9a-f]{16,}/.test(file);
      const base = slugify((isAsset && assetNames.get(file)) || path.parse(file).name) || "image";
      media.set(key, { file, image, name: uniqueName(base + (image ? ".webp" : ext), taken) });
    }
    return media.get(key).name;
  };
  const all = (sel) => Array.from(body.querySelectorAll(sel));

  all("script, style, link, meta, textarea").forEach((el) => el.remove());
  all("lj").forEach((el) => {
    const user = el.getAttribute("user");
    if (user) el.parentNode.insertBefore(doc.createTextNode(user), el);
    unwrap(el);
  });

  // Videos and widgets
  for (const el of all("object, embed, iframe")) {
    if (!body.contains(el)) continue;
    const urls = embedUrls(el);
    let player = urls.map(videoPlayer).find(Boolean);
    if (!player && urls.some((u) => /dailymotion\.com/.test(u))) {
      // Old Dailymotion keys: the caption usually links to the video page.
      for (let n = el.nextSibling, i = 0; n && i < 6 && !player; n = n.nextSibling, i++) {
        const links = n.nodeType === 1 ? [n, ...Array.from(n.querySelectorAll("a"))] : [];
        player = links.map((a) => videoPlayer(a.getAttribute("href") ?? "")).find(Boolean);
      }
    }
    if (!player && el.nodeName === "IFRAME")
      player = urls.find((u) => DEAD_PLAYERS[hostOf(u)]);

    let replacement;
    if (player) {
      embeds.push(player);
      replacement = doc.createElement("p");
      replacement.textContent = `EMBEDTOKEN${embeds.length - 1}X`;
    } else {
      const page = el.outerHTML.match(/page_show_url=([^&"]+)/)?.[1];
      const link = page
        ? new URL(safeDecode(page), "https://www.flickr.com").href
        : el.nodeName === "IFRAME" && urls.find((u) => !JUNK_HOSTS.test(hostOf(u)));
      if (link) {
        replacement = doc.createElement("a");
        replacement.setAttribute("href", link);
        replacement.textContent = page ? "Diaporama Flickr" : `Contenu intégré (${hostOf(link)})`;
        report["Embeds replaced by a link"].push(`${id}: ${link}`);
      } else {
        report["Embeds removed"].push(`${id}: ${urls[0] ?? "(no URL)"}`);
      }
    }
    if (replacement) el.parentNode.insertBefore(replacement, el);
    el.remove();
  }

  // Images, taking the full-size version from the surrounding popup link
  for (const img of all("img")) {
    const src = (img.getAttribute("src") ?? "").trim();
    let a = img.parentNode;
    while (a && a !== body && a.nodeName !== "A") a = a.parentNode;
    const href = a?.nodeName === "A" ? (a.getAttribute("href") ?? "") : "";
    const host = hostOf(src);
    if (host === BLOG_HOST) {
      const file = resolveImage(href) ?? resolveImage(src);
      if (file) img.setAttribute("src", `./${addMedia(file, true)}`);
      else {
        report["Missing images"].push(`${id}: ${src}`);
        // Keep something to click on when the thumbnail led to a file we do have.
        const alt = img.getAttribute("alt") || "Voir le fichier";
        if (resolveMedia(href)) img.parentNode.insertBefore(doc.createTextNode(alt), img);
        img.remove();
      }
    } else if (!/^(https?:)?\/\//.test(src) || JUNK_HOSTS.test(host)) {
      report["Dead widget images removed"].push(`${id}: ${src.slice(0, 150)}`);
      img.remove();
    }
  }

  // Links
  for (const a of all("a")) {
    const href = (a.getAttribute("href") ?? "").trim().replace(/^(https?):\/(?=[^/])/i, "$1://");
    a.setAttribute("href", href);
    const hasImage = a.querySelector("img");
    if (!clean(a.textContent) && !hasImage) {
      unwrap(a);
      continue;
    }
    if (!/^(https?:|mailto:)/i.test(href)) {
      if (/^www\./i.test(href)) a.setAttribute("href", `http://${href}`);
      else unwrap(a);
      continue;
    }
    if (hostOf(href) !== BLOG_HOST) continue;
    const target = postIds.get(normUrl(href).replace(/[?#].*$/, ""));
    const file = resolveMedia(href);
    if (target) a.setAttribute("href", `/blog/${target}/`);
    else if (/^fannyb\.typepad\.com(\/fannysworld)?\/?$/.test(normUrl(href)))
      a.setAttribute("href", "/blog/");
    else if (hasImage && (!file || IMAGE_EXT.test(file))) unwrap(a);
    else if (file) a.setAttribute("href", `/blog/${id}/${addMedia(file, false)}`);
    else {
      const kind = /\.\w{3,4}$/.test(href) && !/\.html$/.test(href) ? "Missing files" : "Links to old blog pages removed (text kept)";
      report[kind].push(`${id}: ${href}`);
      unwrap(a);
    }
  }

  const text = clean(body.textContent.replace(/EMBEDTOKEN\d+X/g, " "));
  const markdown = turndown
    .turndown(body)
    .replace(/[ \t]*EMBEDTOKEN(\d+)X[ \t]*/g, (_, i) => {
      const gone =
        DEAD_PLAYERS[hostOf(embeds[i])] ?? (DEAD_VIDEOS.has(embeds[i].split("/").pop()) && "vidéo");
      const src = embeds[i].replace(/&/g, "&amp;").replace(/"/g, "&quot;");
      const player = `<div class="embed"><iframe src="${src}" title="Contenu intégré" loading="lazy" allowfullscreen></iframe></div>`;
      // Keep the code of dead players in a comment, in case the video comes back.
      return gone
        ? `\n\n*Cette ${gone} n'est plus disponible.*\n\n<!-- ${player} -->\n\n`
        : `\n\n${player}\n\n`;
    })
    .split("\n")
    .map((l) => (/^[\s\u00a0]*$/.test(l) ? "" : l))
    .join("\n")
    // Images that floated beside a paragraph go above it instead.
    .replace(/^((?:!\[(?:\\.|[^\]\\])*\]\([^)\s]+\)[ \u00a0]*)+)(?=[^\s!])/gm, "$1\n\n")
    .replace(/ {2,}\n(?=\n|$)/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return { markdown, text, media: [...media.values()] };
}

function frontmatter(data) {
  const lines = Object.entries(data)
    .filter(([, v]) => v !== undefined && v !== "" && !(Array.isArray(v) && !v.length))
    .map(([k, v]) => `${k}: ${k === "date" || typeof v === "boolean" ? v : JSON.stringify(v)}`);
  return `---\n${lines.join("\n")}\n---\n`;
}

async function writeMedia({ file, image, name }, dir, id) {
  const src = path.join(MEDIA, file);
  if (!image) return fs.copyFile(src, path.join(dir, name));
  try {
    await sharp(src, { animated: /\.gif$/i.test(file), failOn: "none" })
      .rotate()
      .resize({ width: MAX_WIDTH, withoutEnlargement: true })
      .webp({ quality: 80 })
      .toFile(path.join(dir, name));
  } catch (e) {
    report["Images that could not be converted"].push(`${id}: ${file} (${e.message})`);
    return name;
  }
}

// ---------- main ----------

const raw = (await fs.readFile(EXPORT, "utf8")).replace(/\r\n/g, "\n");
const posts = raw
  .split(/^--------\n/m)
  .filter((p) => p.trim())
  .map(parsePost);

const ids = new Set();
const postIds = new Map();
for (const post of posts) {
  const url = post.header["UNIQUE URL"];
  const [, y, m, name] = safeDecode(url).match(/\/(\d{4})\/(\d{2})\/(.+?)(?:\.html)?$/);
  post.id = uniqueName(`${y}/${m}/${slugify(name) || "post"}`, new Set());
  for (let i = 2; ids.has(post.id); i++) post.id = `${y}/${m}/${slugify(name) || "post"}-${i}`;
  ids.add(post.id);
  if (post.header.STATUS === "Publish") postIds.set(normUrl(url), post.id);
}

const years = [...new Set(posts.map((p) => p.id.slice(0, 4)))];
const existing = years.filter((y) => existsSync(path.join(POSTS, y)));
if (existing.length && !process.argv.includes("--force")) {
  console.error(`Already imported: ${existing.join(", ")}. Use --force to delete and rewrite them.`);
  process.exit(1);
}
for (const y of existing) await fs.rm(path.join(POSTS, y), { recursive: true });

const stats = { posts: 0, drafts: 0, images: 0, files: 0 };
const queue = [...posts];
async function worker() {
  for (let post; (post = queue.shift()); ) {
    const { header, id } = post;
    const { markdown, text, media } = convert(post, postIds);
    const dir = path.join(POSTS, id);
    await fs.mkdir(dir, { recursive: true });

    let body = markdown;
    for (const item of media) {
      const failed = await writeMedia(item, dir, id);
      if (failed) body = body.replace(new RegExp(`!\\[[^\\n]*?\\]\\(\\./${failed.replace(".", "\\.")}\\)`, "g"), "");
      else stats[item.image ? "images" : "files"]++;
    }

    let title = clean(domino.createDocument(header.TITLE ?? "").body.textContent);
    if (!title) {
      title = truncate(text, 60) || "Sans titre";
      report["Invented titles"].push(`${id}: ${title}`);
    }
    const draft = header.STATUS !== "Publish";
    const tags = [...new Set(post.keywords.split(/[,\n]/).map((t) => clean(t.replace(/"/g, ""))).filter(Boolean))];
    await fs.writeFile(
      path.join(dir, "index.md"),
      `${frontmatter({
        title,
        date: post.date,
        author: AUTHORS[header.AUTHOR] ?? header.AUTHOR,
        category: header.CATEGORY,
        tags,
        summary: truncate(text, 160),
        lang: "fr",
        originalUrl: header["UNIQUE URL"],
        draft: draft || undefined,
      })}\n${body.trim()}\n`,
    );
    stats.posts++;
    if (draft) stats.drafts++;
  }
}
await Promise.all(Array.from({ length: 8 }, worker));

await fs.writeFile(
  REPORT,
  `# Typepad import report\n\n${JSON.stringify(stats)}\n\n${Object.entries(report)
    .map(([k, v]) => `## ${k} (${v.length})\n\n${v.sort().map((l) => `- ${l}`).join("\n")}\n`)
    .join("\n")}`,
);
console.log(stats);
for (const [k, v] of Object.entries(report)) console.log(`${k}: ${v.length}`);
