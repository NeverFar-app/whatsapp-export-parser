# whatsapp-export-parser

[![npm version](https://img.shields.io/npm/v/whatsapp-export-parser.svg)](https://www.npmjs.com/package/whatsapp-export-parser)
[![npm downloads](https://img.shields.io/npm/dm/whatsapp-export-parser.svg)](https://www.npmjs.com/package/whatsapp-export-parser)
[![CI](https://github.com/NeverFar-app/whatsapp-export-parser/actions/workflows/test.yml/badge.svg)](https://github.com/NeverFar-app/whatsapp-export-parser/actions/workflows/test.yml)
[![license: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)

**Parse a WhatsApp chat export (`_chat.txt` / `WhatsApp Chat with ….txt`) into structured messages — in any locale, from iPhone or Android, in the browser or on the server, with zero dependencies.**

Most WhatsApp parsers are built and tested against English exports from one phone. Real exports are messier: Arabic and Persian phones write timestamps in Eastern Arabic-Indic digits, iOS injects invisible bidi marks into every line, Spanish exports say `<Multimedia omitido>`, 12-hour clocks come with localised AM/PM markers (`p. m.`, `م`, `ص`), and group chats are full of localised system messages that are not messages at all.

This parser is hardened against all of that, because it runs in production behind [Neverfar](https://neverfar.app) and behind the free, browser-only [WhatsApp Chat Analyzer](https://neverfar.app/whatsapp-analyzer), where real users upload real exports from real phones.

- Zero runtime dependencies
- Runs in the browser, Node, Deno, Bun and edge runtimes (no filesystem, no network — it *cannot* leak a chat)
- Pure functions: text in, structured messages out
- Ships analytics (`analyzeChat`), not just parsing
- Documented format reference: **[WhatsApp export format reference](https://neverfar.app/whatsapp-export-format)**

## Install

```bash
npm install whatsapp-export-parser
```

## Usage

```ts
import { parseCore } from "whatsapp-export-parser";

const { messages, participants, dayFirst, skippedMedia } = parseCore(exportText);

// messages: [{ timestamp: "2024-03-01T18:42:00Z", sender: "Alice", content: "on my way" }, ...]
```

Optional second argument is a sanitiser applied to every message body — useful when the text will later reach an LLM or a database:

```ts
const { messages } = parseCore(exportText, (s) => s.replace(/\u0000/g, ""));
```

### Non-English example (Arabic, Eastern digits, RTL marks)

```ts
const text = `\u200f[٠١/٠٣/٢٠٢٤، ٦:٤٢:٠٠ م] أحمد: تمام، جاي\u200e
\u200f[٠١/٠٣/٢٠٢٤، ٦:٤٣:١٠ م] سارة: <الوسائط غير مضمنة>
\u200f[٠١/٠٣/٢٠٢٤، ٦:٤٤:٠٠ م] سارة: بانتظارك`;

const { messages, participants, skippedMedia } = parseCore(text);
// participants: ["أحمد", "سارة"]
// skippedMedia: 1
// messages[0]: { timestamp: "2024-03-01T18:42:00Z", sender: "أحمد", content: "تمام، جاي" }
```

The same file returns zero usable messages from parsers that assume ASCII digits and a Latin AM/PM marker.

### Statistics helper

```ts
import { analyzeChat } from "whatsapp-export-parser/analyze";

const stats = analyzeChat(messages);
// per-person counts, share, median reply time, activity by hour/weekday,
// top emoji, top words, streaks and silences
```

### ZIP exports

Exports "with media" arrive as a `.zip`. Unzip with any library (we use [`fflate`](https://github.com/101arrowz/fflate) in the browser) and pass the largest `.txt` entry to `parseCore`.

## How this compares

There is prior art, and some of it is better than this package for certain jobs. Pick honestly:

| | `whatsapp-export-parser` (this) | [`whatsapp-chat-parser`](https://github.com/Pustur/whatsapp-chat-parser) (JS) | [`chat-miner`](https://github.com/joweich/chat-miner) / [`whatstk`](https://github.com/lucasrodes/whatstk) (Python) |
|---|---|---|---|
| Language | TypeScript | TypeScript | Python |
| Runs in a browser | Yes | Yes | No |
| Runtime dependencies | None | None | pandas + plotting stack |
| Eastern Arabic-Indic digits (`٠١٢…`) | Yes | No | Partial |
| Localised AM/PM (`p. m.`, `م`, `ص`) | Yes | Partial | Partial |
| Strips iOS bidi/BOM marks | Yes | Partial | Varies |
| Localised system messages excluded | Yes | Left in the stream | Varies |
| Localised media placeholders detected | Yes (EN/ES/AR and more) | English only | Varies |
| Built-in analytics | Yes (`analyzeChat`) | No | Yes, richer |
| Plotting / notebooks | No | No | Yes |
| Documented failure modes | Yes (below) | No | Partial |
| Maturity / downloads | New | Established, widely used | Established, well-starred |

**Use theirs if:** you only handle English or Western-European exports and want the most battle-tested JS option (`whatsapp-chat-parser`), or you are doing exploratory data analysis in a notebook and want charts out of the box (`chat-miner`, `whatstk`).

**Use this if:** your users are not all English-speaking, you need the parse to happen in the browser so chat data never leaves the device, or you want a dependency-free module you can drop into an edge function.

## Supported formats

| Aspect | Handled |
|---|---|
| Platform | iPhone (`[dd/mm/yyyy, HH:MM:SS] Sender: text`) and Android (`dd/mm/yyyy, HH:MM - Sender: text`) |
| Container | bare `.txt`, or the `_chat.txt` inside a media `.zip` |
| Date order | day-first and month-first, auto-detected from the whole file |
| Year | 2-digit and 4-digit |
| Clock | 24-hour, and 12-hour with localised AM/PM (`AM`, `p. m.`, `م`, `ص`, …) |
| Digits | ASCII and Eastern Arabic-Indic numerals (`٠١٢٣…`) |
| Invisible chars | strips `U+200E` / `U+200F` bidi marks and BOM that iOS injects |
| Multi-line | continuation lines are appended to the message in progress |
| System messages | localised joins, leaves, encryption notices, security-code changes and deletions are excluded |
| Omitted media | `<Media omitted>`, `image omitted`, `‎sticker omitted`, `<multimedia omitido>`, `الوسائط` and friends are recognised |
| Group chats | multiple senders, sender names containing colons, phone-number senders |

## Known failure modes

These are documented rather than silently wrong:

1. **Exports where every line is a system message** return zero messages — by design; check `messages.length` before trusting a chat.
2. **Ambiguous dates** (all days ≤ 12) fall back to the locale heuristic in `detectDayFirst`; pass your own ordering if you know it.
3. **Sender names containing " : "** can shift the split point on Android exports without brackets.
4. **Media placeholders are dropped, not kept.** `<Media omitted>` lines never become messages; the count is returned as `skippedMedia`.
5. **Edited-message markers** (`<This message was edited>`) are kept in the body rather than stripped.
6. **Very old exports** (pre-2016) use a `dd/mm/yy` shape without a comma; supported, but with 2-digit-year ambiguity beyond 2069.

Corrections and new locale samples are the most useful contribution — see [`CONTRIBUTING.md`](./CONTRIBUTING.md). If your locale parses badly, open a "new locale sample" issue with a few anonymised lines and it will get fixed.

## Security notes

- The parser never performs I/O. It cannot upload, log or persist anything.
- It does not evaluate or interpolate message content; treat parsed text as untrusted user input before rendering it as HTML or sending it to an LLM.
- Chat exports are highly sensitive personal data. When adding a test fixture, use synthetic text — never a real conversation.

## Tests

```bash
npm test
```

## Attribution

Maintained by the team behind [Neverfar](https://neverfar.app), which turns a WhatsApp export into a persona that texts like the person in it. You do not need Neverfar to use this parser, and the parser never talks to it.

MIT licensed.
