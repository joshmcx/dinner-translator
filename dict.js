// Free word lookups, done on the phone with no Claude call.
// How: no tokenizer. The line is cut into the fewest, most everyday dictionary words that cover it (JMdict), trying each
// stretch of text both as it stands and with its verb/adjective endings undone (食べなかった -> 食べる). This is the way
// browser pop-up dictionaries (Yomitan, 10ten) work, and it needs a 2 MB download where a real tokenizer needs 13 to 18 MB.
// The dictionary stays as raw bytes and is binary-searched, so nothing is parsed up front and memory stays low.
// index.html imports this file only when a line is first tapped. Data: JMdict (EDRDG, CC BY-SA 4.0), built by tools/build-dict.mjs.

const VER = "1"; // bump when dict/*.gz are rebuilt, so phones fetch the new files
// core: everyday words, grammar words, casual, dialect and food words (about 39,000). more: the long tail (about 123,000).
export const FILES = { core: { url: "dict/core.gz", mb: 2.1 }, more: { url: "dict/more.gz", mb: 5.1 } };
const CACHE = "dtt-dict"; // Cache API, apart from the dinner database, so it works offline after the first download
const tiers = [], loading = {};
const enc = new TextEncoder(), dec = new TextDecoder();
export const has = name => tiers.some(t => t.name === name);

// ---------- getting the files ----------
export function load(name, onProgress) {
  return loading[name] ||= fetchTier(name, onProgress).catch(e => { delete loading[name]; throw e; });
}
async function gunzip(u8) {
  if (!(u8[0] === 0x1f && u8[1] === 0x8b)) return u8; // a server that already unpacked it for us
  return new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
}
function parseTier(name, u8) {
  const nl = u8.indexOf(10), head = dec.decode(u8.subarray(0, Math.max(0, nl))).split(" ");
  if (head[0] !== "DTT1" || !(Number(head[1]) > 0)) throw new Error("not a dictionary file");
  const i0 = nl + 1, e0 = i0 + Number(head[1]);
  if (e0 >= u8.length || u8[u8.length - 1] !== 10) throw new Error("dictionary file cut short");
  return { name, u8, i0, e0, n: Number(head[2]), date: head[3], memo: new Map() };
}
async function fetchTier(name, onProgress) {
  // (offline, this file itself can come out of the cache as a blob, and then its own address is no use as a base)
  const f = FILES[name], url = new URL(`${f.url}?v=${VER}`, import.meta.url.startsWith("blob:") ? document.baseURI : import.meta.url).href;
  let cache = null, hit = null;
  try { cache = await caches.open(CACHE); hit = await cache.match(url); } catch {}
  if (hit) {
    try { const t = parseTier(name, await gunzip(new Uint8Array(await hit.arrayBuffer()))); tiers.push(t); return t; }
    catch { try { await cache.delete(url); } catch {} } // a damaged copy: fetch it again
  }
  const r = await fetch(url);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const total = f.mb * 1e6, chunks = []; let got = 0;
  for (const rd = r.body.getReader(); ;) { const { done, value } = await rd.read(); if (done) break; chunks.push(value); got += value.length; onProgress?.(Math.min(0.99, got / total)); }
  const blob = new Blob(chunks);
  const t = parseTier(name, await gunzip(new Uint8Array(await blob.arrayBuffer()))); // checked before it is kept
  try {
    if (cache) {
      await cache.put(url, new Response(blob, { headers: { "content-type": "application/octet-stream" } }));
      for (const k of await cache.keys()) if (k.url !== url && k.url.split("?")[0] === url.split("?")[0]) cache.delete(k); // older builds
    }
  } catch {} // no room or private mode: it still works for this visit
  tiers.push(t); return t;
}
// For tests and the build check: use bytes that are already in hand.
export async function loadBytes(name, u8) { const t = parseTier(name, await gunzip(u8)); tiers.push(t); return t; }

