// Makes a test build: node tools/make-test.mjs <page.html> <id> "<Name>" "<one line about it>"
// Writes test/<id>/index.html (the page with window.DTT_BUILD set and links pointed back at the main page's
// manifest and icons) and adds or updates its row in test/builds.json, which the Settings list reads.
// Remove a test build: delete test/<id>/ and its row in builds.json.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
const [src, id, name, about = ""] = process.argv.slice(2);
if (!src || !/^[a-z0-9-]+$/.test(id || "") || !name) { console.error('usage: node tools/make-test.mjs <page.html> <id a-z0-9-> "<Name>" "<about>"'); process.exit(1); }
let html = readFileSync(src, "utf8");
const version = html.match(/const VERSION = "([^"]+)"/)?.[1];
if (!version) { console.error("no VERSION in " + src); process.exit(1); }
if (html.includes("<script>window.DTT_BUILD =")) { console.error(src + " is already a test build"); process.exit(1); }
const head = '<head>';
if (!html.includes(head)) { console.error("no <head>"); process.exit(1); }
html = html.replace(head, `${head}\n<script>window.DTT_BUILD = ${JSON.stringify({ id, name })};</script>`);
for (const f of ["manifest.webmanifest", "icon-180.png", "icon-192.png"]) html = html.replaceAll(`href="${f}"`, `href="../../${f}"`);
mkdirSync(`test/${id}`, { recursive: true });
writeFileSync(`test/${id}/index.html`, html);
const listFile = "test/builds.json";
const list = existsSync(listFile) ? JSON.parse(readFileSync(listFile, "utf8")) : { builds: [] };
const row = { id, name, version, about, made: new Date().toISOString().slice(0, 10) };
const i = list.builds.findIndex(b => b.id === id);
if (i >= 0) list.builds[i] = row; else list.builds.push(row);
writeFileSync(listFile, JSON.stringify(list, null, 2) + "\n");
console.log(`test/${id}/index.html v${version}`);
