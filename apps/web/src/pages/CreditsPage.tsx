// Credits for the work Tabber is built on. The FluidR3 license asks that its
// copyright and permission notice stay with every copy, so the full text is
// shown here. The same text is in `public/samples/fluidr3/COPYING`.

const FLUIDR3_COPYRIGHT =
  "Copyright (c) 2000-2002, 2008 Frank Wen <getfrank@gmail.com>";

const MIT_LICENSE = `Permission is hereby granted, free of charge, to any person
obtaining a copy of this software and associated documentation
files (the "Software"), to deal in the Software without
restriction, including without limitation the rights to use,
copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the
Software is furnished to do so, subject to the following
conditions:

The above copyright notice and this permission notice shall be
included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES
OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND
NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT
HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY,
WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR
OTHER DEALINGS IN THE SOFTWARE.`;

const LINK_CLASS = "text-accent hover:underline";

export function CreditsPage() {
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-8 p-6">
      <h1 className="text-2xl font-bold">Credits</h1>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold">Tabber</h2>
        <p>
          Tabber is open source, under the AGPL license.{" "}
          <a href="https://github.com/nik-idc/tabber" className={LINK_CLASS}>
            See the code on GitHub
          </a>
          .
        </p>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold">TabUI</h2>
        <p>
          The tab editor and playback are{" "}
          <a href="https://nik-idc.github.io/tabui/" className={LINK_CLASS}>
            TabUI
          </a>
          .
        </p>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold">Guitar and bass sounds</h2>
        <p>
          Playback uses samples from the Fluid (R3) SoundFont by Frank Wen and
          contributors, released under the MIT license.
        </p>
        <ul className="list-inside list-disc text-muted">
          <li>
            <a
              href="https://github.com/pianobooster/fluid-soundfont"
              className={LINK_CLASS}
            >
              Fluid (R3) SoundFont
            </a>
          </li>
          <li>
            <a
              // A plain file, not a page, so the router doesn't add the base.
              href={`${import.meta.env.BASE_URL}samples/fluidr3/SOURCE-README`}
              className={LINK_CLASS}
            >
              The author&apos;s README
            </a>
          </li>
        </ul>
        {/* `whitespace-pre-wrap` keeps the license's own line breaks. */}
        <pre className="overflow-x-auto rounded-md border border-border bg-surface p-4 text-xs whitespace-pre-wrap text-muted">
          {FLUIDR3_COPYRIGHT}
          {"\n\n"}
          {MIT_LICENSE}
        </pre>
      </section>
    </div>
  );
}
