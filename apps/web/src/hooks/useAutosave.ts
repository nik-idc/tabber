import {
  serializeScore,
  type Score,
  type SerializedScoreV1,
} from "@atikincode/tabui";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useBlocker } from "react-router";
import { ApiError } from "../data/api";

/** How long to wait after the last edit before saving. */
const SAVE_DELAY_MS = 500;

/**
 * Big scores save at most this often while you edit, so a long tab isn't
 * turned into JSON and uploaded after every little change. They still save
 * when you leave or hide the page.
 */
const LARGE_SCORE_SAVE_DELAY_MS = 10_000;

/**
 * A score counts as big from this many bars, counted once per track (500
 * bars of one track, or 125 bars of four). TabUI's stress test score, 1000
 * dense bars, is about 7.5 MB of JSON.
 */
const LARGE_SCORE_BARS = 500;

/**
 * - conflict: the tab was changed somewhere else after it was opened, so
 *   saving would overwrite that. Nothing is saved anymore; reloading gets
 *   the latest version.
 */
export type SaveStatus = "saved" | "saving" | "error" | "conflict";

function isLarge(score: Score) {
  return (
    score.masterBars.length * Math.max(score.tracks.length, 1) >=
    LARGE_SCORE_BARS
  );
}

/**
 * Saves a tab's score shortly after you stop editing, with `save` (see
 * `scoreSaver` in data/tabs.ts). Call `onEdit` after every edit, and show
 * `status` to the user, and `error` when the status is "error".
 */
export function useAutosave(
  save: (score: SerializedScoreV1) => Promise<void>,
  score: Score,
) {
  const [status, setStatus] = useState<SaveStatus>("saved");
  const [error, setError] = useState<string>();
  // Counts edits. A ref, because it must survive re-renders but isn't shown on screen.
  const editCountRef = useRef(0);
  // The timer for the next save. It's set while an edit waits to be saved.
  const timerRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  // Set after a conflict: saving again would fail the same way.
  const stoppedRef = useRef(false);

  // Waits until editing stops for a moment, then saves once. Each edit
  // restarts the wait. For big scores, edits don't restart it, so a save
  // happens at least every LARGE_SCORE_SAVE_DELAY_MS while you keep editing.
  function onEdit() {
    if (stoppedRef.current) return;
    editCountRef.current += 1;
    setStatus("saving");
    if (isLarge(score)) {
      timerRef.current ??= setTimeout(
        () => void saveNow(),
        LARGE_SCORE_SAVE_DELAY_MS,
      );
      return;
    }
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => void saveNow(), SAVE_DELAY_MS);
  }

  // Saves right away if an edit is waiting for its timer. Resolves when the
  // save is done.
  function saveNow() {
    if (timerRef.current === undefined) {
      return Promise.resolve();
    }
    clearTimeout(timerRef.current);
    timerRef.current = undefined;
    return saveScore();
  }

  // Saves the whole score. It sets the status only if there was no edit after
  // it started. Otherwise a newer save is coming, and that one sets it.
  async function saveScore() {
    const editCount = editCountRef.current;
    try {
      await save(serializeScore(score));
      if (editCount === editCountRef.current) {
        setStatus("saved");
      }
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 409) {
        stoppedRef.current = true;
        setStatus("conflict");
        return;
      }
      console.error("Couldn't save the tab.", caught);
      if (editCount === editCountRef.current) {
        setError(caught instanceof ApiError ? caught.message : undefined);
        setStatus("error");
      }
    }
  }

  // Save when the browser tab is hidden, for example when you switch to
  // another tab. On a reload or close, this fires too late for the save to
  // finish, so the next effect warns you instead.
  const onVisibilityChange = useEffectEvent(() => {
    if (document.visibilityState === "hidden") {
      void saveNow();
    }
  });
  useEffect(() => {
    // A wrapper, because effect events may only be called, not passed on.
    const listener = () => onVisibilityChange();
    document.addEventListener("visibilitychange", listener);
    return () => document.removeEventListener("visibilitychange", listener);
  }, []);

  // While an edit isn't saved yet, a reload or close makes the browser ask
  // "Leave site?". Staying gives the save time to finish.
  useEffect(() => {
    if (status !== "saving") {
      return;
    }
    function handleBeforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
    }
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [status]);

  // Leaving the page within the app (a link, Back, or Forward) waits for the
  // save. Otherwise the next page could read the tab before the save, and
  // show its old title.
  const blocker = useBlocker(status === "saving");
  const saveThenLeave = useEffectEvent(async () => {
    await saveNow();
    if (blocker.state === "blocked") {
      blocker.proceed();
    }
  });
  useEffect(() => {
    if (blocker.state === "blocked") {
      void saveThenLeave();
    }
  }, [blocker.state]);

  return { status, error, onEdit };
}
