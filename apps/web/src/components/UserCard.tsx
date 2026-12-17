import { Avatar } from "./Avatar";
import { cn } from "../utils/cn";

export function UserCard({ tabCount }: { tabCount: number }) {
  return (
    <aside
      className={cn(
        "flex items-center gap-4 p-4",
        "md:w-64 md:shrink-0 md:flex-col md:items-stretch",
        "rounded-md border border-border bg-surface",
      )}
    >
      <Avatar className="w-20 shrink-0 md:w-full" />

      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-semibold">Local user</h2>
        <p className="text-sm">
          {tabCount === 1 ? "1 tab" : `${tabCount} tabs`}
        </p>
        <p className="text-xs text-muted">Stored in this browser</p>
      </div>
    </aside>
  );
}
