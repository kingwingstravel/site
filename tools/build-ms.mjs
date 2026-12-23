// Собирает малайские страницы (index-ms.html, private-ms.html, shared-ms.html) из английских.
// Тексты и цены правятся только в index.html, private.html, shared.html — этот файл запускает робот GitHub.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import puppeteer from "puppeteer-core";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const SITE = "https://kingwingstravel.com/";
const PAGES = ["index", "private", "shared"];
const TYPES = { ".html": "text/html; charset=utf-8", ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".webmanifest": "application/manifest+json" };

const server = http.createServer((req, res) => {
  const file = path.join(ROOT, decodeURIComponent(new URL(req.url, "http://x").pathname));
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { "content-type": TYPES[path.extname(file)] || "application/octet-stream" });
  fs.createReadStream(file).pipe(res);
});
await new Promise(r => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}/`;

const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome", args: ["--no-sandbox"] });
let failed = false;
for (const name of PAGES) {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", e => errors.push(String(e)));
  await page.setRequestInterception(true);
  page.on("request", r => (r.url().startsWith(base) ? r.continue() : r.abort())); // шрифты Google не ждём
  await page.goto(`${base}${name}.html?prerender=ms`, { waitUntil: "load" });
  await new Promise(r => setTimeout(r, 400));
  const html = await page.evaluate((url) => {
    const set = (sel, attr, v) => { const e = document.querySelector(sel); if (e) e.setAttribute(attr, v); };
    document.title = META.ms.t;
    set('meta[name=description]', "content", META.ms.d);
    set('link[rel=canonical]', "href", url);
    set('meta[property="og:url"]', "content", url);
    set('meta[property="og:title"]', "content", META.ms.t);
    set('meta[property="og:description"]', "content", META.ms.d);
    set('meta[property="og:locale"]', "content", "ms_MY");
    set('meta[property="og:locale:alternate"]', "content", "en_GB");
    return "<!DOCTYPE html>\n" + document.documentElement.outerHTML + "\n";
  }, `${SITE}${name}-ms.html`);
  const h1 = await page.evaluate(() => document.querySelector("h1").textContent.trim());
  const lang = await page.evaluate(() => document.documentElement.lang);
  if (errors.length || lang !== "ms" || !html.includes('lang="ms"')) { console.error(`FAILED ${name}:`, errors, lang); failed = true; }
  else { fs.writeFileSync(path.join(ROOT, `${name}-ms.html`), html); console.log(`${name}-ms.html  ${html.length} bytes  h1: ${h1}`); }
  await page.close();
}
await browser.close();
server.close();
if (failed) process.exit(1);
