// Someone's public page: their picture, names, and public tabs. Anyone can
// open it, logged in or not. Loaded only when opened (see router.tsx).

import type { ProfileTab } from "@tabber/shared/users";
import {
  Link,
  data,
  isRouteErrorResponse,
  useLoaderData,
  useRouteError,
  useRouteLoaderData,
  type LoaderFunctionArgs,
} from "react-router";
import { Avatar } from "../components/Avatar";
import { SortSelect } from "../components/TabsPageLayout";
import { getProfile } from "../data/account";
import { compareBy } from "../data/tabLists";
import { DEFAULT_TAB_TITLE } from "../data/tabs";
import type { rootLoader } from "../layouts/RootLayout";
import { cn } from "../utils/cn";

/** A profile has no custom order: its owner arranges tabs on My tabs. */
const SORT_LABELS = {
  edited: "Last edited",
  title: "Title A–Z",
  artist: "Artist A–Z",
};
type ProfileSort = keyof typeof SORT_LABELS;

export async function loader({ params, request }: LoaderFunctionArgs) {
  const profile = await getProfile(params["username"] ?? "");
  // Shown by ErrorBoundary below.
  if (!profile) throw data(null, { status: 404 });
  const param = new URL(request.url).searchParams.get("sort");
  const sort: ProfileSort =
    param && param in SORT_LABELS ? (param as ProfileSort) : "edited";
  return { profile, tabs: profile.tabs.toSorted(compareBy[sort]), sort };
}

export function Component() {
  const { profile, tabs, sort } = useLoaderData<typeof loader>();
  const user = useRouteLoaderData<typeof rootLoader>("root")?.user;
  const isOwn = user?.username === profile.username;
  const joined = new Date(profile.createdAt).toLocaleDateString(undefined, {
    month: "long",
    year: "numeric",
  });

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-8 p-4 sm:p-6">
      {/*
        The names start at the top, not the middle: the text block is taller
        with a display name or "Edit profile", and centering it would move
        the name up and down between profiles.
      */}
      <header className="flex items-start gap-6">
        <Avatar src={profile.avatarUrl} className="w-24 sm:w-32" />
        <div className="flex min-w-0 flex-col gap-1 pt-2">
          <h1 className="text-2xl font-bold break-words">
            {profile.displayName ?? profile.username}
          </h1>
          {profile.displayName && (
            <p className="break-words text-muted">@{profile.username}</p>
          )}
          <p className="text-sm text-muted">Joined {joined}</p>
          {isOwn && (
            <Link
              to="/settings"
              className="text-sm text-accent hover:underline"
            >
              Edit profile
            </Link>
          )}
        </div>
      </header>

      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 className="text-xl font-semibold">
            Public tabs
            <span className="ml-1.5 text-base font-normal text-muted">
              <span aria-hidden="true">{tabs.length}</span>
              <span className="sr-only">({tabs.length})</span>
            </span>
          </h2>
          {tabs.length > 1 && <SortSelect value={sort} labels={SORT_LABELS} />}
        </div>
        {tabs.length === 0 ? (
          <p className="text-muted">
            {isOwn
              ? "No public tabs yet. Tabs you make public are listed here."
              : "No public tabs yet."}
          </p>
        ) : (
          <div className="flex flex-wrap gap-4">
            {tabs.map((tab) => (
              <ProfileTabCard key={tab.id} tab={tab} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

/** A public tab. The whole card opens it. */
function ProfileTabCard({ tab }: { tab: ProfileTab }) {
  return (
    <article
      className={cn(
        "relative flex w-full flex-col gap-1 p-4 sm:w-56",
        "rounded-md border border-border bg-surface",
        "transition-colors hover:border-accent hover:bg-hover",
      )}
    >
      <p className="truncate text-sm text-muted">
        {tab.artist || "Unknown artist"}
      </p>
      <h3 className="truncate font-medium">
        {/* The link's box covers the whole card. */}
        <Link
          to={`/tab/${tab.id}`}
          className="after:absolute after:inset-0 after:rounded-md"
        >
          {tab.title || DEFAULT_TAB_TITLE}
        </Link>
      </h3>
      <p className="text-xs text-muted">
        Edited {new Date(tab.updatedAt).toLocaleDateString()}
      </p>
    </article>
  );
}

export function ErrorBoundary() {
  const error = useRouteError();
  const isNotFound = isRouteErrorResponse(error) && error.status === 404;

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-2 p-6">
      <h1 className="text-2xl font-bold">
        {isNotFound ? "User not found" : "Couldn't open this profile"}
      </h1>
      {!isNotFound && (
        <p className="text-muted">The server couldn't be reached.</p>
      )}
      <Link to="/" className="text-accent hover:underline">
        Go home
      </Link>
    </div>
  );
}
