import { Link } from "react-router";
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
      <Avatar
        src={user?.avatarUrl}
        placeholder={user ? "user" : "local"}
        className="w-20 md:w-full"
      />

      {user ? (
        <div className="flex min-w-0 flex-col gap-1">
          <div>
            <h2 className="text-lg font-semibold break-words">
              {user.displayName ?? user.username}
            </h2>
            {user.displayName && (
              <p className="text-sm break-words text-muted">@{user.username}</p>
            )}
          </div>
          <p className="text-sm">{countTabs(cloudCount)} in your account</p>
          {localCount > 0 && (
            <p className="text-xs text-muted">
              {countTabs(localCount)} on this device
            </p>
          )}
          <Link
            to={`/u/${user.username}`}
            className="text-sm text-accent hover:underline"
          >
            View profile
          </Link>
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
