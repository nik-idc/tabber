// Data shapes shared by every data source (the browser now, the server in
// Phase 1).

/**
 * What lists and cards need to know about a tab. The score itself is stored
 * separately, so listing tabs doesn't load every score.
 */
export type TabSummary = {
  id: string;
  title: string;
  artist: string;
  /**
   * Where the tab goes in your custom order: lower comes first. Only the order
   * matters, not the numbers themselves, so a moved tab can take any number
   * between its new neighbors'. See `moveTab`.
   */
  position: number;
  /** ISO date and time. */
  createdAt: string;
  /** ISO date and time. */
  updatedAt: string;
};

/** The fields of a tab that can be edited directly. Omitted fields stay. */
export type TabChanges = Partial<Pick<TabSummary, "title" | "artist">>;

/** The ways a tab list can be sorted. */
export const TAB_SORTS = ["custom", "edited", "title", "artist"] as const;
export type TabSort = (typeof TAB_SORTS)[number];
