/**
 * Browser-safe WhatsApp export parsing core.
 *
 * This is the same parsing logic the production import path uses, extracted so
 * it can also run entirely in the browser (the /whatsapp-analyzer tool never
 * uploads a file anywhere). The server wrapper in `whatsappParser.server.ts`
 * adds prompt-injection sanitisation on top; the analyzer does not need it
 * because nothing here ever reaches a model.
 *
 * Keep this module free of server-only imports.
 */

export interface ParsedMessage {
  timestamp: string | null;
  sender: string;
  content: string;
}

const MAX_LINE_CHARS = 20_000; // a single transcript line is never this long
const MAX_LINES = 5_000_000;

/** Invisible marks WhatsApp sprinkles through exports; they break line matching. */
const INVISIBLE = /[\u200b-\u200f\u202a-\u202e\u2066-\u2069\u00ad\uFEFF]/g;

/** Normalises line endings, drops null bytes and invisible marks, caps line length. */
export function normaliseTranscript(text: string): string[] {
  return text
    .replace(/\u0000/g, "")
    .replace(/\r\n?/g, "\n")
    .split("\n", MAX_LINES)
    .map((l) => (l.length > MAX_LINE_CHARS ? l.slice(0, MAX_LINE_CHARS) : l).replace(INVISIBLE, ""));
}

/** Arabic/Persian exports use Eastern digits; matching runs on an ASCII copy. */
export function toAsciiDigits(s: string): string {
  return s.replace(/[\u0660-\u0669\u06f0-\u06f9]/g, (d) => {
    const c = d.charCodeAt(0);
    return String(c - (c >= 0x06f0 ? 0x06f0 : 0x0660));
  });
}

