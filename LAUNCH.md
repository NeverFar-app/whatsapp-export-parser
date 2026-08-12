# Launch copy

Not published to npm (excluded by the `files` allowlist). Everything below is
ready to paste. All of it leads with the locale problem, not with Neverfar —
that is what makes it survive a comment thread.

---

## 1. GitHub release — tag `v0.2.0`

**Title:** `v0.2.0 — comparison table, locale docs, CI`

**Body:**

```markdown
One real fix, plus the "make it usable by other people" pass.

- **Fix:** the Arabic media placeholder `<الوسائط غير مضمنة>` was being kept as
  a message body instead of counted as skipped media. Now detected, with a
  regression fixture.

- Honest comparison against `whatsapp-chat-parser` (JS) and `chat-miner` /
  `whatstk` (Python), including a "use theirs if…" guide. If you only handle
  English exports, the incumbent is more battle-tested and you should use it.
- A worked Arabic example: Eastern Arabic-Indic digits, RTL bidi marks, and a
  localised AM/PM marker, parsed end to end.
- Documented failure modes stay front and centre in the README — six cases
  where this parser is knowingly wrong.
- CI on Node 20 and 22, issue templates, and a `samples/` convention for
  contributing anonymised export fragments.

**The most useful thing you can send:** ten anonymised lines from an export in
a language we handle badly. Open a "new locale sample" issue.

Install: `npm install whatsapp-export-parser`
```

---

## 2. Reddit — r/javascript

**Title:**

```
I kept hitting WhatsApp exports that every JS parser silently dropped, so I wrote one that handles non-English phones
```

**Body:**

```markdown
Background: I work on a product that imports WhatsApp chat exports. A
meaningful share of our users are on Arabic-language phones, and those exports
were coming back with **zero messages** — not an error, just an empty array.

The reasons turned out to be boring and specific:

- Arabic and Persian phones write timestamps in Eastern Arabic-Indic digits
  (`[٠١/٠٣/٢٠٢٤، ٦:٤٢:٠٠ م]`), so every `\d` in the timestamp regex misses.
- iOS injects `U+200E` / `U+200F` bidi marks into lines, sometimes mid-token.
  They are invisible in every editor, and they break anchored matching.
- 12-hour clocks come with localised markers: `p. m.` (with the spaces) in
  Spanish, `م` and `ص` in Arabic.
- Media placeholders are localised too — `<Multimedia omitido>` is not
  `<Media omitted>`.
- Group system messages ("joined using this group's invite link", encryption
  notices) are localised, and if you don't exclude them they become messages
  attributed to nobody.

So I extracted our parser and published it: **`whatsapp-export-parser`**.
Zero dependencies, no I/O at all (it can't upload your chat because it has no
way to), runs in the browser, Node, Deno, Bun and edge. Includes an
`analyzeChat` module for per-person counts, reply times and activity heatmaps.

The README has an honest comparison table. `whatsapp-chat-parser` is the
established JS option and is more battle-tested — if your exports are all
English, use it. `chat-miner` and `whatstk` are better if you want charts in a
notebook and don't need to run in a browser. This one is for the case where
your users are not all English-speaking, or where the parse has to happen
client-side so the chat never leaves the device.

There is also a "known failure modes" section listing six cases where it is
knowingly wrong, including ambiguous dates and sender names containing " : ".

Repo: https://github.com/NeverFar-app/whatsapp-export-parser

If your language parses badly, ten anonymised lines in an issue is genuinely
all I need to fix it.
```

---

## 3. Hacker News — Show HN

**Title:**

```
Show HN: A WhatsApp export parser that doesn't break on non-English phones
```

**URL:** `https://github.com/NeverFar-app/whatsapp-export-parser`

**First comment (post it immediately after submitting):**

```markdown
Author here. The short version of why this exists: exports from Arabic-language
phones were parsing to zero messages in every JS library I tried, silently.

Three causes, none of them clever:

1. Eastern Arabic-Indic digits in the timestamp (`[٠١/٠٣/٢٠٢٤، ٦:٤٢:٠٠ م]`) —
   `\d` doesn't match them.
2. Invisible `U+200E`/`U+200F` bidi marks iOS injects into lines. You cannot
   see them, so you debug the regex for an hour before you hexdump the file.
3. Localised AM/PM markers and localised media placeholders and localised group
   system messages, all of which have to be recognised to get a clean stream.

It's zero-dependency TypeScript, performs no I/O whatsoever (so it structurally
cannot exfiltrate a chat), and runs in the browser as happily as in Node or an
edge runtime. There's an `analyzeChat` module on top for reply times, activity
by hour, streaks and silences.

Two things in the README I'd point at specifically, because they're the parts I
wish other parsers had:

- A **comparison table** that tells you to use `whatsapp-chat-parser` instead
  if you only handle English — it's more mature and I'm not pretending
  otherwise. Python folks doing notebook analysis should use `chat-miner` or
  `whatstk`.
- A **known failure modes** list: six documented cases where this parser is
  wrong, rather than six cases where you find out in production.

The format itself is undocumented by WhatsApp and drifts between versions, so
the useful contribution is samples: a few anonymised lines from a locale I
haven't seen. There's an issue template for exactly that.
```

---

## Notes on timing and handling the thread

**When to post.** Cut the GitHub release first so the repo has a release and a
green CI badge when people arrive. Then Reddit. Give it 2–3 days, fix whatever
locale issues come in, then Show HN — arriving on HN with "and three people
already sent samples, here's what got fixed" is a much stronger post than
arriving on day one. Weekday mornings US-Eastern for both.

**"Why not contribute upstream to `whatsapp-chat-parser`?"** You will get this,
probably as the top comment. The honest answer, which you should give plainly:

> Fair question. Some of this genuinely should go upstream and I'd be happy to
> open PRs for the digit and bidi handling. The reason it's separate is that the
> divergence isn't one patch — it's a different default posture: excluding
> localised system messages, dropping media placeholders and counting them
> instead, and treating "this locale is unsupported" as a documented bug rather
> than an empty array. Changing those in a widely-used library is a breaking
> change for everyone already depending on the current behaviour.

Don't get defensive and don't oversell. The comparison table doing the arguing
for you is the whole point.

**"Isn't this a marketing exercise for your product?"** Also fair, also answer
plainly: yes, the parser came out of Neverfar and publishing it is good for us;
no, it doesn't talk to Neverfar, has no telemetry, and performs no I/O — which
is checkable in about 200 lines of source. Then move on.

**What to do with issues.** Reply to every locale sample within a day, even if
just to acknowledge. Fix and release fast — a `0.2.x` per fix. The repo looking
responsive in week one is worth more than any single feature.
