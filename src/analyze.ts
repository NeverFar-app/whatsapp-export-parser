/**
 * Browser-only WhatsApp chat statistics.
 *
 * Every function here is pure and runs in the visitor's tab. Nothing in this
 * module performs network I/O — that guarantee is the whole point of the
 * /whatsapp-analyzer page.
 */

import type { ParsedMessage } from "./index";

export interface PersonStats {
  name: string;
  messages: number;
  words: number;
  characters: number;
  avgWords: number;
  emoji: number;
  questions: number;
  media: number;
  conversationsStarted: number;
  /** Median reply delay in minutes, when timestamps allow it. */
  medianReplyMinutes: number | null;
  longestMessage: number;
  share: number;
}

export interface ChatStats {
  totalMessages: number;
  totalWords: number;
  participants: PersonStats[];
  firstDate: string | null;
  lastDate: string | null;
  daysCovered: number;
  activeDays: number;
  busiestDay: { date: string; count: number } | null;
  byHour: number[];
  byWeekday: number[];
  byMonth: Array<{ month: string; count: number }>;
  topEmoji: Array<{ emoji: string; count: number }>;
  topWords: Array<{ word: string; count: number }>;
  longestSilenceDays: number | null;
  longestStreakDays: number;
}

// Matches most pictographic emoji without needing the full Unicode tables.
const EMOJI_RE =
  /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{1F000}-\u{1F2FF}\u{FE0F}\u{2764}]/gu;

const MEDIA_RE = /omitted|omitid|sin datos|archivo adjunto|arquivo anexado|fichier joint|weggelassen|\u0648\u0633\u0627\u0626\u0637/i;

// Function words we never want in a "most used words" list, across the
// languages Neverfar sees most.
const STOP_WORDS = new Set(
  (
    "the a an and or but if so of to in on at for with is are was were be been am do does did i you he she it we they me him her them my your his its our their this that these those not no yes ok okay just what when where who how why can will would should could have has had here there from about out up down all any some more most very too also than then now still even much many " +
    "de la el los las un una y o pero que en para con por es son fue no si lo se su mi te me al del como cuando donde " +
    "\u0641\u064a \u0645\u0646 \u0639\u0644\u0649 \u0627\u0644\u0649 \u0627\u0646 \u0627\u0646\u0627 \u0627\u0646\u062a \u0647\u0648 \u0647\u064a \u0645\u0627 \u0644\u0627 \u0646\u0639\u0645 \u064a\u0627 \u0648 \u0623\u0648 \u0647\u0630\u0627 \u0647\u0630\u0647 \u0643\u0644 \u0628\u0633 \u0645\u0639 \u0639\u0646 \u0627\u0644\u064a \u0627\u0644\u0644\u064a"
  ).split(/\s+/),
);

