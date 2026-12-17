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

You need [Node.js](https://nodejs.org) 26 and [pnpm](https://pnpm.io) 12.

Clone the repo and run:

```sh
pnpm install
pnpm dev
```

## Checks

```sh
pnpm verify
```

This checks formatting, linting, and types, then runs the unit and end-to-end
tests. Each check also has its own script in [package.json](package.json).

The end-to-end tests need a browser, which you install once with
`pnpm --filter web exec playwright install chromium`.

## License

[AGPL-3.0-or-later](LICENSE). If you host a changed version of Tabber, you
must share its code too.

The guitar and bass samples in `apps/web/public/samples/fluidr3` are by Frank
Wen and contributors, under the [MIT license](apps/web/public/samples/fluidr3/COPYING).
