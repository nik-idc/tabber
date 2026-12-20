import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { AVATAR_FORMATS_TEXT } from "@tabber/shared/users";
import rotateLeftIconUrl from "../assets/rotate-left.svg";
import rotateRightIconUrl from "../assets/rotate-right.svg";
import {
  clampOffset,
  imageMatrix,
  turnOffset,
  type CropView,
  type Point,
  type Rotation,
} from "../utils/crop";
import { cn } from "../utils/cn";
import { Icon } from "./Icon";
import { PAGE_BUTTON_CLASS, PRIMARY_BUTTON_CLASS } from "./TabsPageLayout";

/** The area the image shows in, in CSS pixels. */
const STAGE = 320;
/** The crop square in its middle. What's around it is dimmed. */
const CROP = 256;
/** The uploaded square's width. The API shrinks it to 256 pixels. */
const OUTPUT = 512;
const MAX_ZOOM = 4;
/** How much one click on − or + zooms. */
const ZOOM_STEP = 0.5;
/** How far one arrow key press moves the picture. */
const KEY_STEP = 10;

const ROUND_BUTTON_CLASS = cn(
  "group relative flex size-9 items-center justify-center rounded-md",
  "cursor-pointer text-lg transition-colors hover:bg-hover",
);

/**
 * Picks the square part of an image to use as a profile picture, in a
 * dialog. The whole image shows, dimmed outside the square. Drag the image
 * (or use the arrow keys) to move it, zoom with the slider or − and +, and
 * turn it a quarter at a time. `onSave` gets the square as an image file,
 * ready to upload.
 *
 * The screen and the saved file are drawn with the same matrix (see
 * utils/crop.ts), so the file shows exactly what the square showed.
 */
