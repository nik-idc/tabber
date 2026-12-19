import { useSortable } from "@dnd-kit/react/sortable";
import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Link, useFetcher } from "react-router";
import gripIconUrl from "../assets/grip.svg";
import { DEFAULT_TAB_TITLE, type TabSummary } from "../data/tabs";
import { cn } from "../utils/cn";
import { Confirm } from "./Confirm";
import { Icon } from "./Icon";
import { InlineInput } from "./InlineInput";

const VISIBILITY_LABELS = { unlisted: "Unlisted", public: "Public" };

type TabCardProps = {
  tab: TabSummary;
  /** The card's place in the list. dnd-kit needs it to sort. */
  index: number;
  /** Shows the handle for dragging the card. Must be inside a `TabList`. */
  canReorder: boolean;
};

export function TabCard({ tab, index, canReorder }: TabCardProps) {
  // Registers the card with the TabList's drag and drop. `ref` goes on the
  // card, `handleRef` on the part you grab. `data` is extra information that
  // dnd-kit hands back during a drag; TabList uses the title for screen
  // reader announcements.
  const { ref, handleRef, isDragging } = useSortable({
    id: tab.id,
    index,
    disabled: !canReorder,
    data: { title: tab.title },
  });

  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const deleteButtonRef = useRef<HTMLButtonElement>(null);
  // A fetcher submits to the route's action without navigating away. Each
  // card gets its own, so cards don't interfere with each other.
  const fetcher = useFetcher();

  function update(field: "title" | "artist", value: string) {
    void fetcher.submit(
      { intent: "update", id: tab.id, storage: tab.storage, [field]: value },
      { method: "post" },
    );
  }

  function cancelDelete() {
    // flushSync applies the state change right away, so the Delete button is
    // usable again before we move focus back to it.
    flushSync(() => setIsConfirmingDelete(false));
    deleteButtonRef.current?.focus();
  }

  return (
    <article
      ref={ref}
      className={cn(
        "relative w-full rounded-md border border-border bg-surface",
        "transition-colors hover:border-accent hover:bg-hover sm:w-56",
        isDragging && "z-10 shadow-lg",
      )}
    >
      {/*
        `inert` makes the content unclickable and skipped by the Tab key while
        the delete prompt covers it.
      */}
      <div inert={isConfirmingDelete} className="flex flex-col gap-1 p-4">
        {/*
          Covers the whole card, so a click anywhere opens the tab. Inputs and
          buttons are `relative`, which puts them on top of the link.
        */}
        <Link
          to={`/tab/${tab.id}`}
          aria-label={`Open ${tab.title}`}
          className="absolute inset-0 rounded-md"
        />
        <div className="flex items-start gap-1">
          <InlineInput
            value={tab.artist}
            onCommit={(value) => update("artist", value)}
            label="Artist"
            placeholder="Unknown artist"
            className="relative flex-1 text-sm text-muted"
          />
          {/*
            Always rendered, so the card keeps its height in every sort.
            `invisible` hides it (also from the Tab key and screen readers)
            while keeping its space.
          */}
          <button
            ref={handleRef}
            type="button"
            aria-label={`Move ${tab.title}`}
            className={cn(
              "relative -mt-1 -mr-2 rounded-sm p-1 text-muted",
              "transition-colors hover:bg-surface-alt hover:text-fg",
              "cursor-grab active:cursor-grabbing",
              // Stops touchscreens from scrolling the page when a drag starts
              // on the handle.
              "touch-none",
              !canReorder && "invisible",
            )}
          >
            <Icon src={gripIconUrl} className="size-4" />
          </button>
        </div>
        <InlineInput
          value={tab.title}
          onCommit={(value) => update("title", value)}
          label="Title"
          fallback={DEFAULT_TAB_TITLE}
          className="relative font-medium"
        />
        <p className="text-xs text-muted">
          Edited {new Date(tab.updatedAt).toLocaleDateString()}
          {/* Account tabs can be shared; say when one is. */}
          {tab.storage === "cloud" && tab.visibility !== "private" && (
            <> · {VISIBILITY_LABELS[tab.visibility]}</>
          )}
        </p>

        <div className="mt-2 flex justify-end">
          <button
            ref={deleteButtonRef}
            type="button"
            onClick={() => setIsConfirmingDelete(true)}
            className={cn(
              "relative rounded-md px-2 py-1 text-sm text-danger",
              "transition-colors hover:bg-surface-alt",
            )}
          >
            Delete
          </button>
        </div>
      </div>

      {isConfirmingDelete && (
        <Confirm
          message={`Delete tab "${tab.title}"?`}
          danger
          onYes={() =>
            void fetcher.submit(
              { intent: "delete", id: tab.id, storage: tab.storage },
              { method: "post" },
            )
          }
          onNo={cancelDelete}
          className="absolute inset-0 rounded-md bg-inherit p-4"
        />
      )}
    </article>
  );
}
