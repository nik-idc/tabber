// The frame shared by My tabs and Trash: the two page titles, a row of
// buttons, the account/device tabs, and the user card. Both pages use it, so
// switching between them only changes the list, like switching tabs.

import type { ReactNode } from "react";
import { Link, useRouteLoaderData, useSearchParams } from "react-router";
import type { TabStorage } from "../data/tabs";
import type { rootLoader } from "../layouts/RootLayout";
import { cn } from "../utils/cn";
import { TabStrip } from "./TabStrip";
import { UserCard } from "./UserCard";

/** The look of the page's bordered buttons, such as Import. */
export const PAGE_BUTTON_CLASS = cn(
  "rounded-md border border-border px-3 py-1.5 font-medium",
  "cursor-pointer transition-colors hover:bg-surface",
);

/** The look of the page's main button, such as New tab. */
export const PRIMARY_BUTTON_CLASS = cn(
  // The invisible border makes it as tall as the bordered buttons.
  "rounded-md border border-transparent bg-accent px-3 py-1.5",
  "cursor-pointer font-medium text-page",
  "transition-opacity hover:opacity-90 disabled:opacity-50",
);

type ListKey = "account" | "device";

/**
 * Which list shows while logged in: the account's or this browser's. In the
 * URL (`?list=device`), like the sort, and kept when switching pages.
 */
function useSelectedList() {
  const [searchParams, setSearchParams] = useSearchParams();
  const list: ListKey =
    searchParams.get("list") === "device" ? "device" : "account";
  function setList(key: ListKey) {
    // `replace` swaps the history entry, so Back doesn't step through every
    // list you looked at.
    setSearchParams(
      (params) => {
        params.set("list", key);
        return params;
      },
      { replace: true },
    );
  }
  return [list, setList] as const;
}

/**
 * Where the tabs on screen are stored. Logged out, or without local tabs,
 * there's only one list to show.
 */
export function useShownStorage(
  cloud: unknown[] | null,
  local: unknown[],
): TabStorage {
  const [list] = useSelectedList();
  if (!cloud) return "local";
  if (local.length === 0) return "cloud";
  return list === "account" ? "cloud" : "local";
}

export function TabsPageLayout({
  page,
  trashCount,
  cloudCount,
  localCount,
  actions,
  children,
}: {
  page: "tabs" | "trash";
  trashCount: number;
  /** For the user card: the tabs not in the trash. */
  cloudCount: number;
  localCount: number;
  /** The row of buttons across from the titles. */
  actions: ReactNode;
  children: ReactNode;
}) {
  // The layout's loader data: who's logged in. "root" is its route id.
  const user = useRouteLoaderData<typeof rootLoader>("root")?.user ?? null;
  const [list] = useSelectedList();
  // Switching pages keeps the list you're looking at.
  const search = list === "device" ? "?list=device" : "";

  return (
    // On narrow screens, the user card goes below the tabs.
    <div
      className={cn(
        "mx-auto flex max-w-6xl flex-col gap-8 p-4 sm:p-6",
        "md:flex-row md:items-start md:justify-between",
      )}
    >
      <section className="flex flex-1 flex-col gap-4">
        {/* `flex-wrap` moves what doesn't fit to the next line. */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-baseline gap-6">
            <PageTitle to={`/me${search}`} isCurrent={page === "tabs"}>
              My tabs
            </PageTitle>
            <PageTitle to={`/trash${search}`} isCurrent={page === "trash"}>
              Trash
              {trashCount > 0 && (
                // Shown as a small "2", read as "Trash (2)". One hidden
                // piece of text: browsers add spaces between several.
                <span className="ml-1.5 text-base font-normal text-muted">
                  <span aria-hidden="true">{trashCount}</span>
                  <span className="sr-only">({trashCount})</span>
                </span>
              )}
            </PageTitle>
          </div>
          {/*
            `min-h-9.5`: as tall as a button (38px), even when the row has
            only the sort picker, so the titles don't move between pages.
          */}
          <div className="flex min-h-9.5 flex-wrap items-center gap-4">
            {actions}
          </div>
        </div>
        {children}
      </section>

      <UserCard user={user} cloudCount={cloudCount} localCount={localCount} />
    </div>
  );
}

const TITLE_CLASS = "text-2xl font-bold";

/**
 * One of the two titles. The current page's is its heading, the other one a
 * link to that page, muted like an unselected tab.
 */
function PageTitle({
  to,
  isCurrent,
  children,
}: {
  to: string;
  isCurrent: boolean;
  children: ReactNode;
}) {
  if (isCurrent) return <h1 className={TITLE_CLASS}>{children}</h1>;
  return (
    <Link
      to={to}
      className={cn(TITLE_CLASS, "text-muted transition-colors hover:text-fg")}
    >
      {children}
    </Link>
  );
}

/** A sort picker that keeps the sort in the URL (`?sort=title`). */
export function SortSelect<S extends string>({
  value,
  labels,
}: {
  value: S;
  /** Each sort and its label, in the order they're listed. */
  labels: Record<S, string>;
}) {
  const [, setSearchParams] = useSearchParams();
  return (
    <label className="flex items-center gap-2 text-sm text-muted">
      Sort by
      <select
        value={value}
        // Changing the URL's `?sort=` reruns the loader. `replace` swaps the
        // history entry, so Back doesn't step through every sort you tried.
        onChange={(event) =>
          setSearchParams(
            (params) => {
              params.set("sort", event.target.value);
              return params;
            },
            { replace: true },
          )
        }
        className={cn(
          "rounded-md border border-border bg-surface px-2 py-1.5",
          // As tall as the buttons next to it. Without it, Firefox makes it
          // 2px shorter.
          "h-9.5 text-base text-fg",
        )}
      >
        {(Object.keys(labels) as S[]).map((option) => (
          <option key={option} value={option}>
            {labels[option]}
          </option>
        ))}
      </select>
    </label>
  );
}

const DESCRIPTIONS: Record<ListKey, string> = {
  account: "Saved in your account, on every device you log in on.",
  device: "Only in this browser, not in your account.",
};

/**
 * The account's list and this browser's, with tabs to switch between them.
 * The tabs only show when both lists have something; otherwise there's one
 * list. `render` draws a list; `description` is set when the tabs show.
 */
export function StorageLists<T>({
  local,
  cloud,
  cloudError,
  render,
}: {
  local: T[];
  cloud: T[] | null;
  cloudError?: string;
  render: (tabs: T[], storage: TabStorage, description?: string) => ReactNode;
}) {
  const [list, setList] = useSelectedList();

  if (cloud && local.length > 0) {
    return (
      <TabStrip
        label="Where the tabs are stored"
        items={[
          { key: "account", label: `In your account (${cloud.length})` },
          { key: "device", label: `On this device (${local.length})` },
        ]}
        selected={list}
        onSelect={setList}
      >
        {/*
          Both lists have a line of text above them, so the cards don't jump
          up or down when switching.
        */}
        {list === "account"
          ? render(cloud, "cloud", DESCRIPTIONS.account)
          : render(local, "local", DESCRIPTIONS.device)}
      </TabStrip>
    );
  }
  if (cloud) return render(cloud, "cloud");
  return (
    <>
      {cloudError && (
        <p role="alert" className="text-danger">
          Couldn't load your account's tabs: {cloudError} Only the tabs on this
          device are shown.
        </p>
      )}
      {render(local, "local")}
    </>
  );
}
