import { existsSync } from "node:fs";
// Replaces the video players of posts with a placeholder that contacts nobody.
// src/components/ConsentBanner.astro loads the real player once the visitor agrees.

const SERVICES = [
  { host: /(^|\.)youtube(-nocookie)?\.com$/, name: "YouTube", page: "https://www.youtube.com/watch?v=" },
  { host: /(^|\.)dailymotion\.com$/, name: "Dailymotion", page: "https://www.dailymotion.com/video/" },
  { host: /(^|\.)vimeo\.com$/, name: "Vimeo", page: "https://vimeo.com/" },
];

/** @param {string} src Address of the player, as written in the HTML. */
function placeholder(src) {
  const url = new URL(src.replaceAll("&amp;", "&"));
  const service = SERVICES.find((s) => s.host.test(url.hostname));
  const name = service?.name ?? url.hostname;
  if (service?.name === "YouTube") url.hostname = "www.youtube-nocookie.com";
  const page = service ? service.page + url.pathname.split("/").pop() : url.href;
  const attr = (/** @type {string} */ s) => s.replaceAll("&", "&amp;").replaceAll('"', "&quot;");
  // La vignette locale disparaît quand le lecteur prend sa place.
  const id = name === "YouTube"
    ? url.pathname.match(/^\/embed\/([A-Za-z0-9_-]{11})$/)?.[1]
    : name === "Dailymotion" && url.pathname.match(/^\/embed\/video\/([A-Za-z0-9]+)$/)?.[1];
  const folder = id && ["bfm-business", "silicon-carne"].find((dir) =>
    existsSync(`public/${dir}/${id}.jpg`)
  );
  const poster = folder
    ? `<button type="button" class="sc-poster" aria-label="Charger cette vidéo ${name}" data-embed-load><img loading="lazy" src="/${folder}/${id}.jpg" alt="" width="640" height="360"></button>`
    : "";
  return (
    `<div class="embed" data-src="${attr(url.href)}" data-title="Vidéo ${name}" data-pagefind-ignore>` +
    poster +
    `<p>Cette vidéo est hébergée par ${name}, qui peut déposer des cookies et recevoir votre adresse IP.</p>` +
    `<button type="button" class="button" data-embed-load>Lire la vidéo</button>` +
    `<a href="${attr(page)}" target="_blank" rel="noopener noreferrer">Voir sur ${name}</a>` +
    `</div>`
  );
}

/** Markdown plugin: players are written as raw HTML in posts. */
export const videoEmbeds = {
  name: "video-embeds",
  html(/** @type {any} */ node, /** @type {any} */ ctx) {
    const value = node.value
      .split(/(<!--[\s\S]*?-->)/)
      .map((/** @type {string} */ part) =>
        part.startsWith("<!--")
          ? part
          : part.replace(
              /(?:<div class="embed">\s*)?<iframe\b[^>]*?\bsrc="(https?:[^"]+)"[^>]*>\s*<\/iframe>(?:\s*<\/div>)?/g,
              (_, src) => placeholder(src),
            ),
      )
      .join("");
    if (value !== node.value) ctx.replaceNode(node, { type: "html", value });
  },
};
