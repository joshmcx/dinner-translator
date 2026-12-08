# Dinner table translator

A phone web page that listens to a family conversation in Japanese (casual, Hiroshima-ben, people talking over each other) and shows each line three ways:

1. The Japanese text, live
2. A rough English translation right away (Soniox real-time translation)
3. A better English rewrite with dialect notes a few seconds later (Claude, using the conversation so far)

It also has:

- **Dialect setting**: Hiroshima-ben is the default. Kansai, Hakata, Nagoya, Tohoku, Okinawan, standard, auto-detect, or anything you type are also available. Every prompt uses it.
- **Furigana** and **text size**: in Settings (the gear), under Reading. They change right away.
- **Tonight's table**: starting a new dinner asks how many people are there and whether it is at home or a restaurant, and sets speaker colors (with name labels at a table of 2 to 4), small replies, the summary timing and chef cards to fit. It shows what it sets, and can be skipped or switched off.
- **Voice names you set** (Settings, Speakers, "Colors and names you set"): for 2 to 4 people. Each box shows "Voice 1", "Voice 2" in its color; tap the label and type who it is, or pick a name you used before. The app never guesses a name and makes no Claude call for this. Names show on the screen only: they are not in any Claude request, the summary, the recap, the saved files or the debug log. Soniox gives the voices new numbers after every pause, resume or reconnect, so a name lasts until the next pause and then has to be picked again (two taps).
- **Small replies** that are only filler (うん, はい, そうそう, yeah) can be hidden in Settings. They stay in the saved transcript, and the export for the Claude app folds each run into one line that still lists them, like `(small replies: うん ×3, はい)`. A short reply that says something (ううん for no, いいね, すごい, no, sure) is never hidden or folded.
- **Tap a word** in any line: its dictionary meaning right away, free, with no Claude call and no Anthropic key. It shows the word as said, the dictionary form (食べなかった comes from 食べる), the reading, the kind of word and up to three meanings. The dictionary (2.2 MB) downloads the first time you tap a line and stays on the phone, so it works without a connection after that. Dialect forms it does not know show "Not in the dictionary" with an **Ask Claude about this line** button, which gives the dialect-aware split in context as before. Then tap a kanji for meanings, on/kun readings, strokes, grade and JLPT (KANJIDIC via kanjiapi.dev). Explain the grammar is one more tap (Claude).
- **Ask**: type English and get casual Japanese to say back, with reading, romaji and audio playback.
- **Recap**: an end-of-dinner summary with phrases to learn. It runs automatically when you stop.
- **Study cards** (More, and the sheet after Stop): a small deck of flash cards from the dinner on screen, made on the phone with no Claude call. It uses the recap's phrases first, then the lines that got a learning note, one card per word, the most repeated first, 20 at most. Tap a card to flip it, then **Got it** or **Again**; Again cards come back until they are done. Nothing is scheduled or kept for later. **Save cards** exports a tab-separated text file that Anki can import. It also works for a dinner opened from Past dinners.
- **Save**: the transcript as Markdown (everything, Japanese only, or English only) through the phone's share sheet.

There is no server. The page talks straight to Soniox and the Claude API from the browser.

## Use it

Open the GitHub Pages link on your phone, tap the gear, paste your keys, save, then tap **Start listening**. **Demo** plays a scripted conversation, so you can try it without keys.

- Soniox key: console.soniox.com
- Anthropic key: platform.claude.com

Keys are saved only in this browser's localStorage on that device. They are never in this repo.

## Stack (checked Dec 2026)

