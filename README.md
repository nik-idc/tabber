# Tabber

A free web app for writing guitar and bass tabs. It's built on
[TabUI](https://github.com/nik-idc/tabui), which does the notation editing and
playback.

**Try it:** https://nik-idc.github.io/tabber/

Tabs are saved into IndexedDB, meaning they live in the browser. Clearing
the site's data deletes them. You can also export tabs: either in TabUI's
JSON format or in MusicXML.

Editing needs a screen at least 1000px wide. Smaller screens can only view tabs,
and the editor doesn't work on screens narrower than 500px, such as most phones
held upright.

I expect this project to evolve fast. See [roadmap](ROADMAP.md) for details.

## Run locally

You need [Node.js](https://nodejs.org) 26, [pnpm](https://pnpm.io) 12, and
[PostgreSQL](https://www.postgresql.org) 18.

Create a database user and a database, both named `tabber`. The first command
asks for a password:

```sh
sudo -u postgres createuser --pwprompt --createdb tabber
sudo -u postgres createdb --owner=tabber tabber
```

Then clone the repo and run:

```sh
pnpm install
cp apps/api/.env.example apps/api/.env  # then put the password in apps/api/.env
pnpm --filter api db:migrate
pnpm dev
```

`pnpm dev` starts the web app at http://localhost:5173 and the API at
http://localhost:3000. The web app sends requests for `/api` to the API.

Locally, the API doesn't send emails. It saves each one as a text file in
`apps/api/.mail` and prints it in the terminal, so you can open the links to
confirm a sign-up or reset a password.

Building with `VITE_ACCOUNTS=off` hides sign-up and login, for hosting
without the API (as on GitHub Pages).

## Checks

```sh
pnpm verify
```

This checks formatting, linting, and types, then runs the unit and end-to-end
tests. The tests need the database from "Run locally": they create their own
databases next to it, `tabber_test` and `tabber_e2e`. Each check also has its own script in [package.json](package.json).

The end-to-end tests need a browser, which you install once with
`pnpm --filter web exec playwright install chromium`.

## License

[AGPL-3.0-or-later](LICENSE). If you host a changed version of Tabber, you
must share its code too.

The guitar and bass samples in `apps/web/public/samples/fluidr3` are by Frank
Wen and contributors, under the [MIT license](apps/web/public/samples/fluidr3/COPYING).
