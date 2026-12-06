// Builds the word dictionary files the page downloads for free word lookups (dict/core.gz and dict/more.gz).
// Run by hand when you want fresher data; the output is committed, the server never runs this.
//
//   node tools/build-dict.mjs                 downloads the JMdict snapshot named below, writes dict/
//   node tools/build-dict.mjs words.ljson     uses a file you already downloaded
//   add --any to build from a file that is not the snapshot named below (when moving to newer data)
//
// Source: JMdict English (EDRDG, CC BY-SA 4.0), in the line-per-entry JSON snapshot that the 10ten Japanese Reader
// project keeps in its repository (data/words.ljson). It has every JMdict entry with the priority tags
// (ichi1, news1, nfXX...) that ranking needs. Only the data is used, none of 10ten's code.
//
// Output format (one UTF-8 text file per tier, gzipped). The page keeps it as raw bytes and binary-searches it,
// so nothing is parsed up front and it costs little memory:
//   line 1:  "DTT1 <index bytes> <entry count> <date> <licence notice>"
//   index:   "key<TAB>offset offset ...\n", sorted by the bytes of key. offset is base 36, counted from the first entry.
//   entries: "kanji<TAB>readings<TAB>parts of speech<TAB>senses<TAB>level\n"
//     kanji:    forms joined by ",". Each is form[~][/score][:reading number]. "~" marks a search-only spelling.
//     readings: joined by ",". Each is reading[~][/score].
//     senses:   up to 4, joined by \x02. Each is "tags\x01gloss; gloss\x01usage note" (tags: uk, col, dialect codes, p:<part of speech>, x...).
//     level:    5 or 4 for a beginner's word (JLPT N5 or N4 in the snapshot's "bv" tags), else empty. JMdict's own
//               priority tags come from newspapers, where 機能 (function) outranks 昨日 (yesterday). At a dinner table
//               the beginner's word is the likelier one, so the page uses this to choose between words that sound alike.
import fs from "fs"; import path from "path"; import zlib from "zlib"; import crypto from "crypto"; import { fileURLToPath } from "url";
// The exact snapshot the committed dict/*.gz were built from: one commit of the 10ten repository, and the SHA-256 of
// the file, so a rebuild gives the same words on any day. (Checked Dec 6 2026: a build from this file matches the
// committed files byte for byte apart from the date in the first line.)
// To move to newer data (EDRDG's licence asks that the data is kept up to date): put the new commit here, run once
// with --any, copy the hash it prints into SHA256, commit the new dict/ files and bump VER in dict.js.
const COMMIT = "42e04e430c8d57d84368122d16f3834d61c66f69";
const SHA256 = "81f42383373ac2d46687b2882a412504c33216d1fcdb390946f493d1c280858a";
const SRC = `https://raw.githubusercontent.com/birchill/10ten-ja-reader/${COMMIT}/data/words.ljson`;
const out = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "dict");
const args = process.argv.slice(2).filter(a => !a.startsWith("--")), anyFile = process.argv.includes("--any");
let buf;
if (args[0]) buf = fs.readFileSync(args[0]);
else { console.log("Downloading", SRC); const r = await fetch(SRC); if (!r.ok) throw new Error("HTTP " + r.status); buf = Buffer.from(await r.arrayBuffer()); }
const sha = crypto.createHash("sha256").update(buf).digest("hex");
if (sha !== SHA256) {
  const msg = `This is not the snapshot the script names.\n  expected SHA-256 ${SHA256}\n  this file     ${sha}`;
  if (!anyFile) { console.error(msg + "\nNothing was written. To build from this file anyway, run again with --any, then update COMMIT and SHA256 at the top of this script."); process.exit(1); }
  console.warn(msg + "\nBuilding from it because of --any. Update COMMIT and SHA256 at the top of this script to match.");
}
const text = buf.toString("utf8");
const lines = text.split("\n").filter(Boolean);