function median(values: number[]): number | null {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

function dayKey(iso: string): string {
  return iso.slice(0, 10);
}

export function analyzeChat(messages: ParsedMessage[]): ChatStats {
  const people = new Map<string, PersonStats>();
  const replyDelays = new Map<string, number[]>();
  const byHour = new Array(24).fill(0);
  const byWeekday = new Array(7).fill(0);
  const monthCounts = new Map<string, number>();
  const dayCounts = new Map<string, number>();
  const emojiCounts = new Map<string, number>();
  const wordCounts = new Map<string, number>();

  let totalWords = 0;
  let firstTs: number | null = null;
  let lastTs: number | null = null;
  let prev: { sender: string; time: number | null } | null = null;

  const ensure = (name: string): PersonStats => {
    let p = people.get(name);
    if (!p) {
      p = {
        name,
        messages: 0,
        words: 0,
        characters: 0,
        avgWords: 0,
        emoji: 0,
        questions: 0,
        media: 0,
        conversationsStarted: 0,
        medianReplyMinutes: null,
        longestMessage: 0,
        share: 0,
      };
      people.set(name, p);
    }
    return p;
  };

  for (const m of messages) {
    const p = ensure(m.sender);
    const words = m.content.trim().split(/\s+/).filter(Boolean);

    p.messages += 1;
    p.words += words.length;
    p.characters += m.content.length;
    p.longestMessage = Math.max(p.longestMessage, m.content.length);
    if (m.content.includes("?") || m.content.includes("\u061f")) p.questions += 1;
    if (MEDIA_RE.test(m.content)) p.media += 1;
    totalWords += words.length;

    const emoji = m.content.match(EMOJI_RE);
    if (emoji) {
      p.emoji += emoji.length;
      for (const e of emoji) emojiCounts.set(e, (emojiCounts.get(e) ?? 0) + 1);
    }

    for (const raw of words) {
      const w = raw.toLowerCase().replace(/[^\p{L}\p{N}']/gu, "");
      if (w.length < 3 || STOP_WORDS.has(w)) continue;
      wordCounts.set(w, (wordCounts.get(w) ?? 0) + 1);
    }

    const time = m.timestamp ? Date.parse(m.timestamp) : NaN;
    if (!Number.isNaN(time)) {
      const d = new Date(time);
      byHour[d.getUTCHours()] += 1;
      byWeekday[d.getUTCDay()] += 1;
      const month = m.timestamp!.slice(0, 7);
      monthCounts.set(month, (monthCounts.get(month) ?? 0) + 1);
      const day = dayKey(m.timestamp!);
      dayCounts.set(day, (dayCounts.get(day) ?? 0) + 1);
      firstTs = firstTs === null ? time : Math.min(firstTs, time);
      lastTs = lastTs === null ? time : Math.max(lastTs, time);
    }

    const t = Number.isNaN(time) ? null : time;
    if (prev && prev.sender !== m.sender && prev.time !== null && t !== null) {
      const gapMin = (t - prev.time) / 60000;
      // A gap over 6h reads as a new conversation, not a reply.
      if (gapMin >= 0 && gapMin <= 360) {
        const list = replyDelays.get(m.sender) ?? [];
        list.push(gapMin);
        replyDelays.set(m.sender, list);
      } else if (gapMin > 360) {
        p.conversationsStarted += 1;
      }
    } else if (!prev) {
      p.conversationsStarted += 1;
    }

    prev = { sender: m.sender, time: t };
  }

  const participants = [...people.values()].map((p) => ({
    ...p,
    avgWords: p.messages ? Math.round((p.words / p.messages) * 10) / 10 : 0,
    share: messages.length ? Math.round((p.messages / messages.length) * 1000) / 10 : 0,
    medianReplyMinutes: (() => {
      const v = median(replyDelays.get(p.name) ?? []);
      return v === null ? null : Math.round(v * 10) / 10;
    })(),
  }));
  participants.sort((a, b) => b.messages - a.messages);

  const sortedDays = [...dayCounts.keys()].sort();
  let longestStreak = sortedDays.length ? 1 : 0;
  let streak = longestStreak;
  let longestSilence: number | null = null;
  for (let i = 1; i < sortedDays.length; i++) {
    const gap = Math.round(
      (Date.parse(sortedDays[i]!) - Date.parse(sortedDays[i - 1]!)) / 86_400_000,
    );
    if (gap === 1) {
      streak += 1;
      longestStreak = Math.max(longestStreak, streak);
    } else {
      streak = 1;
      longestSilence = Math.max(longestSilence ?? 0, gap - 1);
    }
  }

  let busiestDay: ChatStats["busiestDay"] = null;
  for (const [date, count] of dayCounts) {
    if (!busiestDay || count > busiestDay.count) busiestDay = { date, count };
  }

  const top = <T,>(map: Map<string, number>, n: number, key: "emoji" | "word") =>
    [...map.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, n)
      .map(([k, count]) => ({ [key]: k, count })) as T[];

  return {
    totalMessages: messages.length,
    totalWords,
    participants,
    firstDate: firstTs === null ? null : new Date(firstTs).toISOString().slice(0, 10),
    lastDate: lastTs === null ? null : new Date(lastTs).toISOString().slice(0, 10),
    daysCovered:
      firstTs === null || lastTs === null
        ? 0
        : Math.max(1, Math.round((lastTs - firstTs) / 86_400_000) + 1),
    activeDays: dayCounts.size,
    busiestDay,
    byHour,
    byWeekday,
    byMonth: [...monthCounts.entries()]
      .sort((a, b) => (a[0] < b[0] ? -1 : 1))
      .map(([month, count]) => ({ month, count })),
    topEmoji: top<{ emoji: string; count: number }>(emojiCounts, 10, "emoji"),
    topWords: top<{ word: string; count: number }>(wordCounts, 15, "word"),
    longestSilenceDays: longestSilence,
    longestStreakDays: longestStreak,
  };
}
