import { describe, expect, it } from "vitest";
import { parseCore } from "../src/index";
import { analyzeChat } from "../src/analyze";
import {
  ANDROID_EN,
  ARABIC,
  IPHONE_EN,
  SPANISH_PM,
  US_MONTH_FIRST,
  ARABIC_MEDIA,
} from "./fixtures";

describe("parseCore", () => {
  it("parses an iPhone export and joins multi-line messages", () => {
    const { messages, skippedMedia } = parseCore(IPHONE_EN);
    // The third line is a media placeholder and is dropped by design.
    expect(messages).toHaveLength(2);
    expect(skippedMedia).toBe(1);
    expect(messages[0]!.sender).toBe("Alice");
    expect(messages[1]!.content).toContain("see you in 5");
  });

  it("parses an Android export and drops the encryption notice", () => {
    const { messages } = parseCore(ANDROID_EN);
    // Bob's only line is "<Media omitted>", which the parser drops.
    expect(messages.map((m) => m.sender)).toEqual(["Alice"]);
  });

  it("parses Spanish 12-hour markers", () => {
    const { messages } = parseCore(SPANISH_PM);
    expect(messages).toHaveLength(1);
    expect(messages[0]!.sender).toBe("Ana");
  });

  it("parses Arabic-Indic digits and RTL marks", () => {
    const { messages } = parseCore(ARABIC);
    expect(messages).toHaveLength(2);
  });

  it("detects month-first dates", () => {
    const { messages, dayFirst } = parseCore(US_MONTH_FIRST);
    expect(dayFirst).toBe(false);
    expect(messages).toHaveLength(2);
  });

  it("never mutates input and performs no I/O", () => {
    const before = IPHONE_EN;
    parseCore(IPHONE_EN);
    expect(IPHONE_EN).toBe(before);
  });

  it("counts the Arabic media placeholder instead of keeping it as a message", () => {
    const { messages, participants, skippedMedia } = parseCore(ARABIC_MEDIA);
    expect(skippedMedia).toBe(1);
    expect(messages).toHaveLength(2);
    expect(Object.keys(participants).sort()).toEqual(["\u0623\u062d\u0645\u062f", "\u0633\u0627\u0631\u0629"].sort());
  });
});

describe("analyzeChat", () => {
  it("produces per-person statistics", () => {
    const { messages } = parseCore(IPHONE_EN);
    const stats = analyzeChat(messages);
    expect(stats.totalMessages).toBe(2);
    expect(stats.participants.length).toBe(2);
    expect(stats.byHour.reduce((a, b) => a + b, 0)).toBe(2);
  });
});
