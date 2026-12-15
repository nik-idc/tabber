// The only tab data module that pages import. Today every call goes to the
// browser's storage (`local/`). In Phase 1, calls for logged-in users go to
// the server instead, and this file picks which one to use. Pages don't change.
//
// The server version must keep one promise of the local one: `saveScore`
// calls are applied in the order they're made (see `local/tabs.ts`).

export { TAB_SORTS } from "./types";
export type { TabChanges, TabSort, TabSummary } from "./types";
export {
  DEFAULT_TAB_TITLE,
  createTab,
  deleteTab,
  getScore,
  listTabs,
  moveTab,
  saveScore,
  searchTabs,
  updateTab,
} from "./local/tabs";