// ---------- reading the files ----------
const keyBuf = new Uint8Array(256);
// Binary search over the index lines ("key<TAB>offsets\n", sorted by bytes). Returns entry offsets or null.
function refs(t, key) {
  const { written: klen } = enc.encodeInto(key, keyBuf); if (klen > 200) return null;
  const u8 = t.u8; let lo = t.i0, hi = t.e0;
  while (lo < hi) {
    let s = (lo + hi) >> 1; while (s > lo && u8[s - 1] !== 10) s--;
    let cmp = 0, j = 0;
    for (; j < klen; j++) { const c = u8[s + j]; if (c === 9) { cmp = -1; break; } if (c !== keyBuf[j]) { cmp = c - keyBuf[j]; break; } }
    if (!cmp && j === klen) cmp = u8[s + klen] === 9 ? 0 : 1;
    if (cmp === 0) { const a = s + klen + 1; return dec.decode(u8.subarray(a, u8.indexOf(10, a))).split(" "); }
    if (cmp < 0) { let e = s; while (u8[e] !== 10) e++; lo = e + 1; } else hi = s;
  }
  return null;
}
const V1 = 1, V5 = 2, VS = 4, VK = 8, ADJ = 16, TE = 32, MASU = 64, COP = 128, IKU = 256;
function posBits(pos) {
  let b = 0;
  for (const p of pos) {
    if (/^v1/.test(p)) b |= V1; else if (/^v5/.test(p)) b |= V5 | (p === "v5k-s" ? IKU : 0); else if (/^vs-|^vz/.test(p)) b |= VS; else if (p === "vk") b |= VK;
    else if (p === "adj-i" || p === "adj-ix" || p === "aux-adj") b |= ADJ; else if (p === "cop") b |= COP;
  }
  return b;
}
const FN_POS = /^(prt|cop|aux|aux-v|aux-adj|conj|pn)$/; // the small grammar words that hold a sentence together
const isDial = s => /dialect|western Japan/i.test(s.inf) || s.tags.some(t => t.startsWith("d:"));
const form = x => { const m = /^([^~/:]*)(~?)(?:\/(\d))?(?::(\d+))?$/.exec(x); return { t: m[1], hid: !!m[2], sc: +m[3] || 0, ri: +m[4] || 0 }; };
function entry(t, off) {
  let e = t.memo.get(off); if (e) return e;
  const s = t.e0 + parseInt(off, 36), f = dec.decode(t.u8.subarray(s, t.u8.indexOf(10, s))).split("\t");
  e = { k: f[0] ? f[0].split(",").map(form) : [], r: f[1].split(",").map(form), pos: f[2] ? f[2].split(",") : [],
    s: (f[3] || "").split("\x02").map(x => { const [tags, g, inf] = x.split("\x01"); return { tags: tags ? tags.split(",") : [], g: g || "", inf: inf || "" }; }) };
  e.fn = e.pos.some(p => FN_POS.test(p)); e.dial = e.s.some(isDial);
  e.bits = posBits(e.pos); e.uk = !e.k.length || e.s.some(x => x.tags.includes("uk")); e.rare = t.name !== "core";
  if (t.memo.size > 4000) t.memo.clear();
  t.memo.set(off, e); return e;
}
function entries(key) {
  const out = [];
  for (const t of tiers) { const r = refs(t, key); if (r) for (const off of r) out.push(entry(t, off)); }
  return out;
}

