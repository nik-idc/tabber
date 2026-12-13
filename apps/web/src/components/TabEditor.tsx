import {
  AcousticGuitarTone,
  BassGuitarTone,
  ElectricGuitarTone,
  NoteValue,
  OtherStringTone,
  TabUIEditor,
  TabUIEditorMode,
  TabUILayoutMode,
  type PlaybackSampleConfig,
  type Score,
  type TabUIConfig,
} from "@atikincode/tabui";
import "@atikincode/tabui/styles.css";
import { useEffect, useEffectEvent, useRef } from "react";

/**
 * TabUI's colors. They match Tabber's own colors in `index.css`, which come
 * from TabUI's dark demo theme.
 */
const theme: TabUIConfig["theme"] = {
  ui: {
    colors: {
      background: "#1b1b1f",
      surface: "#202127",
      surfaceAlt: "#2e2e32",
      border: "#3c3f44",
      text: "#dfdfd6",
      hover: "#32363f",
      applied: "#dfdfd626",
    },
    radius: "6px",
  },
  notation: {
    colors: {
      ink: "#c8c8c0",
      text: "#dfdfd6",
      noteBackground: "#1b1b1f",
      selectionStroke: "#98989f",
      selectionFill: "#98989f26",
      cursor: "#ffffff",
      danger: "#f66f81",
    },
  },
};

/** Where the FluidR3 samples live, in `public/samples/fluidr3/`. */
const SAMPLES_URL = `${import.meta.env.BASE_URL}samples/fluidr3/`;

/** One recorded sample, and the note it was recorded at. */
function sample(
  file: string,
  noteValue: NoteValue,
  octave: number,
): PlaybackSampleConfig {
  return { url: SAMPLES_URL + file, rootNote: { noteValue, octave } };
}

const cleanBass = sample("fingered-bass-C2.wav", NoteValue.C, 2);
const nylon = sample("nylon-acoustic-B3.wav", NoteValue.B, 3);
const steel = sample("steel-acoustic-B3.wav", NoteValue.B, 3);

/**
 * Real recorded sounds for playback, instead of TabUI's synthesized ones.
 * Same table as TabUI's demo. Tones without their own sample share the
 * closest one. Credits are on the Credits page.
 */
const playback: TabUIConfig["playback"] = {
  // Downloads the samples when the editor opens, so Play starts right away.
  preloadAudio: true,
  samples: {
    [ElectricGuitarTone.Clean]: sample("clean-electric-B3.wav", NoteValue.B, 3),
    [ElectricGuitarTone.Overdrive]: sample(
      "overdrive-electric-B3.wav",
      NoteValue.B,
      3,
    ),
    [ElectricGuitarTone.Distortion]: sample(
      "distorted-electric-B3.wav",
      NoteValue.B,
      3,
    ),
    [AcousticGuitarTone.Nylon]: nylon,
    [AcousticGuitarTone.Steel]: steel,
    [BassGuitarTone.Clean]: cleanBass,
    [BassGuitarTone.Acoustic]: cleanBass,
    [BassGuitarTone.Distortion]: cleanBass,
    [OtherStringTone.Ukulele]: nylon,
    [OtherStringTone.Banjo]: steel,
  },
};

type TabEditorProps = {
  score: Score;
  /** Called after each change to the score, for example to save it. */
  onEdit: () => void;
};

/**
 * The TabUI editor. React owns the `<div>`; TabUI owns everything inside it.
 * The editor is as tall as its parent, so give the parent a height.
 */
export function TabEditor({ score, onEdit }: TabEditorProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  // Always calls the latest `onEdit`, without being an effect dependency. If
  // `onEdit` were a dependency, every new `onEdit` would restart the editor.
  const handleEdit = useEffectEvent(onEdit);

  useEffect(() => {
    const root = rootRef.current;
    if (root === null) {
      return;
    }

    // A new editor for every setup, removed again in the cleanup below. In
    // development, StrictMode runs setup, cleanup, and setup again, so this
    // must work twice in a row. The score keeps its edits either way.
    const editor = new TabUIEditor(root, score, {
      assets: { variant: "dark" },
      theme,
      interaction: { mode: TabUIEditorMode.Edit },
      layout: { mode: TabUILayoutMode.Wrapped },
      playback,
    });
    editor.init();

    // TabUI sends one "edit" event per change to the score. Other events
    // (selection, playback) don't change what we save.
    const unsubscribe = editor.subscribe((event) => {
      if (event.type === "edit") {
        handleEdit();
      }
    });

    // Runs when the page closes or the score changes. Stops playback and
    // removes TabUI's listeners and elements.
    return () => {
      unsubscribe();
      editor.dispose();
    };
  }, [score]);

  return <div ref={rootRef} />;
}
