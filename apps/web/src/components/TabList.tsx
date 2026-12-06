import { Accessibility } from "@dnd-kit/dom";
import {
  DragDropProvider,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from "@dnd-kit/react";
import { isSortable } from "@dnd-kit/react/sortable";
import type { TabSummary } from "../data/tabs";
import { TabCard } from "./TabCard";

type TabListProps = {
  tabs: TabSummary[];
  /** Whether tabs can be dragged into a new order. */
  canReorder: boolean;
  /** Called when a tab is dropped at a new place. */
  onMove: (id: string, toIndex: number) => void;
};

/**
 * What screen readers say during a drag. dnd-kit's defaults read out item IDs,
 * which here are long random strings, so these use the tab titles instead.
 * Each card passes its title to dnd-kit as `data` (see `TabCard`).
 */
const announcements = {
  dragstart: ({ operation: { source } }: DragStartEvent) =>
    source ? `Picked up ${titleOf(source)}.` : undefined,
  dragover: ({ operation: { source } }: DragOverEvent) =>
    source && isSortable(source)
      ? `${titleOf(source)} is now at position ${source.index + 1}.`
      : undefined,
  dragend: ({ operation: { source }, canceled }: DragEndEvent) => {
    if (!source) return undefined;
    return canceled
      ? `Cancelled moving ${titleOf(source)}.`
      : `Dropped ${titleOf(source)}.`;
  },
};

function titleOf(source: { data: Record<string, unknown> }) {
  return String(source.data.title);
}

/** Tab cards that can be dragged into a new order with the mouse or keyboard. */
export function TabList({ tabs, canReorder, onMove }: TabListProps) {
  function handleDragEnd({ operation: { source }, canceled }: DragEndEvent) {
    // During a drag, dnd-kit already moves the cards on the page. Here we only
    // save the new order. `initialIndex` is where the tab started; `index` is
    // where it was dropped.
    if (canceled || !source || !isSortable(source)) return;
    if (source.index !== source.initialIndex) {
      onMove(String(source.id), source.index);
    }
  }

  return (
    // Runs the drags. `plugins` starts from dnd-kit's defaults and swaps in
    // our announcements.
    <DragDropProvider
      onDragEnd={handleDragEnd}
      plugins={(defaults) => [
        ...defaults,
        Accessibility.configure({ announcements }),
      ]}
    >
      <div className="flex flex-wrap gap-4">
        {tabs.map((tab, index) => (
          <TabCard
            key={tab.id}
            tab={tab}
            index={index}
            canReorder={canReorder}
          />
        ))}
      </div>
    </DragDropProvider>
  );
}