// ---------- undoing verb and adjective endings ----------
// Each rule: [ending as said, ending it came from, what the said form is (0 = nothing can follow), what the word under
// it must be, plain-English reason]. Rules chain: 食べなかった -> 食べない (past) -> 食べる (not).
const RULES = new Map(); let MAXSUF = 0;
function rule(from, to, out, inn, why, flag = 0) {
  let a = RULES.get(from); if (!a) RULES.set(from, a = []);
  a.push({ from, to, out, inn, why, flag }); MAXSUF = Math.max(MAXSUF, from.length);
}
const STEM = 1, DIAL = 2, NEG_N = 4, FAVOR = 8;
{
  // after the て-form stem: [plain, voiced (after ん / い of ぐ), form type, reason]
  const TE_ENDS = [["て", "で", TE, "and / -ing"], ["た", "だ", 0, "past"], ["たら", "だら", 0, "if / when"], ["たり", "だり", 0, "doing things like"],
    ["てる", "でる", V1, "is doing"], ["ている", "でいる", V1, "is doing"], ["ておる", "でおる", V5, "is doing"], ["とる", "どる", V5, "is doing (western Japan)", DIAL],
    ["とく", "どく", V5, "do it ahead"], ["ておく", "でおく", V5, "do it ahead"], ["ちゃう", "じゃう", V5, "end up doing"], ["てしまう", "でしまう", V5, "end up doing"],
    ["ちゃ", "じゃ", 0, "if (ては)"], ["てない", "でない", ADJ, "is not doing"], ["てます", "でます", MASU, "is doing"]];
  // after the ない stem
  const A_ENDS = [["ない", ADJ, "not"], ["ず", 0, "without / not"], ["ずに", 0, "without"], ["ぬ", 0, "not"], ["ん", 0, "not (casual or dialect)", NEG_N], ["へん", 0, "not (Kansai)", DIAL],
    ["なきゃ", 0, "have to"], ["なくちゃ", 0, "have to"]];
  // after the ます stem
  const I_ENDS = [["ます", MASU, "polite"], ["たい", ADJ, "want to"], ["なさい", 0, "do it (soft command)"], ["ながら", 0, "while doing"], ["そう", 0, "looks like"],
    ["すぎる", V1, "too much"], ["やすい", ADJ, "easy to"], ["にくい", ADJ, "hard to"], ["", 0, "stem (the part before ます)", STEM]];
  const add = (ends, stem, base, type) => { for (const [e, out, why, flag] of ends) rule(stem + e, base, out, type, why, flag); };
  const addTe = (stem, base, type, voiced) => { for (const [p, v, out, why, flag] of TE_ENDS) rule(stem + (voiced ? v : p), base, out, type, why, flag); };
  // ichidan (食べる)
  add(A_ENDS, "", "る", V1); add(I_ENDS, "", "る", V1); addTe("", "る", V1, false);
  rule("られる", "る", V1, V1, "can / is done to"); rule("れる", "る", V1, V1, "can"); rule("させる", "る", V1, V1, "make or let");
  rule("れば", "る", 0, V1, "if"); rule("ろ", "る", 0, V1, "command"); rule("よう", "る", 0, V1, "let's / will");
  // godan (飲む): [dictionary ending, ない row, ます row, command/can row, will row, て stem, voiced]
  for (const [u, a, i, e, o, te, vd] of [["う", "わ", "い", "え", "お", "っ"], ["く", "か", "き", "け", "こ", "い"], ["ぐ", "が", "ぎ", "げ", "ご", "い", 1], ["す", "さ", "し", "せ", "そ", "し"],
    ["つ", "た", "ち", "て", "と", "っ"], ["ぬ", "な", "に", "ね", "の", "ん", 1], ["ぶ", "ば", "び", "べ", "ぼ", "ん", 1], ["む", "ま", "み", "め", "も", "ん", 1], ["る", "ら", "り", "れ", "ろ", "っ"]]) {
    add(A_ENDS, a, u, V5); add(I_ENDS, i, u, V5); addTe(te, u, V5, !!vd);
    rule(a + "れる", u, V1, V5, "is done to"); rule(a + "せる", u, V1, V5, "make or let");
    rule(e + "る", u, V1, V5, "can"); rule(e + "ば", u, 0, V5, "if"); rule(e, u, 0, V5, "command", STEM); rule(o + "う", u, 0, V5, "let's / will");
  }
  for (const [p, , out, why] of TE_ENDS) { rule("行っ" + p, "行く", out, IKU, why, FAVOR); rule("いっ" + p, "いく", out, IKU, why); } // 行く is the one godan verb with って
  // する and 来る
  add(A_ENDS.filter(e => e[0] === "ない" || e[0].startsWith("なく") || e[0] === "なきゃ"), "し", "する", VS); add([["ず", 0, "without / not"], ["ん", 0, "not (casual or dialect)", NEG_N], ["ぬ", 0, "not"]], "せ", "する", VS);
  add(I_ENDS.filter(e => e[0]), "し", "する", VS); addTe("し", "する", VS, false);
  rule("される", "する", V1, VS, "is done to"); rule("させる", "する", V1, VS, "make or let"); rule("すれば", "する", 0, VS, "if"); rule("しろ", "する", 0, VS, "command"); rule("しよう", "する", 0, VS, "let's / will");
  for (const [a, i, base] of [["こ", "き", "くる"], ["来", "来", "来る"]]) {
    add(A_ENDS, a, base, VK); add(I_ENDS.filter(e => e[0]), i, base, VK); addTe(i, base, VK, false);
    rule(a + "られる", base, V1, VK, "can"); rule(a + "させる", base, V1, VK, "make or let"); rule(a + "い", base, 0, VK, "command"); rule(a + "よう", base, 0, VK, "let's / will");
  }
  rule("くれば", "くる", 0, VK, "if"); rule("来れば", "来る", 0, VK, "if");
  // polite endings sit on ます
  for (const [f, why] of [["ました", "polite, past"], ["ません", "polite, not"], ["ませんでした", "polite, not, past"], ["ましょう", "polite, let's"], ["まして", "polite, and"]]) rule(f, "ます", 0, MASU, why);
  // i-adjectives (寒い). ない and たい forms are adjectives too, so these chain.
  for (const [f, out, why] of [["かった", 0, "past"], ["くて", 0, "and"], ["く", 0, "-ly form"], ["くない", ADJ, "not"], ["ければ", 0, "if"], ["かったら", 0, "if / when"],
    ["そう", 0, "looks"], ["すぎる", V1, "too"], ["さ", 0, "-ness"], ["かったり", 0, "things like being"]]) rule(f, "い", out, ADJ, why);
  rule("なさそう", "ない", 0, ADJ, "looks like not"); rule("よさそう", "いい", 0, ADJ, "looks");
  rule("だった", "だ", 0, COP, "past"); rule("でした", "です", 0, COP, "past"); rule("だったら", "だ", 0, COP, "if");
}
const HAS_KANJI = /[㐀-䶿一-鿿々]/;
function deinflect(s, after) {
  const out = [{ t: s, c: 0, why: [], pen: 0 }], seen = new Set([s + "|0"]);
  for (let n = 0; n < out.length; n++) {
    const cur = out[n]; if (cur.why.length >= 4) continue;
    for (let len = Math.min(MAXSUF, cur.t.length); len >= 0; len--) {
      const rs = RULES.get(len ? cur.t.slice(-len) : ""); if (!rs) continue;
      for (const r of rs) {
        if (cur.c && !(r.out & cur.c)) continue;
        // A bare stem only counts when it is clearly a word (kanji, or 3+ kana) and nothing has been undone yet.
        if (r.flag & STEM && (cur.c || !(HAS_KANJI.test(s) || s.length >= 3))) continue;
        // 食べんさい, 来んさった: that ん is part of a dialect ending, not "not".
        if (r.flag & NEG_N && (cur.c || /^(さい|さっ|しゃ)/.test(after))) continue;
        const t = cur.t.slice(0, cur.t.length - len) + r.to, key = t + "|" + r.inn;
        if (seen.has(key)) continue; seen.add(key);
        out.push({ t, c: r.inn, stem: !!(r.flag & STEM), why: [r.why, ...cur.why], pen: cur.pen + 1 + (r.flag & DIAL ? 4 : 0) + (r.flag & NEG_N ? 2.5 : r.flag & STEM ? 1 : 0) - (r.flag & FAVOR ? 2 : 0) });
      }
    }
  }
  return out;
}

