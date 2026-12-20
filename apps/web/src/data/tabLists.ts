// Sorting and searching a list of tabs, the same way wherever the tabs are
// stored.
import { getQueryWords, normalizeText } from "../utils/searchText";
import type { TabSort, TabSummary, TrashSort, TrashedTab } from "./types";

/** The fields that sorting and searching look at. */
type ListedTab = Pick<
  TabSummary,
  "title" | "artist" | "position" | "updatedAt"
>;

type Named = Pick<ListedTab, "title" | "artist">;

/**
 * How each sort orders two tabs. Negative means `a` comes first. Each one
 * asks only for the fields it reads, so lists without a custom order, like a
 * profile's, can use the others. `satisfies` still checks that every sort
 * is there.
 */
export const compareBy = {
  custom: (a: Pick<ListedTab, "position">, b: Pick<ListedTab, "position">) =>
    a.position - b.position,
  edited: (a: Pick<ListedTab, "updatedAt">, b: Pick<ListedTab, "updatedAt">) =>
    b.updatedAt.localeCompare(a.updatedAt),
  title: (a: Named, b: Named) => a.title.localeCompare(b.title),
  // Tabs without an artist go last. Same artist: by title.
  artist: (a: Named, b: Named) =>
    Number(a.artist === "") - Number(b.artist === "") ||
    a.artist.localeCompare(b.artist) ||
    a.title.localeCompare(b.title),
} satisfies Record<TabSort, (a: ListedTab, b: ListedTab) => number>;

/** How each trash sort orders two tabs. Negative means `a` comes first. */
export const compareTrashBy: Record<
  TrashSort,
  (a: TrashedTab, b: TrashedTab) => number
> = {
  deleted: (a, b) => b.deletedAt.localeCompare(a.deletedAt),
  title: compareBy.title,
};

/**
 * Returns the tabs whose title or artist contains every word of `query`.
 * Case and accents don't matter: "beyonce halo" finds "Halo" by "Beyoncé".
 * An empty query finds nothing.
 *
 * Best matches come first (see `searchRank`), then by title.
 */
export function filterBySearch<T extends ListedTab>(
  tabs: T[],
  query: string,
): T[] {
  const words = getQueryWords(query);
  if (words.length === 0) {
    return [];
  }
  const ranked = [...tabs]
    .sort(compareBy.title)
    .map((tab) => ({ tab, rank: searchRank(tab, words) }))
    .filter((result) => result.rank !== undefined);
  // `sort` is stable, so tabs with the same rank stay sorted by title.
  ranked.sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0));
  return ranked.map((result) => result.tab);
}

/**
 * How well a tab matches the query's words. Lower is better; undefined
 * means no match.
 * - 0: the title starts with the query ("enter s" for "Enter Sandman").
 * - 1: every word starts a word of the title or artist ("sand" for
 *   "Enter Sandman").
 * - 2: every word is somewhere in the title or artist ("andma").
 */
function searchRank(tab: ListedTab, words: string[]) {
  const text = normalizeText(`${tab.title} ${tab.artist}`);
  if (!words.every((word) => text.includes(word))) {
    return undefined;
  }
  if (normalizeText(tab.title).startsWith(words.join(" "))) {
    return 0;
  }
  // Anything but letters and digits separates words, so "dc" starts a word
  // of "AC/DC".
  const textWords = text.split(/[^\p{L}\p{N}]+/u);
  if (words.every((word) => textWords.some((w) => w.startsWith(word)))) {
    return 1;
  }
  return 2;
}