// Meridiem covers "PM", "P.M.", "p.m." and the Spanish/Portuguese "p. m."
// (plain, non-breaking or narrow space between the letters), plus Arabic ص/م.
const STAMP_RE =
  /^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})[,\u060c]?\s*(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(?:([APap])\.?\s*[Mm]\.?|([\u0635\u0645]))?/;

/**
 * WhatsApp prints locale-formatted stamps ("18/08/2026, 8:45 PM", "٨:٤٥ ص").
 * Postgres reads those month-first and rejects day>12, which used to fail the
 * whole import batch. We normalise to ISO here and return null when unsure.
 */
export function toIsoTimestamp(raw: string | null, dayFirst: boolean): string | null {
  if (!raw) return null;
  const m = STAMP_RE.exec(toAsciiDigits(raw).trim());
  if (!m) return null;
  const a = Number(m[1]);
  const b = Number(m[2]);
  let year = Number(m[3]);
  let hour = Number(m[4]);
  const minute = Number(m[5]);
  const second = m[6] ? Number(m[6]) : 0;
  const meridiem = m[7]?.toLowerCase() ?? (m[8] === "\u0635" ? "a" : m[8] === "\u0645" ? "p" : null);

  let day = dayFirst ? a : b;
  let month = dayFirst ? b : a;
  // A value above 12 can only be a day, whatever the file-level guess said.
  if (month > 12 && day <= 12) [day, month] = [month, day];
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;

  if (year < 100) year += year >= 70 ? 1900 : 2000;
  if (meridiem === "p" && hour < 12) hour += 12;
  if (meridiem === "a" && hour === 12) hour = 0;
  if (hour > 23 || minute > 59 || second > 59) return null;

  const pad = (n: number, w = 2) => String(n).padStart(w, "0");
  const iso = `${pad(year, 4)}-${pad(month)}-${pad(day)}T${pad(hour)}:${pad(minute)}:${pad(second)}Z`;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return null;
  // Guards against 31/02 style overflow.
  if (parsed.getUTCDate() !== day || parsed.getUTCMonth() + 1 !== month) return null;
  return iso;
}

/** Day-first vs month-first is decided once per file, not per line. */
export function detectDayFirst(lines: string[]): boolean {
  let sawFirstOver12 = 0;
  let sawSecondOver12 = 0;
  for (const line of lines) {
    const m = /(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})[,\u060c\s]/.exec(
      toAsciiDigits(line).replace(/^[\u200e\u200f[]+/, ""),
    );
    if (!m) continue;
    if (Number(m[1]) > 12) sawFirstOver12++;
    if (Number(m[2]) > 12) sawSecondOver12++;
    if (sawFirstOver12 > 2 || sawSecondOver12 > 2) break;
  }
  if (sawSecondOver12 > sawFirstOver12) return false;
  if (sawFirstOver12 > 0) return true;
  return true; // WhatsApp's default in most regions
}

/** WhatsApp boilerplate (encryption notice, group events) across common locales. */
export const SYSTEM_LINE_RE = new RegExp(
  [
    "Messages and calls are end-to-end encrypted",
    "cifrados de extremo a extremo",
    "criptografadas de ponta a ponta",
    "chiffrés de bout en bout",
    "Ende-zu-Ende-verschl",
    "\u0645\u0634\u0641\u0631\u0629 \u0645\u0646 \u0637\u0631\u0641 \u0625\u0644\u0649 \u0637\u0631\u0641",
    "created group",
    "added you",
    "changed the subject",
    "changed this group",
    "cre\u00f3 el grupo",
    "cambi\u00f3 el asunto",
    "te a\u00f1adi\u00f3",
    "criou o grupo",
    "a cr\u00e9\u00e9 le groupe",
  ].join("|"),
);

/** Placeholder attachments, in the locales WhatsApp ships. */
export const MEDIA_OMITTED_RE =
  /omitted|omitid[oa]|omitid[oa]s|sin datos|archivo adjunto|arquivo anexado|m\u00e9dia absent|fichier joint|weggelassen|\u0648\u0633\u0627\u0626\u0637 \u0645\u062d\u0630\u0648\u0641\u0629|\u063a\u064a\u0631 \u0645\u0636\u0645\u0646/i;

export interface ParseResult {
  messages: ParsedMessage[];
  participants: Record<string, number>;
  /** True when the file's dates read day-first (DD/MM), false for MM/DD. */
  dayFirst: boolean;
  /** Message lines dropped because they were media placeholders or empty. */
  skippedMedia: number;
}


/**
 * Parses a raw export into messages plus a per-sender count.
 *
 * `sanitize` lets the server path neutralise prompt-injection markers without
 * pulling a server-only module into the browser bundle.
 */
export function parseCore(text: string, sanitize: (s: string) => string = (s) => s): ParseResult {
  const lines = normaliseTranscript(text);
  const messages: ParsedMessage[] = [];
  const participants: Record<string, number> = {};
  let skippedMedia = 0;

  const dayFirst = detectDayFirst(lines);

  const AMPM = "(?:\\s*(?:[APap]\\.?\\s*[Mm]\\.?|[\\u0635\\u0645]))?";
  const datePatterns = [
    // iOS: [DD/MM/YY(YY), HH:MM(:SS) (AM/PM)] with any separator
    new RegExp(
      `^[\\u200e\\u200f]?\\[(\\d{1,2}[\\/\\.\\-]\\d{1,2}[\\/\\.\\-]\\d{2,4}[,\\u060c]?\\s*\\d{1,2}:\\d{2}(?::\\d{2})?${AMPM})\\]\\s*[-–]?\\s*`,
    ),
    // Android: DD/MM/YY(YY), HH:MM(:SS) (AM/PM) - with any separator
    new RegExp(
      `^[\\u200e\\u200f]?(\\d{1,2}[\\/\\.\\-]\\d{1,2}[\\/\\.\\-]\\d{2,4}[,\\u060c]?\\s*\\d{1,2}:\\d{2}(?::\\d{2})?${AMPM})\\s*[-–]\\s*`,
    ),
  ];

  let currentMessage: ParsedMessage | null = null;

  for (const line of lines) {
    const cleanLine = line.replace(/^[\u200e\u200f]+/g, "").trim();
    if (!cleanLine) continue;

    if (SYSTEM_LINE_RE.test(cleanLine)) continue;

    let matched = false;
    const probe = toAsciiDigits(cleanLine);
    for (const pattern of datePatterns) {
      const dateMatch = probe.match(pattern);
      if (dateMatch) {
        const rest = cleanLine.slice(dateMatch[0].length).replace(/^\u200e+/, "");
        const colonIdx = rest.indexOf(": ");
        if (colonIdx >= 0) {
          if (currentMessage) messages.push(currentMessage);

          // Some exports leave the sender blank for one side of the chat.
          const sender = rest.slice(0, colonIdx).trim() || "You";
          const content = rest.slice(colonIdx + 2).trim();

          if (!content || MEDIA_OMITTED_RE.test(content)) {
            skippedMedia += 1;
            currentMessage = null;
            matched = true;
            break;
          }

          currentMessage = {
            timestamp: toIsoTimestamp(dateMatch[1] ?? null, dayFirst),
            sender,
            content: sanitize(content),
          };

          participants[sender] = (participants[sender] || 0) + 1;
          matched = true;
          break;
        }
      }
    }

    if (!matched && currentMessage) {
      currentMessage.content += "\n" + cleanLine;
    }
  }

  if (currentMessage) messages.push(currentMessage);

  return { messages, participants, dayFirst, skippedMedia };
}
