# Tabber roadmap

This file lists everything Tabber should do, split into phases and steps. When
you feel lost, come back here: find the current step, ignore the rest.

- **Phases** are big chunks of work. Each phase ends with something usable.
- **Steps** are the pieces of a phase, done in order. Each step lists what
  "done" means.

Only the current phase is planned in detail. Later phases are rough on
purpose and get detailed when we reach them.

Tech decisions live in [SPEC.md](SPEC.md).

## Phase 0: Local app

**Result:** a working tab editor on the internet. No accounts, no server. Tabs
are saved in the browser, so they survive reloads but stay on one device.

### 0.1: My tabs page

- Store tabs in the browser (IndexedDB): create, list, rename, delete.
- Drag tabs into your own order, with the mouse or the keyboard.
- Sort by custom order, last edited, title, or artist. The sort is in the URL
  (`/me?sort=title`).
- Page at `/me` that lists your tabs as cards, with "Local user" as the user
  info.
- All data access goes through one module (`apps/web/src/data/`). Pages never touch
  IndexedDB directly. In Phase 1, the same functions start calling the server
  for logged-in users, and the pages don't change.

**Done when:** you can create a few tabs, reload the page, and still see them;
you can rename, delete, and reorder them; and the order survives a reload.

### 0.2: Tab page

- Page at `/tab/:tabId`, opened by clicking a tab card.
- The TabUI editor, mounted and cleaned up correctly.
- Autosave to IndexedDB, with a "Saved" or "Saving…" indicator.
- Title and artist are edited in TabUI's score panel. Autosave copies them to
  the tab's summary, so My tabs shows them.
- Import and export: TabUI files (`.tabui.json`) and MusicXML. Importing
  copies the file into the browser's storage; exporting downloads a copy.
  Editing the original file in place is for the desktop app.
- A "not found" message for a tab ID that doesn't exist.
- Sound samples from FluidR3 (TabUI's demo default), with credits. Its MIT
  license requires them.

**Done when:** you can open a tab, edit it, reload, and find your changes;
and a file exported from Tabber imports back unchanged.

### 0.3: Settings page

- Page at `/settings`.
- Mode: light, dark, or follow the system.
- Theme presets: pick one light theme and one dark theme, shown as cards in
  each theme's colors. The mode decides which one shows. Applies to both
  Tabber and TabUI.
- Settings are remembered across reloads.
- Later: a theme builder for custom themes.

**Done when:** switching the theme changes the whole app immediately and
survives a reload.

### 0.4: Search

- A search box in the header, on every page.
- Searches your local tabs by title and artist.
- Results page at `/search?q=...`, so a search can be bookmarked or shared.

**Done when:** typing part of a title finds the tab, and the URL holds the
query.

### 0.5: Deploy

- The app is built and hosted on AWS (S3 + CloudFront), set up as code.
- A GitHub Actions workflow runs checks on every push and deploys `master`.

**Done when:** the app works at a public URL, including reloading on any page.

## Phase 1: Accounts

**Result:** you can sign up, and your tabs are stored on the server and
available on any device.

1. **Server setup.** Nest app, PostgreSQL, Prisma, and the first database
   schema: users, sessions, tabs.
2. **Auth.** Sign up, log in, log out, with session cookies.
3. **Tabs on the server.** Create, read, update, delete. Visibility: private,
   unlisted, public. Other people's tabs open in TabUI's view-only mode.
4. **Trash.** Deleting a tab moves it to the trash, where it can be restored
   for 30 days before it's wiped. Works for local tabs too. Replaces the
   "Delete tab?" prompt with "Tab deleted. Undo".
5. **Import local tabs** into the account after sign-up.
6. **Profiles.** `/u/:username` for any user. Your own page shows extra
   controls. `/me` points to your own profile.
7. **Deploy** the API and database.

## Phase 2: Discovery

**Result:** you can find and collect other people's tabs.

1. **Tab search** across all public tabs.
2. **User search**, in the same search box, with a filter for tabs, users, or
   both.
3. **Stars.** Star a tab, GitHub-style. Your starred tabs are listed on your
   profile.
4. **Forks.** Copy a public tab into your own tabs, with a link back to the
   original.

## Phase 3: History

**Result:** you can go back in time.

1. **Versions.** Autosaves keep the last N; named versions are kept longer.
2. **Restore** an old version, or fork from it.
3. **Activity** on profiles: recent tabs, stars, forks.

## Phase 4: Community

**Result:** people can talk, and admins can keep it civil.

1. **Comments** on tabs, with one level of replies.
2. **Reports.** Users flag tabs or comments.
3. **Admin tools.** Report queue, delete comments, ban and delete users. Bans
   and deletes are reversible.
4. **Rate limits** on comments, sign-ups, and logins.

## Phase 5: Public launch

**Result:** Tabber is ready to be announced.

1. **Legal pages.** Privacy policy, terms, and a copyright takedown process.
2. **Account controls.** Delete your account; download all your data.
3. **Analytics.** Anonymous and cookie-free.
4. **Operations.** Monitoring, error tracking, database backups.
5. **Performance.** Core Web Vitals targets checked in CI.

## Phase 6: Cleanup

Pay down what piled up: refactor, fill test gaps, update docs, remove dead
code.

## Later or maybe

- Sharing a private tab with specific users (view or edit, optionally with an
  expiry date).
- Setlists: ordered collections of tabs.
- Colors and tags on tabs.
- Groups of tabs on your page, each one expandable and collapsible. May turn
  out to be the same feature as setlists.
- Installable app that works offline (PWA).
- Desktop app (Electron). Works like Guitar Pro: open any tab file on the
  computer, edit it, and save it back to the same file.
- AI transcription: audio to MIDI to tab, as a separate Python service.
  Possibly the first paid feature, since it needs GPUs.

## Needed from TabUI

These belong in TabUI, not Tabber. Tabber uses them once they exist.

- Theming that lets Tabber match TabUI's look to its own.
- Printing and exporting to PDF or images.
- Guitar Pro file import.
- MIDI import with string and fret assignment (needed for AI transcription).

## Parked questions

Questions that don't need an answer yet.

- **Search ranking (2.1).** Many users may upload the same song. How are
  results ordered? Likely text match first, then stars, then most recently
  updated as a tie-breaker. Show every copy, or group copies of the same
  song?
- **Local tabs after login (1.5).** Do local tabs stay visible next to account
  tabs, or does importing move them?
- **Changing usernames (1.6).** Profile URLs use the username. If a user
  renames, do old links redirect?
- **Version limits (3.1).** How many versions to keep depends on hosting cost.
