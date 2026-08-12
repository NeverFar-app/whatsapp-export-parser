# Security policy

## Reporting

Email hello@neverfar.app with "whatsapp-export-parser" in the subject. We reply within five working days.

## Threat model

This library parses untrusted text. It performs no I/O and evaluates nothing, so the realistic risks are:

- **Denial of service** through pathological input (very long single lines, deeply repeated continuation lines). Callers should cap input size; the Neverfar analyzer caps at 60 MB.
- **Downstream injection.** Parsed message text is attacker-controlled. Escape it before rendering as HTML, and isolate it before sending it to an LLM — `parseCore` accepts a `sanitize` callback for exactly this.
- **Sensitive data handling.** Chat exports are personal data. This library never persists or transmits them; anything that does is the caller's responsibility.

Never commit a real chat export as a test fixture.
