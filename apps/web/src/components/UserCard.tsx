import type { User } from "../data/account";
import { cn } from "../utils/cn";
import { Avatar } from "./Avatar";

function countTabs(count: number) {
  return count === 1 ? "1 tab" : `${count} tabs`;
}

/**
 * Who the tabs belong to: the logged-in user, or, when logged out, a local
 * user whose tabs are only in this browser.
 */
export function UserCard({
  user,
  cloudCount,
  localCount,
}: {
  user: User | null;
  cloudCount: number;
  localCount: number;
}) {
  return (
    <aside
      className={cn(
        "flex items-center gap-4 p-4",
        "md:w-64 md:shrink-0 md:flex-col md:items-stretch",
        "rounded-md border border-border bg-surface",
      )}
    >
      <Avatar className="w-20 shrink-0 md:w-full" />

      {user ? (
        <div className="flex flex-col gap-1">
          <h2 className="text-lg font-semibold">{user.username}</h2>
          <p className="text-sm">{countTabs(cloudCount)} in your account</p>
          {localCount > 0 && (
            <p className="text-xs text-muted">
              {countTabs(localCount)} on this device
            </p>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-1">
          <h2 className="text-lg font-semibold">Local user</h2>
          <p className="text-sm">{countTabs(localCount)}</p>
          <p className="text-xs text-muted">Stored in this browser</p>
        </div>
      )}
    </aside>
  );
}
