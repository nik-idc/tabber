# Roadmap

This file describes the plans for Tabber and the steps to get there.

The work is split into phases, done in order. Each phase ends with something
usable. Later phases are less detailed and may change.

## Phase 0: Local app (done)

A working tab editor on the internet. No accounts and no server: tabs are saved
in the browser.

1. **My tabs page.** Create, rename, delete, sort, and reorder tabs. _Done._
2. **Tab page.** The TabUI editor with autosave, playback, and import and
   export of TabUI files and MusicXML. _Done._
3. **Settings page.** Light and dark mode, with theme presets. _Done._
4. **Search.** Find tabs by title or artist, with suggestions. _Done._
5. **Deploy.** Public code, checks on every push, and the app on GitHub Pages.
   _Done._

## Phase 1: Accounts (current)

Sign up, and tabs are stored on the server and available on any device.

1. **Server setup.** A NestJS API with PostgreSQL and Prisma, in the same
   repository as the web app.
2. **Auth.** Sign up, log in, and log out, with session cookies. Possibly
   sign-in with Google or GitHub.
3. **Email.** Verify email addresses, and reset a forgotten password by email.
   Sign-up stops revealing whether an email already has an account.
4. **Tabs on the server.** Create, read, update, and delete. A tab is private,
   unlisted, or public. Other people's tabs open in view-only mode.
5. **Trash.** Deleted tabs can be restored for 30 days. Works for local tabs
   too.
6. **Move local tabs to the account.** Tabs made while logged out stay in the
   browser, listed apart from the account's tabs. After logging in, a
   one-time prompt offers to move them into the account, and each local tab
   gets a "Move to account" button.
7. **Profiles.** A public page for each user at `/u/:username`, with a
   profile picture, an optional display name, and the user's public tabs.
   Sign-up checks whether a username is free while you type it.
8. **Legal pages and account controls.** A privacy page, terms of use with a
   minimum age of 16, and a way to report tabs and request copyright
   takedowns, covering profiles (pictures and display names) as well as
   tabs. Users can delete their account and download all its data. No
   cookie banner: the only cookies are strictly necessary ones.
9. **Deploy** the API and database to AWS, set up as code. The web app moves
   there too, so both share one domain. Profile pictures go to S3 and are
   served by CloudFront.

## Phase 2: Discovery

Find and collect other people's tabs.

1. **Tab search** across all public tabs, including queries with typos.
2. **User search** in the same search box, with a filter for tabs, users, or
   both.
3. **Stars.** Starred tabs are listed on the user's profile.
4. **Forks.** Copy a public tab into your own tabs, with a link to the
   original.

## Phase 3: History

Go back to earlier versions of a tab.

1. **Versions.** The latest autosaves are kept, and named versions are kept
   longer.
2. **Restore** an old version, or fork from it.
3. **Activity** on profiles: recent tabs, stars, and forks.

## Phase 4: Community

Discussion, and the tools to moderate it.

1. **Comments** on tabs, with one level of replies.
2. **Reports** for tabs and comments.
3. **Admin tools.** A report queue, deleting comments, and banning and deleting
   users. Bans and deletions are reversible.
4. **Rate limits** on comments, sign-ups, and logins.

## Phase 5: Public launch

Everything needed before Tabber is announced.

1. **Legal review.** Check the legal pages against everything added since
   Phase 1.
2. **Analytics.** Anonymous and without cookies.
3. **Operations.** Monitoring, error tracking, and database backups.
4. **Performance.** Automated checks on every push, and
   [Core Web Vitals](https://web.dev/articles/vitals) measured for real
   visitors, anonymously and without cookies.

## Phase 6: Cleanup

Refactoring, missing tests, updated docs, and removal of dead code.

## Later or maybe

In no particular order.

- Theme builder for custom themes.
- Installable web app that works offline (PWA).
- Desktop app (Electron) that opens tab files on the computer and saves them
  in place.
- Sharing a private tab with specific users, to view or to edit.
- Setlists: ordered collections of tabs.
- Colors, tags, and groups for tabs.
- AI transcription: audio to MIDI to tab. Possibly a paid feature, since it
  needs GPUs.

## Needed from TabUI

These belong in TabUI. Tabber will use them once they exist.

- Printing and exporting to PDF or images.
- Guitar Pro file import.
- MIDI import with string and fret assignment, needed for AI transcription.

## Not planned

- Ads.
- Server-side rendering.
- Paid features before TabUI has sheet and drum notation.

## Open questions

- **Search ranking (phase 2).** Many users may upload the same song. Should
  results show every copy, or group them?
- **Local tabs after login (phase 1).** Do they stay next to the account's
  tabs, or does importing move them?
- **Changing usernames (phase 1).** Do old profile links redirect?
- **Version limits (phase 3).** How many versions are kept depends on hosting
  costs.
