// Text matching for search, shared by the data layer (which tabs match) and
// the UI (which part of a title to show in bold).

/**
 * Text in a form that compares without case or accents: "Beyoncé" becomes
 * "beyonce".
 */
export function normalizeText(text: string) {
  // "NFD" splits "é" into "e" plus a separate accent mark, which the
  // pattern then removes. \p{Diacritic} matches any such mark.
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
}

/**
 * The words of a search query, normalized: "  Enter  SANDMAN " gives
 * ["enter", "sandman"].
 */
export function getQueryWords(query: string) {
  return normalizeText(query).split(/\s+/).filter(Boolean);
}

/**
 * Where the query's words appear in `text`, as [start, end) ranges of the
 * original text, sorted and merged. Case and accents don't matter.
 *
 * matchRanges("Enter Sandman", "sand ent") gives [[0, 3], [6, 10]]: "Ent"
 * and "Sand". Get each part with `text.slice(start, end)`.
 */
export function matchRanges(text: string, query: string) {
  // Normalize one character at a time, remembering which original character
  // each normalized one came from. Normalizing can change the length: a
  // Korean syllable such as "한" splits into three letters, and an accent
  // stored as its own character disappears. So positions in the normalized
  // text don't line up with the original ones.
  let normalized = "";
  const starts: number[] = [];
  const ends: number[] = [];
  let index = 0;
  for (const char of text) {
    for (const normalizedChar of normalizeText(char)) {
      normalized += normalizedChar;
      starts.push(index);
      ends.push(index + char.length);
    }
    index += char.length;
  }

  const ranges: [number, number][] = [];
  for (const word of getQueryWords(query)) {
    let at = normalized.indexOf(word);
    while (at !== -1) {
      ranges.push([starts[at] ?? 0, ends[at + word.length - 1] ?? index]);
      at = normalized.indexOf(word, at + word.length);
    }
  }

  // Overlapping ranges ("en" and "enter") become one.
  ranges.sort((a, b) => a[0] - b[0]);
  const merged: [number, number][] = [];
  for (const range of ranges) {
    const last = merged.at(-1);
    if (last && range[0] <= last[1]) {
      last[1] = Math.max(last[1], range[1]);
    } else {
      merged.push(range);
    }
  }
  return merged;
}
