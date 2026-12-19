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
  onEdit?: () => void;
  /**
   * Shows the score without editing tools, for other people's tabs. Only
   * changes what's on screen: the server is what stops other people from
   * saving.
   */
  readOnly?: boolean;
};

/**
 * The TabUI editor. React owns the `<div>`; TabUI owns everything inside it.
 * The editor is as tall as its parent, so give the parent a height.
 */
export function TabEditor({ score, onEdit, readOnly = false }: TabEditorProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  // Always calls the latest `onEdit`, without being an effect dependency. If
  // `onEdit` were a dependency, every new `onEdit` would restart the editor.
  const handleEdit = useEffectEvent(() => onEdit?.());

  useEffect(() => {
    const root = rootRef.current;
    if (root === null) {
      return;
    }

    // A new editor for every setup, removed again in the cleanup below. In
    // development, StrictMode runs setup, cleanup, and setup again, so this
    // must work twice in a row. The score keeps its edits either way.
    // No `theme` here: the colors come from CSS (`.tu-editor` in
    // `index.css`), so they follow the theme without restarting the editor.
    const editor = new TabUIEditor(root, score, {
      interaction: {
        mode: readOnly ? TabUIEditorMode.ViewOnly : TabUIEditorMode.Edit,
      },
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
  }, [score, readOnly]);

  return <div ref={rootRef} />;
}
