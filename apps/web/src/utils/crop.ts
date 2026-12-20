// The math behind the picture cropper (components/AvatarCropper.tsx): where
// the image sits, how big it is, and how it's turned.

/** Quarter turns, clockwise. */
export type Rotation = 0 | 90 | 180 | 270;

export interface Point {
  x: number;
  y: number;
}

/** What the user chose, in screen pixels. */
export interface CropView {
  /** The image's own size, in its pixels. */
  width: number;
  height: number;
  rotation: Rotation;
  /** 1 is the smallest: the image just covers the crop square. */
  zoom: number;
  /** How far the image's center is from the crop square's center. */
  offset: Point;
}

/** The image's width and height once turned. */
function turnedSize({ width, height, rotation }: CropView) {
  return rotation % 180 === 0
    ? { width, height }
    : { width: height, height: width };
}

/** Screen pixels per image pixel. */
export function viewScale(view: CropView, cropSize: number): number {
  const turned = turnedSize(view);
  // At zoom 1, the image's shorter side fits the square exactly.
  return (
    Math.max(cropSize / turned.width, cropSize / turned.height) * view.zoom
  );
}

/**
 * Keeps the image covering the whole crop square: it can't be moved so far
 * that an edge shows inside.
 */
export function clampOffset(
  view: CropView,
  offset: Point,
  cropSize: number,
): Point {
  const scale = viewScale(view, cropSize);
  const turned = turnedSize(view);
  const maxX = (turned.width * scale - cropSize) / 2;
  const maxY = (turned.height * scale - cropSize) / 2;
  return {
    x: Math.min(maxX, Math.max(-maxX, offset.x)),
    y: Math.min(maxY, Math.max(-maxY, offset.y)),
  };
}

/**
 * The offset after a quarter turn. It turns along with the image, so the
 * part of the image in the square stays the same.
 */
export function turnOffset(offset: Point, clockwise: boolean): Point {
  return clockwise
    ? { x: -offset.y, y: offset.x }
    : { x: offset.y, y: -offset.x };
}

/**
 * The 2D transform that draws the image: a matrix `[a, b, c, d, e, f]`, as
 * CSS `matrix()` and canvas `setTransform()` take it. A point (x, y) of the
 * image lands at (a·x + c·y + e, b·x + d·y + f).
 *
 * `center` is where the crop square's center is, and `unit` how many output
 * pixels a screen pixel is: 1 on screen, more when saving a bigger image.
 */
export function imageMatrix(
  view: CropView,
  cropSize: number,
  center: number,
  unit = 1,
): [number, number, number, number, number, number] {
  const scale = viewScale(view, cropSize) * unit;
  const angle = (view.rotation * Math.PI) / 180;
  // Rounded, so quarter turns give exact 0s and 1s.
  const cos = Math.round(Math.cos(angle));
  const sin = Math.round(Math.sin(angle));
  const [a, b, c, d] = [scale * cos, scale * sin, -scale * sin, scale * cos];
  // The image's center goes to the square's center, plus the offset.
  const targetX = center + view.offset.x * unit;
  const targetY = center + view.offset.y * unit;
  const middleX = view.width / 2;
  const middleY = view.height / 2;
  return [
    a,
    b,
    c,
    d,
    targetX - (a * middleX + c * middleY),
    targetY - (b * middleX + d * middleY),
  ];
}