// ---------- matching one stretch of text ----------
const kataToHira = s => s.replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));
const ALL_HIRA = /^[぀-ゟー]+$/, ALL_KATA = /^[゠-ヿー]+$/;
const PARTICLE_IN = /[一-鿿々][぀-ゟ]*?[がをにのはでとも](?=.)/g;
// A set phrase made of ordinary words (雨が降る, 写真を撮る, 今日は): the learner wants the words, so it should lose to
// its parts when they are all known. Returns how many parts it would roughly split into, or 0 for a tight phrase.
function looseParts(key, e) {
  if (key.length < 3) return 0;
  let n = 0;
  if (e.pos.includes("exp") || e.pos.includes("int")) { n += 2 * (key.match(PARTICLE_IN) || []).length; if (/[はがをにもで]$/.test(key)) n += 1; }
  if (/[てで](行く|いく|来る|くる)$/.test(key)) n += 1;
  return n && n + 1;
}
let OPT = {}, dialRe = null;
// The dialect setting, matched to the way JMdict marks regional words (tags like "ks", notes like "San'yō dialect").
// Words of the family's own region win ties and show their regional sense first. Other regions get no boost.
const REGIONS = [[/hiroshima|okayama|yamaguchi|ch[uū]goku|san'?y/i, /Hiroshima|San'yō|Chūgoku|Yamaguchi|Okayama|western Japan/i], [/kansai|osaka|kyoto|kobe|kinki/i, /d:ks|d:os|d:ky|Kansai|Osaka|Kyoto|western Japan/i],
  [/hakata|fukuoka|ky[uū]sh[uū]|kumamoto|kagoshima|nagasaki/i, /d:9s|Kyūshū|Hakata|western Japan/i], [/t[oō]hoku|aomori|akita|sendai|tsugaru/i, /d:th|d:tsug|Tōhoku/i],
  [/okinawa|ry[uū]ky[uū]/i, /d:ok|Ryūkyū|Okinawa/i], [/nagoya|aichi/i, /d:na|Nagoya/i], [/hokkaid[oō]/i, /d:ho|Hokkaid/i], [/tosa|k[oō]chi|shikoku/i, /d:ts|Shikoku|Tosa/i]];
