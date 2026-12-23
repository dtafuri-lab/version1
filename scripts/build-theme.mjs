// Builds a Shopify theme in shopify-theme/ from the static site (index.html, styles.css, script.js, ui.js, images/).
// Usage: node scripts/build-theme.mjs   then   npx @shopify/cli theme push --path shopify-theme --store umbriaarts.com
import { readFileSync, writeFileSync, mkdirSync, rmSync, copyFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const out = join(root, "shopify-theme");
rmSync(out, { recursive: true, force: true });
for (const d of ["layout", "templates", "assets", "config", "locales"]) mkdirSync(join(out, d), { recursive: true });
const write = (p, s) => writeFileSync(join(out, p), s);

// Shopify assets are a flat folder: images/sm/home/a.jpg -> sm-home-a.jpg
const flat = (p) => p.replaceAll("/", "-");
const walk = (dir) => readdirSync(dir).flatMap((f) => {
  const p = join(dir, f);
  return statSync(p).isDirectory() ? walk(p) : [p];
});
for (const file of walk(join(root, "images"))) {
  if (file.endsWith(".DS_Store")) continue;
  copyFileSync(file, join(out, "assets", flat(relative(join(root, "images"), file))));
}
for (const f of ["styles.css", "script.js", "ui.js"]) copyFileSync(join(root, f), join(out, "assets", f));

const html = readFileSync(join(root, "index.html"), "utf8");
const toLiquid = (s) => s.replace(/images\/([\w./-]+\.(?:jpe?g|png|webp|gif|svg))/g, (_, p) => `{{ '${flat(p)}' | asset_url }}`);

let head = html.slice(html.indexOf("<head>") + 6, html.indexOf("</head>"));
head = head
  .replace(/href="styles\.css[^"]*"/, `href="{{ 'styles.css' | asset_url }}"`)
  .replace(/src="script\.js[^"]*"/, `src="{{ 'script.js' | asset_url }}"`)
  .replace(/src="ui\.js[^"]*"/, `src="{{ 'ui.js' | asset_url }}"`);
const assetBase = `<script>{% assign base = 'logo.png' | asset_url | split: 'logo.png' | first %}window.assetUrl = (p) => "{{ base }}" + p.replaceAll("/", "-");</script>`;
const body = html.slice(html.indexOf("<body>") + 6, html.indexOf("</body>"));

write("layout/theme.liquid", `<!doctype html>
<html lang="en">
<head>${toLiquid(head)}  ${assetBase}
  {{ content_for_header }}
</head>
<body>
{{ content_for_layout }}
</body>
</html>
`);
write("templates/index.liquid", toLiquid(body));

// The site is a single page; other Shopify URLs send visitors to the matching section
const redirect = (hash) => `<script>location.replace("/${hash}")</script>\n<p><a href="/${hash}">Continue to Umbria Arts</a></p>\n`;
for (const t of ["product", "collection", "list-collections", "cart", "search"]) write(`templates/${t}.liquid`, redirect("#shop"));
for (const t of ["page", "blog", "article", "404"]) write(`templates/${t}.liquid`, redirect(""));

write("config/settings_schema.json", JSON.stringify([{
  name: "theme_info", theme_name: "Umbria Arts", theme_version: "1.0.0", theme_author: "Umbria Arts",
  theme_documentation_url: "https://umbriaarts.com", theme_support_url: "https://umbriaarts.com",
}], null, 2));
write("config/settings_data.json", JSON.stringify({ current: {} }, null, 2));
write("locales/en.default.json", "{}\n");
console.log("Built", out);
