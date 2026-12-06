# Tabber spec

Tabber is a free web app for writing and sharing guitar tabs. It's built on
[TabUI](https://github.com/nik-idc/tabui), which does all notation editing,
rendering, and playback. Tabber adds everything around it: accounts, saving,
sharing, search, and comments.

This document records what Tabber is and the decisions made so far. It's a
baseline, not a fixed contract. When a decision changes, update this file.

Each decision has a status:

- **Decided**: agreed on; build on it.
- **Proposed**: suggested but not yet confirmed.
- **Open**: not discussed yet, or discussed but no answer.

## Why Tabber exists

1. **A tool I want.** A free Guitar Pro–style editor that works from any
   browser. Existing apps are either buggy or aimed at composers.
2. **Learning and resume value.** Real experience with React, NestJS, cookies
   and sessions, and AWS. This is the larger reason, roughly 60–70%.

Because of reason 2, I write the core code myself and use AI to explain and
review. See [How we work](#how-we-work).

## Features

The feature list and the order of work are in [ROADMAP.md](ROADMAP.md).

## Non-goals

- **No ads.**
- **No server-side rendering.** Tabber is a single-page app (SPA).
- **No paid features** before sheet and drum notation exist in TabUI.

## Legal and privacy

- **Copyright.** Most tabs will be of copyrighted songs. Tabber needs a clear
  way for rights holders to request takedowns. Charging money raises the risk.
- **Privacy.** A privacy policy, account deletion, and data export (GDPR).
- **Analytics.** Anonymous, cookie-free site analytics only (for example
  Plausible or Umami). No tracking cookies, so no consent banner.

## Tech stack

### Frontend

| Choice                                    | Status  | Why                                                                                                                                                                                              |
| ----------------------------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| React + TypeScript                        | Decided | Main learning goal.                                                                                                                                                                              |
| Vite                                      | Decided | Standard build tool for React SPAs.                                                                                                                                                              |
| No Next.js, no SSR                        | Decided | SPA only. Next.js is built around server rendering.                                                                                                                                              |
| Tailwind CSS                              | Decided | Most common styling choice with React.                                                                                                                                                           |
| No React Compiler for now                 | Decided | It's an optional optimizer that skips unneeded re-renders. Its Vite setup currently needs either Babel (40+ extra packages) or an experimental version. Can be added later without code changes. |
| React Router (data mode)                  | Decided | Routing, plus loading and saving data per page through loaders and actions.                                                                                                                      |
| Plain `fetch`                             | Decided | With a small wrapper for errors and JSON. No HTTP client library.                                                                                                                                |
| No global state library                   | Decided | Server data comes through the router. UI state uses `useState` and context. The score lives inside TabUI, never in React state. Add a library only if a real need shows up.                      |
| Vitest, React Testing Library, Playwright | Decided | Vitest fits Vite. Playwright for end-to-end tests.                                                                                                                                               |

### Backend

| Choice                              | Status  | Why                                                                                                                                                              |
| ----------------------------------- | ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| NestJS + TypeScript                 | Decided | Main learning goal.                                                                                                                                              |
| PostgreSQL                          | Decided | More common in job postings than MySQL, which is already on my resume.                                                                                           |
| Prisma                              | Decided | Most common TypeScript ORM. Typed client generated from one schema file.                                                                                         |
| Session cookies                     | Decided | Random session ID in an `httpOnly`, `Secure`, `SameSite` cookie; sessions stored server-side. Logouts and bans take effect immediately.                          |
| API under `/api` on the same domain | Decided | Avoids CORS and most CSRF issues.                                                                                                                                |
| Passwords hashed with argon2id      | Decided | Current recommended algorithm.                                                                                                                                   |
| Plain JSON over HTTP                | Decided | Compressed with gzip or brotli. Binary formats (CBOR, MessagePack) save little after compression and make debugging harder. Revisit only if tabs turn out large. |
| Shared validation schemas           | Open    | One set of schemas for client and server (for example Zod), or Nest's default `class-validator`. Decide in Phase 1.                                              |
| Sign in with Google or GitHub       | Open    | Fewer passwords to handle.                                                                                                                                       |

### Hosting (AWS)

| Choice                                      | Status   | Why                                                                                                                                                     |
| ------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Frontend on S3 + CloudFront                 | Proposed | Standard, cheap static hosting.                                                                                                                         |
| Avatars in S3, uploaded with presigned URLs | Proposed | Files go straight to S3, not through the API.                                                                                                           |
| Tabs and versions in PostgreSQL             | Proposed | They're small (a few KB compressed).                                                                                                                    |
| Infrastructure as code (CDK or Terraform)   | Proposed | Repeatable setup; strong resume item.                                                                                                                   |
| Server setup                                | Open     | Fargate + RDS + load balancer (very roughly $40–60 a month) or one EC2 instance with Docker (about $10–15). Decide before deploying the API (step 1.7). |

## Repository

| Choice                          | Status  | Why                                                                                                                                                          |
| ------------------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| One repo, open source           | Decided | For transparency.                                                                                                                                            |
| Monorepo with workspaces        | Decided | Folders `apps/web` (React), `apps/api` (Nest), `packages/shared` (shared types). A later `apps/desktop` (Electron) can reuse the web app.                    |
| No version numbers for the apps | Decided | The apps aren't published to npm; each deploy is a Git commit. Only published packages need versions.                                                        |
| pnpm instead of npm             | Decided | Built-in workspaces. Blocks install scripts by default and refuses package versions younger than 7 days (TabUI is exempt), which protects against npm worms. |
| License                         | Open    | AGPL (nobody can host a closed copy) or MIT (anyone can).                                                                                                    |

## Security

npm worms spread mainly through install scripts and stolen publish tokens.
Any package can be hit, so the defense is the same for all dependencies:

- Keep few dependencies. Ask before adding one, and check who maintains it.
- Pin exact versions and commit the lockfile.
- Block install scripts by default and allow them only for packages that need
  them.
- Don't install package versions until they're a few days old. Most worm
  versions are found and removed within hours.
- Install in CI with the lockfile only (`pnpm install --frozen-lockfile`).

## Performance targets

Google's Core Web Vitals, measured on real devices:

- **LCP** (main content shown): under 2.5 seconds.
- **INP** (response to clicks and keys): under 200 ms.
- **CLS** (layout jumping around): under 0.1.

Also: Lighthouse checks and a bundle size budget in CI, and the editor page
loaded only when it's opened.

React rules that keep the app fast:

- Compute values from props and state during render. Don't store them in extra
  state.
- Don't fetch data in `useEffect`. Load it through the router.
- Use `useEffect` only to connect to things outside React, such as mounting
  the TabUI editor and listening to its events.

## How we work

- **Read first.** Before each new area, read the relevant part of the official
  docs: [react.dev Learn](https://react.dev/learn) for React,
  [docs.nestjs.com](https://docs.nestjs.com) for Nest.
- **Small steps.** Each step covers one idea.
- **I write the core code.** Components, hooks, Nest modules, auth. AI explains
  the idea first and reviews what I write.
- **AI writes setup code.** Config, Docker, CI, infrastructure drafts. Every
  file gets explained.
- **Check understanding.** After each phase, I should be able to explain every
  file without help.
- **Fix TabUI, not around it.** If Tabber needs something from TabUI, improve
  TabUI's public API instead of working around it.