export function AvatarCropper({
  imageUrl,
  isSaving,
  error,
  onSave,
  onCancel,
}: {
  /** An object URL of the picked file (`URL.createObjectURL`). */
  imageUrl: string;
  isSaving: boolean;
  /** Why the last save failed, if it did. */
  error?: string;
  onSave: (image: Blob) => void;
  onCancel: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const titleId = useId();

  // `showModal` shows the dialog on top of the page, which can't be clicked
  // meanwhile, and keeps the Tab key inside it. `close`, when the dialog goes
  // away, puts the focus back where it was, on the button that opened it.
  // A layout effect, so `close` runs while the dialog is still on the page.
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  // Decodes the image first, to know its size. Browsers turn photos the way
  // their EXIF data says, so `naturalWidth` is already the turned width.
  useEffect(() => {
    const img = new Image();
    let cancelled = false;
    img.onload = () => {
      if (!cancelled) setImage(img);
    };
    img.onerror = () => {
      if (!cancelled) setLoadFailed(true);
    };
    img.src = imageUrl;
    return () => {
      cancelled = true;
    };
  }, [imageUrl]);

  let content: ReactNode;
  if (loadFailed) {
    content = (
      <>
        <p role="alert" className="text-danger">
          This image can't be opened. Try a {AVATAR_FORMATS_TEXT} image.
        </p>
        <div className="flex justify-end">
          <button
            type="button"
            onClick={onCancel}
            className={PAGE_BUTTON_CLASS}
          >
            Back
          </button>
        </div>
      </>
    );
  } else if (image) {
    content = (
      <CropControls
        image={image}
        isSaving={isSaving}
        error={error}
        onSave={onSave}
        onCancel={onCancel}
      />
    );
  } else {
    content = <p className="text-muted">Opening the image…</p>;
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      // Escape fires `cancel`. The dialog stays until the page removes it,
      // and while saving, Escape does nothing.
      onCancel={(event) => {
        event.preventDefault();
        if (!isSaving) onCancel();
      }}
      className={cn(
        "m-auto flex-col gap-4 p-4 open:flex",
        "rounded-md border border-border bg-surface text-fg shadow-lg",
        "backdrop:bg-black/60",
      )}
    >
      <h2 id={titleId} className="text-lg font-semibold">
        Edit picture
      </h2>
      {content}
    </dialog>
  );
}

function CropControls({
  image,
  isSaving,
  error,
  onSave,
  onCancel,
}: {
  image: HTMLImageElement;
  isSaving: boolean;
  error?: string;
  onSave: (image: Blob) => void;
  onCancel: () => void;
}) {
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState<Rotation>(0);
  const [offset, setOffset] = useState<Point>({ x: 0, y: 0 });
  // Where a drag started: the pointer, and the offset at that moment.
  const [drag, setDrag] = useState<{ start: Point; offset: Point } | null>(
    null,
  );
  const hintId = useId();

  const base = {
    width: image.naturalWidth,
    height: image.naturalHeight,
    rotation,
    zoom,
  };
  // Zooming out can make an old offset too big, so it's checked here, not
  // only when it's set.
  const view: CropView = {
    ...base,
    offset: clampOffset({ ...base, offset }, offset, CROP),
  };
  const matrix = imageMatrix(view, CROP, STAGE / 2);

  function move(next: Point) {
    setOffset(clampOffset(view, next, CROP));
  }

  function changeZoom(next: number) {
    setZoom(Math.min(MAX_ZOOM, Math.max(1, next)));
  }

  function turn(clockwise: boolean) {
    setRotation(((rotation + (clockwise ? 90 : 270)) % 360) as Rotation);
    setOffset(turnOffset(view.offset, clockwise));
  }

  function onKeyDown(event: KeyboardEvent) {
    const steps: Record<string, Point> = {
      ArrowLeft: { x: -KEY_STEP, y: 0 },
      ArrowRight: { x: KEY_STEP, y: 0 },
      ArrowUp: { x: 0, y: -KEY_STEP },
      ArrowDown: { x: 0, y: KEY_STEP },
    };
    const step = steps[event.key];
    if (!step) return;
    // Otherwise the arrow keys would also scroll.
    event.preventDefault();
    move({ x: view.offset.x + step.x, y: view.offset.y + step.y });
  }

  /** Draws the square on a canvas, and saves it as a file. */
  function save() {
    const canvas = document.createElement("canvas");
    canvas.width = OUTPUT;
    canvas.height = OUTPUT;
    const context = canvas.getContext("2d");
    if (!context) return;
    // The same matrix as on screen, scaled up to the output's size.
    context.setTransform(...imageMatrix(view, CROP, OUTPUT / 2, OUTPUT / CROP));
    context.drawImage(image, 0, 0);
    // Browsers that can't make WebP (Safari) make a PNG instead, which the
    // API accepts too.
    canvas.toBlob(
      (blob) => {
        if (blob) onSave(blob);
      },
      "image/webp",
      0.9,
    );
  }

  return (
    <>
      {error && (
        <p role="alert" className="max-w-80 text-danger">
          Couldn't save the picture: {error}
        </p>
      )}
      {/*
        The stage. Focusable, so the arrow keys can move the picture.
        `touch-none` stops touchscreens from scrolling while dragging.
      */}
      <div
        role="img"
        aria-label="Picture position"
        aria-describedby={hintId}
        tabIndex={0}
        onKeyDown={onKeyDown}
        onPointerDown={(event) => {
          // Keeps getting the pointer's moves even when it leaves the stage.
          event.currentTarget.setPointerCapture(event.pointerId);
          setDrag({
            start: { x: event.clientX, y: event.clientY },
            offset: view.offset,
          });
        }}
        onPointerMove={(event) => {
          if (!drag) return;
          move({
            x: drag.offset.x + event.clientX - drag.start.x,
            y: drag.offset.y + event.clientY - drag.start.y,
          });
        }}
        onPointerUp={() => setDrag(null)}
        onPointerCancel={() => setDrag(null)}
        style={{ width: STAGE, height: STAGE }}
        className={cn(
          "relative shrink-0 touch-none overflow-hidden rounded-md",
          "bg-black select-none",
          drag ? "cursor-grabbing" : "cursor-grab",
        )}
      >
        {/*
          At its own size, then moved, scaled, and turned by the matrix, from
          its top left corner.
        */}
        <img
          src={image.src}
          alt=""
          draggable={false}
          style={{
            width: image.naturalWidth,
            height: image.naturalHeight,
            transformOrigin: "0 0",
            transform: `matrix(${matrix.join(",")})`,
          }}
          className="pointer-events-none absolute top-0 left-0 max-w-none"
        />
        {/*
          The crop square. Its huge shadow dims everything around it; the
          stage cuts the shadow off at its edges.
        */}
        <div
          style={{
            width: CROP,
            height: CROP,
            top: (STAGE - CROP) / 2,
            left: (STAGE - CROP) / 2,
          }}
          className={cn(
            "pointer-events-none absolute border-2 border-accent",
            "shadow-[0_0_0_9999px_rgb(0_0_0/0.6)]",
          )}
        />
      </div>
      <p id={hintId} className="max-w-80 text-sm text-muted">
        Drag the picture, or use the arrow keys, to choose what shows in the
        square.
      </p>

      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label="Zoom out"
            onClick={() => changeZoom(zoom - ZOOM_STEP)}
            disabled={zoom <= 1}
            className={cn(ROUND_BUTTON_CLASS, "disabled:opacity-40")}
          >
            −
          </button>
          <input
            type="range"
            aria-label="Zoom"
            min={1}
            max={MAX_ZOOM}
            step={0.01}
            value={zoom}
            onChange={(event) => changeZoom(Number(event.target.value))}
            className="w-32 accent-accent"
          />
          <button
            type="button"
            aria-label="Zoom in"
            onClick={() => changeZoom(zoom + ZOOM_STEP)}
            disabled={zoom >= MAX_ZOOM}
            className={cn(ROUND_BUTTON_CLASS, "disabled:opacity-40")}
          >
            +
          </button>
        </div>
        <div className="flex items-center gap-1">
          <IconButton
            label="Rotate left"
            iconUrl={rotateLeftIconUrl}
            onClick={() => turn(false)}
          />
          <IconButton
            label="Rotate right"
            iconUrl={rotateRightIconUrl}
            onClick={() => turn(true)}
          />
        </div>
      </div>

      <div className="flex justify-end gap-3">
        <button
          type="button"
          onClick={onCancel}
          disabled={isSaving}
          className={PAGE_BUTTON_CLASS}
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={save}
          disabled={isSaving}
          className={PRIMARY_BUTTON_CLASS}
        >
          {isSaving ? "Saving…" : "Save picture"}
        </button>
      </div>
    </>
  );
}

/** A button with only an icon. Its label shows as a tooltip on hover. */
function IconButton({
  label,
  iconUrl,
  onClick,
}: {
  label: string;
  iconUrl: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className={ROUND_BUTTON_CLASS}
    >
      <Icon src={iconUrl} className="size-5" />
      {/* Hidden from screen readers, which already read the label. */}
      <span
        aria-hidden="true"
        className={cn(
          // Lined up with the button's right edge, so the right button's
          // tooltip stays inside the dialog.
          "pointer-events-none absolute right-0 bottom-full mb-1 hidden",
          "rounded bg-fg px-2 py-1 text-xs whitespace-nowrap text-page",
          "group-hover:block group-focus-visible:block",
        )}
      >
        {label}
      </span>
    </button>
  );
}
