# FluidR3 samples

Guitar and bass samples for playback, one per tone. They come from the Fluid
(R3) SoundFont by Frank Wen and contributors, under the MIT license. See
[COPYING](COPYING) and [SOURCE-README](SOURCE-README). Keep both files next to
the samples.

The files are copied unchanged from TabUI's repository
(`assets/samples/fluidr3/`). Its README explains how they were cut from the
SoundFont, and its `manifest.json` lists each file's hash.

| File                        | Tone               | Root note |
| --------------------------- | ------------------ | --------- |
| `clean-electric-B3.wav`     | Clean electric     | B3        |
| `overdrive-electric-B3.wav` | Overdrive electric | B3        |
| `distorted-electric-B3.wav` | Distorted electric | B3        |
| `nylon-acoustic-B3.wav`     | Nylon acoustic     | B3        |
| `steel-acoustic-B3.wav`     | Steel acoustic     | B3        |
| `fingered-bass-C2.wav`      | Fingered bass      | C2        |

`src/components/TabEditor.tsx` maps TabUI's tones to these files.
