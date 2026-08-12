# Contributing

The most valuable contribution is a **new locale sample** or a **failing real-world shape**.

## Adding a format

1. Reduce the export to 5–15 synthetic lines that reproduce the shape. **Never paste a real conversation** — replace names and content.
2. Add it to `test/fixtures.ts` with a comment naming the platform, phone language and region.
3. Add an expectation in `test/parse.test.ts` for the message count, the first sender and the first ISO timestamp.
4. Adjust `src/index.ts` until it passes without breaking the other fixtures.

## Ground rules

- No runtime dependencies. The parser must stay usable in a browser tab and an edge worker.
- No I/O. No `fetch`, no `fs`, no logging of message content.
- Pure functions only; parsing must be deterministic for the same input.
- If a change alters the format documentation, update the reference at
  https://neverfar.app/whatsapp-export-format in the same pull request description so it stays in sync.

## Running tests

```bash
npm install
npm test
```