- Soniox `stt-rt-v6` with speaker diarization, language ID, endpoint detection ("Faster English") and one-way JA→EN translation, via `@soniox/client@2.6.0`. Billed at $2 per million audio tokens plus $4 per million text tokens, which comes to about $0.14 to $0.17 an hour at a busy table.
- Claude Haiku 5.5 (`claude-haiku-5-5`, $0.10 / $0.50 per million tokens) via `@anthropic-ai/sdk@1.17.0` (`dangerouslyAllowBrowser`): a quick better-English pass per sentence, and a summary pass every 20 s. Sonnet 5.5 and Opus 5.5 can be picked in Settings for the summary pass, Explain, Ask and Recap.
- Total is roughly $0.50 an hour of talking at the defaults. A running total shows in the top bar.
- Word lookups run in the browser (`dict.js`), with no tokenizer: the line is cut into the fewest, most everyday dictionary words, and verb and adjective endings are undone by rule, the way Yomitan and 10ten do it. Checked Dec 2026: kuromoji forks need a 17 to 18 MB dictionary, lindera-wasm with IPADIC 13 to 18 MB, Sudachi wasm over 100 MB, and each still needs JMdict on top for English. This way needs 2.2 MB.
- Word data: JMdict, from the Electronic Dictionary Research and Development Group (EDRDG), used under CC BY-SA 4.0 (https://www.edrdg.org/edrdg/licence.html). The files in `dict/` are made from it by `tools/build-dict.mjs` and are under the same licence. `dict/core.gz` (2.2 MB, about 39,000 entries) has every word with a JMdict priority tag, the grammar words, and casual, dialect and food words. `dict/more.gz` (5.1 MB, about 123,000 entries) has the rest, less old-text words, technical jargon, species names and very long compounds; it is fetched in the background when the page is not listening, or from a button on a missed word.

## Versions

The version shows next to the title. It goes up with every push.

- 1.8: speaker modes for big groups (name each line from context, by voice, colors only, off) and quick 'Who said this?' fix per line
- 1.9: Pause / Resume that survives a reload, Reset speakers, voice numbers restart per session (2b, 2c), two smaller text sizes
- 1.10: cooler phone: screen updates batched to 4 a second, only changed lines redrawn, in-progress lines reused, off-screen lines skipped, transcript saved every 5 s while listening
- 1.11: rough English matched to its own line (per-voice queue, sentence counts, skips lines whose translation never came, English speech left alone)
- 1.12: Faster English switch (Soniox endpoint settings) with EN lag readout, rewrites every 20 s on Haiku by default, home screen app (manifest, icon, update button), Light/Dark setting
- 1.13: English that clearly belongs to the next line gets moved there, stray '..' dropped, shorter speaker labels, Send debug log in Settings
- 1.14: English paired with the speech burst right before it (checked against a real log), update popup that pauses, reloads and keeps listening, lighter live redraws and saves
- 1.15: quick back-and-forth (うん, Yeah, そう) joins one slip, repeats show as ×N, mic stays open while paused so Resume doesn't re-ask
- 1.16: side conversations: Claude tags each line with a topic, colored tag on each slip (and slip edge with speakers off), tap a tag to show only that conversation
- 1.17: compact bottom bar with no empty gap, only pure back-channels (うん, はい, yeah) merge, real sentences get their own slip
- 1.18: faded topic guess on new lines until Claude tags them, 'Now:' strip of active conversations (tap to filter), distinct topic colors
- 1.19: a real sentence never gets stuck onto a back-channel slip (same or other voice)
- 1.20: debug log also includes Claude's rewrites and topic tags for recent lines
- 1.21: voice separation stays on behind the scenes with Speakers off (helps topic guesses and Claude), topic guess follows each voice's own thread, debug log records first guess vs Claude's tag
- 1.22: running one-line summaries of each live conversation at the top, topics named by real subject, no lines left without a rewrite after fast stretches, tap-to-filter removed for now
- 1.23: broken build (script error), replaced by 1.24
- 1.24: faded topic guesses removed (wrong 2 times in 3 in a real log); tags appear once Claude names them
- 1.25: quick better English per line (Haiku, ~2-3 s), chime-in card, dense layout (short lines flow into one box, English speech shown once), chef/server announcements get their own card, cost counter bills Soniox as it goes (survives reloads) and counts its text output
- 1.26: flow boxes are a two-column table (Japanese left, English right, one row per line; English speech in the English column), back-channels small and grey, newest line bold, empty boxes hidden; rewrites much longer than the line are rejected (a real log had text borrowed from other lines); quick pass skips furigana unless on, runs 2 at a time
- 1.27: cleanup. Removed per-line topic tags (summary strip stays), speaker naming (Speakers is now Off or Colors), the vocab star, book and Anki export, and the topic filter. Quick pass does each line; the 20 s pass only updates the summary strip and chime-ins, plus any line the quick pass missed. Short single lines use the two columns too. Settings: everyday options on top, API keys, model and debug log under "Claude, API keys and advanced". Chime-in cards stay 60 s.
- 1.28: chef/staff talk is judged by the 20 s context pass (whole runs of the chef's lines, incl. long stories and English) and grouped live into one Chef box with a running gist and a food-words note; per-line chef flag removed. No names in the summary strip, chime-ins, chef card or recap. English speech rows full width, regular weight.
- 1.29: English no longer lands on the wrong line when two people talk at once; a dropped connection pauses and retries instead of ending the dinner with a recap; quick better English asks Haiku not to think first (faster); "word = English" entries in Family names also steer Soniox's English; a warning if the phone's storage fills up; Stop works again after coming back to the page with the back button
- 1.30: chime-in card moved from above the buttons to a row under the summary strip, so it never covers the newest lines
- 1.31: settings: "Use Claude while listening" with three separate options (Better English, Dialect and learning notes, Summary strip / chime-ins / chef cards); notes work with Better English off; options grey out when Claude is off; cost estimate follows the options
- 1.32: reading earlier lines stays put: the first line on screen is held in place while new lines, better English, notes, box regrouping, the summary strip or the chime row change; redraws wait while the list is being flicked; turning furigana on fetches readings for recent lines
- 1.33: furigana matched onto the line reading by reading (one off character no longer drops a whole line's readings); readings that swallow a number (7人{しちにん}) are skipped so lines don't stretch apart; braces stripped from notes
- 1.34: whole-dinner summary: the Recap sheet shows a free timeline of the evening from the summary strip history (now kept all night), and "Share to Claude" / "Copy and open claude.ai" (also in Save as "For your Claude app") send the full transcript, timeline and a ready-made recap request to the Claude app, on the Claude plan instead of the API
- 1.35: "End dinner" moves the dinner to Past dinners (now in IndexedDB, no 3-dinner limit; old ones moved over), each with Open, Export and Delete; a wrap-up sheet after Stop (send to Claude app, quick recap, debug log, end dinner); the debug log adds English lag over time, every Claude call (time, tokens, cost, failures), settings changes, and connection events, screen lock and gaps with no speech
- 1.36: the dinner on screen is saved in IndexedDB (much more room; a 4-hour, 10,600-line dinner had nearly filled localStorage), with a quick localStorage copy while it is small; update waits for the save; the debug log records storage estimates, a full quick copy, and any failed save
- 1.37: built for smaller tables. Starting a new dinner asks how many people and whether it is at home or a restaurant, then sets speakers, small replies, summary timing and chef cards to fit (it shows what it sets and never undoes hand changes quietly); Settings in sections with a plain explanation under every setting, furigana and text size moved in; bottom bar is More + Pause + Start/Stop and can be hidden while listening; small replies (うん, はい, yeah) can be hidden and are folded in the Claude app export; tapping a word gives a free dictionary meaning on the phone (JMdict, 2.2 MB once), Claude only when asked; voices can be given names by hand; study cards after dinner from the notes and recap, with a file for Anki; a chef cards switch
- 1.38: hiding the bottom bar now really frees its space (about 60 px more transcript); before, room kept for the round show button ate almost all of it
- 1.39: only one listening session at a time. On Dec 7 a second session started while the first was still running and every line came twice (different voice numbers); results from a leftover session are now dropped and it is closed, and the debug log records start-while-live and orphan-results
- 1.40: "Recap and app check for Claude" (wrap-up sheet and Save): one file with the transcript, timeline and recap request plus an app check (lag, Claude calls and costs, failures, connection and screen events, settings changes, storage, doubled sentences, noisy minutes, a per-minute table, and trimmed raw data) for Claude to report what went wrong; screen stays awake again after the page hides or listening restarts on its own (the wake lock was never re-taken, so the phone slept and speech stopped for 1 to 2 minutes); one tap always opens a line (redraws under the finger no longer swallow it); the raw speech log keeps 8,000 tokens
- 1.41: "New lines" jumps straight to the newest line and keeps following until you scroll up (a smooth scroll used to stop at the old bottom while new boxes kept coming)
- 1.42: the same sentence again within 6 s (any voice) shows once with ×N, which also folds runs of noise heard as うん; if the screen was off for over 20 s and nothing came through, listening restarts on its own (and says so; a note when only some came through); the dinner is saved in pieces of 300 lines and only changed pieces are written (storage had grown to about 800 MB in one evening); notes in brackets are taken out of Claude's English and very short Japanese lines get more room before a rewrite is rejected; the summary pass may write longer replies (two were cut off at the busiest minutes)
- 1.43: reading pace. Paragraphs (on by default, Settings > Paragraphs): lines from about 15 s of talk join one box, the Japanese together then the English, so the screen moves a paragraph at a time; reading hold: while scrolled up nothing on the page changes and the button counts "↓ N new"; small replies hidden by default (one-time switch on existing phones); "Not at our table" in a line's sheet hides that voice for the dinner (no Claude notes for it; Settings shows how many are hidden, with Show them again)
- 1.44: test builds. Settings > Test builds lists new features to try (from `test/builds.json`) with an Open button; inside one, the version in the corner turns into an orange "TEST v1.xx" label and Settings has "Back to the main app". Nothing else on this page changed
- 1.45 (test build `test/split/`): split view. Japanese in the top half, English in the bottom half, each scrolling on its own and holding still while scrolled up; tap a line to light up its other half, tap it again for the line sheet; Settings > Split view
- 1.46 (test build `test/gist/`): gist view. A calm screen with Claude's "right now" gists (no extra calls), the summary so far, and the last 6 real sentences in big English with the Japanese under them; "Gist" / "All lines" button at the top; Settings > Gist view
- 1.47: Report to Claude. The speech bubble at the top (or More > Report a problem to Claude) takes a picture of the screen as it is, plus a text copy of the lines showing, and puts them with the last 10 minutes of lines and events and the app check data in one share: pick the Claude app, send, back to the table. Optional one-line note. Listening keeps going. The picture is made from the page (modern-screenshot 4.7.0, fetched on first use) and can fall back to text only. Test builds paused at Josh's request (Dec 8): new work goes to this page; split and gist test builds removed, their features are coming here as options
- 1.48: View button at the top (and Settings > View): Lines (as before), Split (Japanese in the top half, English in the bottom half, each scrolling on its own and holding still while scrolled up; tap a line to light up its other half, tap again for the line sheet), Gist (Claude's "right now" gists, the summary so far, and the last 6 real sentences in big English; no extra calls). Report works in every view
- 1.49: "That was for you": the quick Claude call also answers whether each line was said to you (your name from Settings > What people call you, a question right after you spoke, a switch into English) and whether it is worth a glance; a line said to you stays in an orange box at the top for a minute with two short replies at the right politeness (tap one to hear it, ✕ to close). "Just now" strip: the last 2 or 3 lines that said something, 30 s each, in one spot under the header, with a dotted underline on words Soniox wasn't sure of (confidence under 0.6). Both on by default, switches in Settings > Reading. Flags go in the logs and the Report file
- 1.50: every setting's hint now says what you get, what you give up, and what it costs, including how settings work against each other (Faster English and Paragraphs both make voices harder to tell apart, per Soniox's endpoint detection docs; Gist hides older lines; Just now takes screen rows)
- 1.51: the log records which features get used (opening a line, word and kanji taps, Explain, Ask Claude about this line, Ask in Japanese, Recap, Study, Save, Past dinners, Settings, chime-ins, End dinner, wrap-up buttons), and the app check and Report file list what was used, what was never tapped, and what ran by itself (chime-ins, "for you" flags, chef lines), so unused features can be fixed, flagged or removed
- 1.52 (Dec 8 app review, fixes 1 to 3): one row per line by default, English first and big with the Japanese under it (Paragraphs off on existing phones, still an option); rough English in full color with a small ≈ until the better line lands; the summary strip only in Gist view, so Lines gives the transcript the screen; "Just now" floats at the bottom only while you are scrolled up, only for lines you can't see, never cut off; "That was for you" checks your name on the phone the moment the line arrives (free, instant; Claude adds the replies), shows 15 s as a box then a slim bar for the rest of the minute, tap jumps to the line; Stop and Pause clear the box and the New lines button
- 1.53 (Dec 8 app review, fixes 4 and 5): a first-run sheet (Soniox key with a Paste button, optional Anthropic key, what people call you, Family dinner / Restaurant / Meeting); listening starts with only a Soniox key (live English, no Claude extras); Settings opens on an "Everyday" part (what it is for, View, text size, "That was for you", "Just now", Faster English, keys and name, Developer details, Past dinners) with everything else under "All settings"; a quiet header (listening light with Listening/Paused and the time, View, Settings); version, cost, lag, Report and the debug log show only with "Developer details" on (on for phones that already had keys); tonight's table sheet has a Meeting choice; Soniox price wording fixed ($0.12 listed, about $0.16 with the English).
- 1.54: the View picker marks only the view you are on (filled, with "✓ Current"); the browser's focus ring no longer lands on Lines when the picker opens, which looked like a second choice.
- 1.55: Split view halves scroll together: move either one and the other follows so the same line sits at the same height in both; at the bottom both follow new lines. Phones go back to Lines once (Split and Gist are still under View).
- 1.56: sheets open with nothing focused, so no orange ring on the first choice (What is it for?, View, setup sheets); the View choice in Settings reads just Lines / Split / Gist with a short hint.
- 1.57: Gist fixes from Josh's report: lines said in English show once (not twice); "So far" shows 3 lines with a "Read all" link instead of a half-cut line; when not listening, "Right now" becomes "When it last listened" with the age in hours or days.
- 1.58: the demo always uses its own sample answers (better English, notes, the gist, "That was for you"), with or without an Anthropic key, so it shows the same in Lines, Split and Gist; before, with a key it waited on real Claude and Gist never got its summary in the demo's 20 seconds.
- 1.59: with Developer details on, the version, lag and cost sit in a thin second row under the header, so the listening light and timer never overlap them on a phone.
- 1.60: "Just now" only shows while you have scrolled up to read (never at the newest line), and it docks between the lines and the buttons, taking room from the list instead of covering it.
- 1.7: switch to turn off Claude rewrites (Soniox only, about $0.12/hr); taps still use Claude on demand
- 1.6: text size (Aa button), compact slips, auto-scroll pauses while reading with a New lines button
- 1.5: tap a word for its definition, tap a kanji for meanings and readings; vocab saving moved to a star on the word
- 1.4: version number in the header
- 1.3: New dinner (confirm, undo, past dinners, prompt on Start)
- 1.2: dialect setting, furigana, explanations, vocab and Anki, Ask, recap, transcript save
- 1.1: first live version

## Test builds

New features can go out as test builds before they reach the main page. Each is a copy of the page at `test/<id>/index.html`, made with `node tools/make-test.mjs <page.html> <id> "<Name>" "<one line about it>"`, which also lists it in `test/builds.json` for Settings > Test builds.

- Same web address as the main page, so a test build reads the Soniox and Anthropic keys saved there (read only, never changes them). On iPhone, the home screen app opens test builds inside itself, so they see the keys saved in the app. Safari and the home screen app keep separate storage, so open test builds from the one where your keys are.
- Everything else a test build saves has its own names: settings (`dtt.test.<id>.settings`, started as a copy of the main page's), the dinner on screen (`dtt.test.<id>.transcript` and IndexedDB `dtt-test-<id>`) and its Past dinners. A test build can't change or break the main page's data. Its quick localStorage copy is kept small, because the 5 MB of localStorage is shared.
- No service worker, so a test path can't take over the main page.
- Settings > Test builds > Clear its data deletes a test build's settings and dinners. To retire a test build, delete its folder and its row in `builds.json`. To ship it, port the change into the root `index.html` with a new version number.

## Rebuilding the dictionary

`node tools/build-dict.mjs` downloads the JMdict snapshot and writes `dict/core.gz` and `dict/more.gz`. Commit them, and bump `VER` at the top of `dict.js` so phones fetch the new files. Nothing is built on the server.

The snapshot is pinned, so a rebuild gives the same words on any day. The files in `dict/` were built on Dec 6 2026 from `data/words.ljson` in the 10ten Japanese Reader repository (github.com/birchill/10ten-ja-reader) at commit `42e04e430c8d57d84368122d16f3834d61c66f69`, SHA-256 `81f42383373ac2d46687b2882a412504c33216d1fcdb390946f493d1c280858a`. The script stops with a clear message if the file it gets is a different one. EDRDG's licence asks that the data is kept up to date, so now and then: put a newer commit and its hash at the top of the script (run once with `--any` to see the hash), rebuild, commit, bump `VER`.

Credit: the app names JMdict, KANJIDIC, EDRDG and the licence under every word and kanji panel, and in Settings under Credits (at the bottom), with links to the EDRDG project pages and licence. EDRDG's licence asks for that on a screen reached from the app's menu.

## Notes

- The page first tries to mint a short-lived Soniox key. If the browser isn't allowed to (CORS), it falls back to the main key, which stays on the phone.
- Endpoint detection is on by default (Faster English). Soniox says it lowers speaker separation accuracy, which matters little now that lines are unnamed.
- Word lookups pick the most likely dictionary word without knowing the sentence, so a word with several readings or meanings can come up wrong ("Could also be" lists the others). Kana that could be more than one everyday word (はし: bridge, chopsticks) says "Matched by sound. It may be a different word." Among words that sound alike the beginner's word wins (きのう is 昨日, not 機能). A scrap of one or two kana next to a stretch the dictionary does not know is shown as part of that stretch, not as whatever rare word it spells. The notes on ん and の after a verb ("explaining or asking tone") and on なん after そう or a な-adjective are the app's own, since JMdict lists other meanings first. Furigana still comes only from Claude for the same reason: a wrong reading is worse than none.
- The dictionary sits in the browser's cache storage. Safari can clear that for a site that has not been opened for a few weeks, unless the page is on the home screen. It downloads again on the next tap.