// 0 (unranked) to 9 (the most everyday words), from JMdict's priority tags.
function score(p) {
  let s = 0;
  for (const t of p || []) {
    const nf = /^nf(\d+)$/.exec(t), wk = /^wk(\d+)$/.exec(t);
    if (nf) s = Math.max(s, 9 - Math.min(8, Math.floor((Number(nf[1]) - 1) / 6)));
    else if (t === "i1") s = Math.max(s, 7);
    else if (t === "n1" || t === "s1") s = Math.max(s, 5);
    else if (t === "g1" || wk || /^bv/.test(t)) s = Math.max(s, 4);
    else s = Math.max(s, 2); // i2, n2, s2, g2, bg
  }
  return s;
}
const FUNCTION_POS = new Set(["prt", "aux", "aux-v", "aux-adj", "cop", "conj", "int", "pn", "ctr", "pref", "suf", "n-suf", "n-pref", "adj-pn", "num"]);
const OLD = new Set(["arch", "obs"]);
const KEEP_MISC = new Set(["uk", "col", "sl", "hon", "hum", "pol", "fam", "chn", "fem", "male", "derog", "vulg", "abbr", "on-mim", "dated", "rare", "arch", "obs", "id", "yoji", "proverb", "net-sl", "form"]);
// Jargon that never comes up at a dinner table. Entries with no priority tag whose every sense is in one of these
// fields are left out of the second file to keep the download small.
const JARGON = new Set("comp med chem math Buddh law anat physics astron ling biol gramm finc geol bot min mil phil bus econ psy print archit pharm physiol biochem telec electr genet zool psych elec grmyth aviat geom engr met logic stat stockm archeol rommyth psyanal civeng ornith surg vet ecol embryo cryst mech mining paleo pathol dent Christn internet tradem".split(" "));
const clean = s => String(s).replace(/[\t\n\x01\x02]/g, " ");
const tiers = { core: [], more: [] }; let dropped = 0;
for (const l of lines) {
  const e = JSON.parse(l), k = e.k || [], km = e.km || [], r = e.r, rm = e.rm || [];
  // Words only found in old texts are left out: nobody says them at dinner.
  if (e.s.every(s => (s.misc || []).some(m => OLD.has(m)) || (s.pos || []).some(p => /^v[24]|^adj-(ku|shiku|nari)|^vn$|^vr$/.test(p)))) { dropped++; continue; }
  const hidden = m => !!(m && m.i && m.i.some(i => i === "sK" || i === "sk"));
  const rs = r.map((x, i) => ({ t: x, sc: score(rm[i]?.p), hid: hidden(rm[i]), app: rm[i]?.app }));
  const ks = k.map((x, i) => {
    // first reading that may be used with this spelling ("app" is a bit mask over the kanji forms; 0 means none)
    let ri = rs.findIndex(q => !q.hid && (q.app === undefined || (q.app >> i) & 1)); if (ri < 0) ri = 0;
    return { t: x, sc: score(km[i]?.p), hid: hidden(km[i]), ri };
  });
  const pos = [...new Set(e.s.flatMap(s => s.pos || []))];
  const best = Math.max(0, ...ks.map(x => x.sc), ...rs.map(x => x.sc));
  let lv = 0; for (const m of [...km, ...rm]) for (const t of (m && m.p) || []) { const b = /^bv([45])$/.exec(t); if (b) lv = Math.max(lv, Number(b[1])); }
  // The small first file: everything with a priority tag, the grammar words, and the things a dinner table is full of
  // that newspapers are not: casual and slang words, dialect words, food.
  const TABLE = new Set(["col", "sl", "fam", "chn"]);
  const core = best > 0 || pos.some(p => FUNCTION_POS.has(p)) || (k[0] || r[0]).length <= 7 &&
    e.s.some(s => (s.misc || []).some(m => TABLE.has(m)) || s.dial || /dialect/i.test(s.inf || "") || (s.field || []).includes("food"));
  if (!core) {
    const first = (k[0] || r[0]);
    if (e.s.every(s => (s.field || []).length && s.field.every(x => JARGON.has(x))) || e.s.every(s => (s.misc || []).some(m => m === "rare" || m === "hist" || OLD.has(m)))
      || first.length >= 8 || (first.length >= 5 && /^[\u4e00-\u9fff々]+$/.test(first))          // long compounds: their parts are found on their own
      || (first.length >= 4 && e.s.every(s => /\([A-Z][a-z]+ [a-z]+/.test(s.g.join(" "))))) { dropped++; continue; } // species with a Latin name
  }
  // The first few senses, and always the counter sense if there is one (本 as "counter for long things" is sense 7).
  const all = e.s.filter(s => !s.lang || s.lang === "en"), top = all.slice(0, core ? 4 : 2), ctr = all.find(s => (s.pos || []).includes("ctr"));
  if (ctr && !top.includes(ctr)) top[top.length - 1] = ctr;
  // The same for the helper sense of a verb (食べてみる "try eating": for 見る that is sense 5), so the page can show it
  // when the verb follows a て-form.
  // It gets the tag "x" (extra), so the page does not count its "usually in kana" mark for the word as a whole.
  let aux = all.find(s => (s.pos || []).includes("aux-v") && /-te form/.test(s.inf || ""));
  if (aux && !top.includes(aux)) top[Math.max(0, top.length - (top[top.length - 1] === ctr ? 2 : 1))] = aux; else aux = null;
  const senses = top.map(s => {
    const tags = [...(s.misc || []).filter(m => KEEP_MISC.has(m)), ...(s.dial || []).map(d => "d:" + d), ...(core || s === ctr ? (s.pos || []).map(p => "p:" + p) : []), ...(s === aux ? ["x"] : [])];
    let g = []; let len = 0;
    for (const x of s.g) { if (g.length >= (core ? 4 : 3) || (g.length && len + x.length > (core ? 90 : 60))) break; g.push(clean(x)); len += x.length; }
    // "inf" is JMdict's usage note. For particles it is the real explanation, and it is where dialects are named.
    const inf = s.inf && (core || /dialect|Japanese/i.test(s.inf)) ? clean(s.inf).slice(0, 140) : "";
    return tags.join(",") + "\x01" + g.join("; ") + (inf ? "\x01" + inf : "");
  });
  const f = (x, extra = "") => clean(x.t).replace(/[,~/:]/g, "") + (x.hid ? "~" : "") + (x.sc ? "/" + x.sc : "") + extra;
  const line = [ks.map(x => f(x, x.ri ? ":" + x.ri : "")).join(","), rs.map(x => f(x)).join(","), pos.join(","), senses.join("\x02")].concat(lv ? [lv] : []).join("\t");
  // Everyday words can be found by any spelling. A rare word that is normally written in kanji is found by its kanji
  // only: looking it up by sound would mostly produce wrong matches for ordinary kana, and it halves the index.
  const uk = !k.length || e.s.some(s => (s.misc || []).includes("uk"));
  const keyed = core ? [...ks, ...rs] : [...ks.filter(x => !x.hid), ...(uk ? rs.filter(x => !x.hid) : [])];
  const keys = [...new Set(keyed.map(x => clean(x.t).replace(/[,~/:]/g, "")))];
  (core ? tiers.core : tiers.more).push({ line, keys });
}
fs.mkdirSync(out, { recursive: true });
const date = new Date().toISOString().slice(0, 10);
const info = {};
for (const [name, ents] of Object.entries(tiers)) {
  const enc = new TextEncoder(); let off = 0; const idx = new Map(), parts = [];
  for (const e of ents) { const b = enc.encode(e.line + "\n"); parts.push(b); for (const k of e.keys) { let a = idx.get(k); if (!a) idx.set(k, a = []); a.push(off.toString(36)); } off += b.length; }
  const keys = [...idx.keys()].map(k => [Buffer.from(k, "utf8"), k]).sort((a, b) => Buffer.compare(a[0], b[0]));
  const index = Buffer.from(keys.map(([, k]) => k + "\t" + idx.get(k).join(" ") + "\n").join(""), "utf8");
  const head = Buffer.from(`DTT1 ${index.length} ${ents.length} ${date} JMdict (c) EDRDG, CC BY-SA 4.0, https://www.edrdg.org/edrdg/licence.html\n`, "utf8");
  const raw = Buffer.concat([head, index, ...parts]);
  const gz = zlib.gzipSync(raw, { level: 9 });
  fs.writeFileSync(path.join(out, name + ".gz"), gz);
  info[name] = { entries: ents.length, keys: keys.length, bytes: gz.length, raw: raw.length };
  console.log(`${name}.gz: ${ents.length} entries, ${keys.length} keys, ${(raw.length / 1e6).toFixed(1)} MB raw, ${(gz.length / 1e6).toFixed(2)} MB gzipped`);
}
console.log(`left out ${dropped} old-text, jargon, species and very long entries.`);
console.log(`In dict.js: bump VER so phones fetch the new files, and set the sizes in FILES if they changed (core ${(info.core.bytes / 1e6).toFixed(1)}, more ${(info.more.bytes / 1e6).toFixed(1)}).`);
