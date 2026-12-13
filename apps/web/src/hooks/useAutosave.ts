import { serializeScore, type Score } from "@atikincode/tabui";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useBlocker } from "react-router";
import { saveScore } from "../data/tabs";

/** How long to wait after the last edit before saving. */
const SAVE_DELAY_MS = 500;

export type SaveStatus = "saved" | "saving" | "error";

/**
 * Saves a tab's score shortly after you stop editing. Call `onEdit` after
 * every edit, and show `status` to the user.
 */
export function useAutosave(tabId: string, score: Score) {
  const [status, setStatus] = useState<SaveStatus>("saved");
  // Counts edits. A ref, because it must survive re-renders but isn't shown on screen.
  const editCountRef = useRef(0);
  // The timer for the next save. It's set while an edit waits to be saved.
  const timerRef = useRef<ReturnType<typeof setTimeout>>(undefined);

  // Waits until editing stops for a moment, then saves once. Each edit
  // restarts the wait.
  function onEdit() {
    editCountRef.current += 1;
    setStatus("saving");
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
    return save();
  }

  // Saves the whole score. It sets the status only if there was no edit after
  // it started. Otherwise a newer save is coming, and that one sets it.
  async function save() {
    const editCount = editCountRef.current;
    try {
      await saveScore(tabId, serializeScore(score));
      if (editCount === editCountRef.current) {
        setStatus("saved");
      }
    } catch (error) {
      console.error("Couldn't save the tab.", error);
      if (editCount === editCountRef.current) {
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

  return { status, onEdit };
}
