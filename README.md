# Dinner table translator

A phone web page that listens to a family conversation in Japanese (casual, Hiroshima-ben, people talking over each other) and shows each line three ways:

1. The Japanese text, live
2. A rough English translation right away (Soniox real-time translation)
3. A better English rewrite with dialect notes a few seconds later (Claude, using the conversation so far)

There is no server. The page talks straight to Soniox and the Claude API from the browser.

## Use it

Open the GitHub Pages link on your phone, tap the gear, paste your keys, save, then tap **Start listening**. **Demo** plays a scripted conversation, so you can try it without keys.

- Soniox key: console.soniox.com
- Anthropic key: platform.claude.com

Keys are saved only in this browser's localStorage on that device. They are never in this repo.

## Stack (checked Dec 2026)

- Soniox `stt-rt-v6` with speaker diarization, language ID, and one-way JA→EN translation, via `@soniox/client@2.6.0`. ($0.12/hr, translation included. `stt-rt-v5` is removed Dec 15, 2026.)
- Claude rewrite every 60 s by default with `claude-sonnet-5-5` on low effort, via `@anthropic-ai/sdk@1.17.0` (`dangerouslyAllowBrowser`). Opus 5.5 and Haiku 5.5 are in Settings.
- Estimated total cost is about $0.84 per hour of talking at the defaults. A running total shows in the top bar.

## Notes

- The page first tries to mint a short-lived Soniox key. If the browser isn't allowed to (CORS), it falls back to the main key, which stays on the phone.
- Endpoint detection is off because Soniox says it lowers diarization accuracy. Lines split on speaker changes and sentence ends.
