# Changelog

All notable changes to this package are documented here. This project follows
[Semantic Versioning](https://semver.org/).

## 0.2.0

### Fixed

- Arabic media placeholder `<الوسائط غير مضمنة>` was not recognised: it became
  a message with the placeholder as its body instead of incrementing
  `skippedMedia`. Now detected, with a regression fixture.

### Docs and packaging

- Honest comparison table against `whatsapp-chat-parser`, `chat-miner` and
  `whatstk`, with a "use theirs if…" guide.
- Worked Arabic / RTL / Eastern-digit example.
- `repository`, `bugs`, `author`, `files` allowlist and `sideEffects: false`;
  expanded keywords for npm search.
- CI workflow (Node 20 and 22), issue templates for bug reports and new locale
  samples, `samples/` fixture convention.

## 0.1.0

- Initial public release.
- `parseCore(text, sanitise?)` — iPhone and Android exports, day-first and
  month-first auto-detection, 2- and 4-digit years, 24-hour and localised
  12-hour clocks, Eastern Arabic-Indic digits, invisible bidi/BOM stripping,
  multi-line messages, localised system-message exclusion, localised media
  placeholder detection.
- `analyzeChat(messages)` — per-person counts and share, median reply time,
  activity by hour and weekday, top emoji and words, streaks and silences.