function setDialect(name) {
  if (!name || /standard/i.test(name)) { dialRe = null; return; }
  const r = REGIONS.find(r => r[0].test(name));
  dialRe = new RegExp("dialectal" + (r ? "|" + r[1].source : ""), "i");
}
const ours = s => !!dialRe && (dialRe.test(s.inf) || s.tags.some(t => dialRe.test(t)));
const ONE_KANA_PRT = "はがをにでとものへやかねよなわぞぜさして"; // the real one-kana particles; other single kana are weak matches
const BOUND_POS = /^(prt|aux|aux-v|aux-adj|suf|n-suf|ctr)$/; // words that lean on the word before them
// Lower cost = more likely. Roughly 10 a word, so fewer, longer, more everyday words win.
function matches(sub, after) {
  const out = [], hira = ALL_HIRA.test(sub);
  for (const cand of deinflect(sub, after)) {
    let es = entries(cand.t), key = cand.t;
    if (!es.length && !cand.c && /[ァ-ヶ]/.test(key)) { key = kataToHira(key); es = entries(key); } // ウマい, ダメ
    for (const e of es) {
      if (cand.c && !(e.bits & cand.c)) continue;
      const kf = e.k.find(x => x.t === key), rf = e.r.find(x => x.t === key), f = kf || rf; if (!f) continue;
      let cost = 10 + (9 - f.sc) * 0.45 + cand.pen + (f.hid ? 1 : 0) + (e.rare ? 2 : 0) - Math.min(sub.length, 6) * 0.4;
      // Kana standing in for a word that is normally written in kanji. Speech-to-text writes kanji where it can, so
      // this is weak evidence (じゃけん is not 邪険) unless it is a very basic word (ごはん, わたし).
      const bySound = !kf && e.k.length > 0 && !e.uk && hira;
      if (bySound) cost += sub.length <= 1 ? 30 : (f.sc >= 7 ? (sub.length === 2 ? 12 : 9) : 16) + (cand.c ? 4 : 0);
      if (kf && e.uk && e.k.length) cost += 3.5;                         // a word normally in kana, met in kanji: 行けない is more likely 行く
      if (cand.c && hira) cost += 2 + (f.sc < 5 ? 5 : 0);              // a rare verb, inflected, all in kana: unlikely
      if (e.fn && !cand.c) cost -= 3;                                   // grammar words are everywhere
      else if (hira && sub.length <= 2 && f.sc < 7 && !cand.c) cost += 4; // short kana nouns (さい, すね) turn up by accident
      if (sub.length === 1 && hira) cost = cand.c ? Math.max(cost, 18) : e.pos.includes("prt") && ONE_KANA_PRT.includes(sub) ? 7 : (sub === "お" || sub === "ご") && e.pos.includes("pref") ? 10 : Math.max(cost, 18);
      if (sub === "ん") cost = /^[よかやねのだでじな]/.test(after) ? 9 : 14;  // 来たんよ, なるんか: の cut short. Otherwise usually part of an ending
      if (dialRe && e.dial && e.s.some(ours)) cost -= 4;                // a word from the family's own dialect wins ties
      const parts = looseParts(key, e);
      if (parts) cost = Math.max(cost, 12 + 9 * (parts - 1));
      out.push({ e, key, kf, rf, cand, cost, bySound, loose: !!parts, bound: !cand.c && e.pos.every(p => BOUND_POS.test(p)) });
    }
  }
  out.sort((a, b) => a.cost - b.cost);
  return out;
}

