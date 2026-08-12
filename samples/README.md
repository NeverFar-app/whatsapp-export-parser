# samples/

Anonymised export fragments used as regression fixtures, one file per locale
and platform.

## Naming

```
<language>-<region>-<platform>.txt        e.g. ar-jo-iphone.txt, es-es-android.txt
```

## Rules

1. **Never commit a real conversation.** These files are public forever.
2. Replace every name with `Alice`, `Bob`, `Carol`. Replace every message body
   with harmless synthetic text in the same script (Arabic body → Arabic text,
   so the RTL handling is still exercised).
3. **Do not normalise the structure.** The value of a sample is in the parts
   people are tempted to clean up:
   - the digit set (ASCII vs `٠١٢٣`)
   - the date separator and order
   - the AM/PM marker exactly as written, including the spaces (`p. m.`)
   - the brackets (iPhone) or ` - ` dash (Android)
   - the invisible `U+200E` / `U+200F` marks — keep them, they are the bug
4. Keep files small: 10–30 lines is plenty. Include at least one multi-line
   message, one media placeholder and one system message if the export has them.
5. Every sample should be referenced by an assertion in `test/`, otherwise it
   is documentation, not a fixture.
