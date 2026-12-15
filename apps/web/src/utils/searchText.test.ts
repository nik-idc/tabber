import { describe, expect, it } from "vitest";
import { normalizeText, matchRanges, getQueryWords } from "./searchText";

describe("normalizeText", () => {
  it("ignores case and accents", () => {
    expect(normalizeText("Beyoncé")).toBe("beyonce");
    expect(normalizeText("MOTÖRHEAD")).toBe("motorhead");
  });
});

describe("getQueryWords", () => {
  it("splits on any whitespace and drops empty words", () => {
    expect(getQueryWords("  Enter \t SANDMAN ")).toEqual(["enter", "sandman"]);
    expect(getQueryWords("   ")).toEqual([]);
  });
});

describe("matchRanges", () => {
  it("finds every word, in the original text's positions", () => {
    expect(matchRanges("Enter Sandman", "sand ent")).toEqual([
      [0, 3],
      [6, 10],
    ]);
  });

  it("matches across accents and keeps the accented letters", () => {
    const text = "Beyoncé";
    const [[start, end]] = matchRanges(text, "once") as [[number, number]];
    expect(text.slice(start, end)).toBe("oncé");
  });

  it("handles accents stored as separate characters", () => {
    // "e" followed by a combining acute accent: two characters.
    const text = "Beyoncé Halo";
    expect(matchRanges(text, "halo")).toEqual([[9, 13]]);
  });

  it("merges overlapping matches", () => {
    expect(matchRanges("Enter", "en enter")).toEqual([[0, 5]]);
  });

  it("returns nothing for an empty query", () => {
    expect(matchRanges("Enter Sandman", " ")).toEqual([]);
  });
});