// ---------- cutting a line into words ----------
const PUNCT = /[\s、。？！?!.,…・「」『』（）()〜~\-—:;"'”“]/, DIGIT = /[0-9０-９]/, LATIN = /[A-Za-zＡ-Ｚａ-ｚ]/, HIRA = /[぀-ゟ]/;
// What a Japanese word can be made of: kana, kanji, and the few marks that stand in for kanji (々, 〆, 〇). Anything else
// in a line (%, ¥, &, +, =, ♪, an emoji, half-width katakana...) is not looked up: it is a gap, like punctuation.
const WORDCH = /[぀-ヿ㐀-䶿一-鿿々〆〇]/, KANA = /[぀-ヿ]/;
const KNUM = "〇一二三四五六七八九";
function kanjiNumber(n) { // 1 to 9999, the way JMdict spells counters (二十歳, 三人)
  if (!(n >= 0 && n < 10000) || !Number.isInteger(n)) return ""; if (n === 0) return "〇";
  let s = ""; const u = ["", "十", "百", "千"], d = String(n);
  for (let i = 0; i < d.length; i++) { const v = +d[i], p = d.length - 1 - i; if (!v) continue; s += (v === 1 && p ? "" : KNUM[v]) + u[p]; }
  return s;
}
const MAXLEN = 12;
// opts.dialect: the dialect setting as text ("Kansai-ben (Osaka, Kyoto, Kobe)", "auto" when not known, "" for none).
export function analyze(text, opts = {}) {
  OPT = opts; setDialect(opts.dialect);
  const n = text.length, best = new Array(n + 1).fill(Infinity), back = new Array(n + 1).fill(null); best[0] = 0;
  const relax = (i, j, cost, tok) => { if (best[i] + cost < best[j]) { best[j] = best[i] + cost; back[j] = { i, tok }; } };
  for (let i = 0; i < n; i++) {
    if (best[i] === Infinity) continue;
    const ch = text[i];
    if (PUNCT.test(ch)) { relax(i, i + 1, 0, { gap: true }); continue; }
    if (LATIN.test(ch)) { let j = i; while (j < n && (LATIN.test(text[j]) || DIGIT.test(text[j]))) j++; relax(i, j, 5, { gap: true }); continue; }
    if (DIGIT.test(ch)) {
      let j = i; while (j < n && (DIGIT.test(text[j]) || (/[.,．，]/.test(text[j]) && DIGIT.test(text[j + 1] || "")))) j++;
      const numStr = text.slice(i, j).replace(/[０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).replace(/[,，]/g, ""), num = Number(numStr);
      relax(i, j, 11, { number: numStr });
      for (let len = 1; len <= 3 && j + len <= n; len++) {
        const tail = text.slice(j, j + len); if (PUNCT.test(tail) || DIGIT.test(tail)) break;
        // 2人 is its own word (二人, ふたり); otherwise a number plus a counter (3本)
        const kn = kanjiNumber(num), whole = kn ? matches(kn + tail, text.slice(j + len)).filter(m => !m.cand.c && m.kf) : [];
        if (whole.length) relax(i, j + len, 8, { ms: whole, number: numStr });
        else { const cs = matches(tail, text.slice(j + len)).filter(m => !m.cand.c && m.e.pos.some(p => p === "ctr" || p === "suf" || p === "n-suf")); if (cs.length) relax(i, j + len, 9 + (cs[0].bySound ? 3 : 0), { ms: cs, number: numStr, counter: tail }); }
      }
      continue;
    }
    if (!WORDCH.test(ch)) { relax(i, i + 1, 0, { gap: true }); continue; }
    // unknown text: a run of kana or katakana is one unknown word, kanji one at a time
    if (!KANA.test(ch)) relax(i, i + 1, 24, { miss: true });
    else { const re = ALL_KATA.test(ch) && ch !== "ー" ? ALL_KATA : ALL_HIRA; for (let j = i + 1; j <= n && j - i <= 4 && re.test(text[j - 1]); j++) relax(i, j, 18 + 4.5 * (j - i - 1), { miss: true }); }
    const found = [];
    for (let len = 1; len <= MAXLEN && i + len <= n; len++) {
      const c = text[i + len - 1]; if (PUNCT.test(c) || !WORDCH.test(c)) break;
      found[len] = matches(text.slice(i, i + len), text.slice(i + len));
    }
    for (let len = 1; len < found.length; len++) {
      const ms = found[len]; if (!ms.length) continue;
      let cost = ms[0].cost;
      // Don't cut a verb or adjective off from its ending: 開け|てもいい loses to 開けて|も|いい.
      if ((!ms[0].cand.c || ms[0].cand.stem) && HIRA.test(text[i + len] || "")) for (let k = len + 1; k <= len + 3 && k < found.length; k++) if (found[k][0] && found[k][0].cand.c && found[k][0].cost < 20) { cost += 12; break; }
      // Nothing to lean on at the start of a line or after an unknown word: はよ is not は + よ.
      if (ms[0].bound && (!back[i] || back[i].tok.miss)) { const free = ms.filter(m => !m.bound); cost += 10; if (free.length && free[0].cost < cost) { relax(i, i + len, free[0].cost, { ms: [...free, ...ms.filter(m => m.bound)] }); continue; } }
      relax(i, i + len, cost, { ms });
    }
  }
  let toks = [];
  for (let j = n; j > 0; j = back[j].i) toks.unshift({ start: back[j].i, text: text.slice(back[j].i, j), ...back[j].tok });
  // neighbours that are both unknown read as one unknown word
  const out = [];
  for (const t of toks) { const p = out[out.length - 1]; if (p && ((t.miss && p.miss) || (t.gap && p.gap))) p.text += t.text; else out.push(t); }
  toks = out.map(describe);
  // お刺身, ご家族: the polite お/ご joins the noun it sits on
  for (let a = 0; a < toks.length - 1; a++) {
    const t = toks[a], nx = toks[a + 1];
    if ((t.text === "お" || t.text === "ご") && t.w && nx.w && !nx.w.why.length && /noun|adjective/.test(nx.w.pos) && !nx.number && HAS_KANJI.test(nx.text)) {
      toks.splice(a, 2, { ...nx, start: t.start, text: t.text + nx.text, w: { ...nx.w, surface: t.text + nx.text, why: ["polite " + t.text] } });
    }
  }
  // Set phrases: each word keeps its own meaning and also says which phrase it is part of.
  for (let a = 0; a < toks.length; a++) {
    if (toks[a].gap || toks[a].miss) continue;
    for (let b = Math.min(toks.length - 1, a + 5); b > a; b--) {
      if (toks.slice(a, b + 1).some(t => t.gap)) continue;
      const s = text.slice(toks[a].start, toks[b].start + toks[b].text.length); if (s.length > MAXLEN) continue;
      const m = matches(s, "").find(m => m.loose || m.e.pos.includes("exp")); if (!m || m.bySound) continue;
      const w = word(m, s), ph = { text: s, base: w.base, meaning: w.meanings[0] };
      for (let k = a; k <= b; k++) {
        const t = toks[k]; if (t.phrase) continue; t.phrase = ph;
        // 雨が降りそう: the phrase says this 降り is 降る (to fall), not 降りる (to get down)
        const alt = t.w && !ph.base.includes(t.w.base) && (t.others || []).find(o => ph.base.includes(o.base) && o.base.length > 1);
        if (alt) { t.others = [t.w, ...t.others.filter(o => o !== alt)].slice(0, 3); t.w = alt; }
      }
      break;
    }
  }
  return toks;
}

// ---------- plain-English result ----------
const POS = [[/^v[15ksz]|^vs-|^vk$/, "verb"], [/^adj-(i|ix)$/, "adjective"], [/^adj-na$/, "adjective (takes な)"], [/^prt$/, "particle"], [/^adv/, "adverb"], [/^exp$/, "phrase"],
  [/^int$/, "exclamation"], [/^conj$/, "joining word"], [/^pn$/, "pronoun"], [/^ctr$/, "counter"], [/^(suf|n-suf)$/, "ending"], [/^(pref|n-pref)$/, "prefix"], [/^cop$/, "\"is\" word"],
  [/^aux/, "helper word"], [/^num$/, "number"], [/^adj-pn$/, "goes before a noun"], [/^(n|adj-no|adj-f|adj-t|vs|vt|vi|unc)$/, "noun"]];
const posWord = list => { for (const p of list) for (const [re, w] of POS) if (re.test(p)) return w; return ""; };
const TAGS = { col: "casual", sl: "slang", hon: "respectful", hum: "humble", pol: "polite", fam: "familiar", chn: "children's word", fem: "mostly women", male: "mostly men",
  derog: "rude", vulg: "vulgar", abbr: "short form", dated: "old-fashioned", "on-mim": "sound word", "net-sl": "internet slang", form: "formal",
  "d:ks": "Kansai dialect", "d:ky": "Kyoto dialect", "d:os": "Osaka dialect", "d:kt": "Kanto dialect", "d:th": "Tohoku dialect", "d:ho": "Hokkaido dialect", "d:9s": "Kyushu dialect",
  "d:ok": "Okinawa dialect", "d:ts": "Tosa dialect", "d:tsug": "Tsugaru dialect", "d:na": "Nagano dialect", "d:bra": "Brazilian Japanese" };
const sensePos = s => s.tags.filter(t => t.startsWith("p:")).map(t => t.slice(2));
// JMdict's usage note rides along in brackets: for particles it is the real explanation, and it names dialects.
const meaning = s => s.inf ? `${s.g} (${s.inf})` : s.g;
function word(m, surface, want) {
  const e = m.e, c = m.cand;
  const kanji = e.k.find(x => !x.hid) || e.k[0];
  const reading = m.kf ? (e.r[m.kf.ri] || e.r[0]).t : m.key;
  // which senses fit: a deinflected verb should show its verb senses first; with a dialect setting, dialect senses first
  let ss = e.s; if (c.c) { const fit = ss.filter(s => posBits(sensePos(s)) & c.c); if (fit.length) ss = fit; }
  if (dialRe && e.dial && ss.length > 1) ss = [...ss.filter(ours), ...ss.filter(s => !ours(s))];
  if (want) { const fit = ss.filter(s => sensePos(s).includes(want)); if (fit.length) ss = fit; }
  const sp = sensePos(ss[0]);
  const tags = [...new Set(ss.slice(0, 3).flatMap(s => s.tags).map(t => TAGS[t]).filter(Boolean))];
  return { surface, base: m.key, reading, written: !m.kf && kanji && !e.uk ? kanji.t : "", kanji: !m.kf && kanji ? kanji.t : "",
    pos: posWord(c.c ? e.pos.filter(p => posBits([p]) & c.c).concat(e.pos) : sp.length ? sp : e.pos),
    meanings: ss.slice(0, 3).map(meaning), why: c.why, tags, bySound: m.bySound, dialect: isDial(ss[0]) };
}
function describe(t) {
  if (t.gap) return { start: t.start, text: t.text, gap: true };
  if (t.miss) return { start: t.start, text: t.text, miss: true };
  if (!t.ms) return { start: t.start, text: t.text, number: t.number, w: { surface: t.text, base: t.text, reading: "", pos: "number", meanings: [], why: [], tags: [] } };
  const w = word(t.ms[0], t.text, t.counter && "ctr"), seen = new Set([w.base + "|" + w.reading + "|" + w.meanings[0]]), others = [];
  for (const m of t.ms.slice(1)) { const o = word(m, t.text), k = o.base + "|" + o.reading + "|" + o.meanings[0]; if (seen.has(k)) continue; seen.add(k); others.push(o); if (others.length >= 3) break; }
  if (t.counter) { w.base = t.counter; w.pos = "number + counter"; w.meanings = w.meanings.slice(0, 2); w.why = [`${t.number} + ${t.counter}`]; }
  return { start: t.start, text: t.text, w, others, number: t.number };
}
