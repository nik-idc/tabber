import { describe, expect, test } from "vitest";
import {
  clampOffset,
  imageMatrix,
  turnOffset,
  type CropView,
  type Point,
} from "./crop";

/** Where a point of the image lands, with a matrix from `imageMatrix`. */
function apply(matrix: number[], { x, y }: Point): Point {
  const [a, b, c, d, e, f] = matrix;
  return { x: a * x + c * y + e, y: b * x + d * y + f };
}

/** `-0` becomes `0`, which `toEqual` tells apart. Same value on screen. */
function plain({ x, y }: Point): Point {
  return { x: x + 0, y: y + 0 };
}

/** A 200×100 image, not turned or zoomed, in a 256px square. */
const WIDE: CropView = {
  width: 200,
  height: 100,
  rotation: 0,
  zoom: 1,
  offset: { x: 0, y: 0 },
};

describe("imageMatrix", () => {
  // Saving: a 512px image of the 256px square, centered at 256.
  const save = (view: CropView) => imageMatrix(view, 256, 256, 2);

  test("the shorter side fills the square, and the middle shows", () => {
    const matrix = save(WIDE);
    // The square shows x 50 to 150 of the image, and all of its height.
    expect(apply(matrix, { x: 50, y: 0 })).toEqual({ x: 0, y: 0 });
    expect(apply(matrix, { x: 150, y: 100 })).toEqual({ x: 512, y: 512 });
  });

  test("a quarter turn clockwise puts the top left corner on the right", () => {
    const matrix = save({ ...WIDE, rotation: 90 });
    // Turned, the image is 100 wide and 200 tall, so its width fills the
    // square, and its old top edge is now the right edge.
    expect(apply(matrix, { x: 0, y: 0 })).toEqual({ x: 512, y: -256 });
    expect(apply(matrix, { x: 0, y: 100 })).toEqual({ x: 0, y: -256 });
    expect(apply(matrix, { x: 100, y: 50 })).toEqual({ x: 256, y: 256 });
  });

  test("zoom and offset", () => {
    const matrix = save({ ...WIDE, zoom: 2, offset: { x: 10, y: -5 } });
    // The image's middle moves by the offset, doubled for the 512px output.
    expect(apply(matrix, { x: 100, y: 50 })).toEqual({ x: 276, y: 246 });
    // Twice as big: 1 image pixel is 2.56 × 2 × 2 output pixels.
    expect(apply(matrix, { x: 101, y: 50 }).x).toBeCloseTo(276 + 10.24);
  });
});

describe("clampOffset", () => {
  test("keeps the image covering the square", () => {
    // 200×100 at 2.56 px per pixel is 512 wide: 128 to spare on each side,
    // and none up or down.
    expect(plain(clampOffset(WIDE, { x: 500, y: 40 }, 256))).toEqual({
      x: 128,
      y: 0,
    });
    expect(plain(clampOffset(WIDE, { x: -500, y: -40 }, 256))).toEqual({
      x: -128,
      y: 0,
    });
  });

  test("turned a quarter, the room to spare is up and down", () => {
    const turned = { ...WIDE, rotation: 90 as const };
    expect(plain(clampOffset(turned, { x: 40, y: 500 }, 256))).toEqual({
      x: 0,
      y: 128,
    });
  });
});

test("turnOffset turns the offset with the image, both ways", () => {
  const offset = { x: 30, y: 0 };
  expect(plain(turnOffset(offset, true))).toEqual({ x: 0, y: 30 });
  expect(turnOffset(turnOffset(offset, true), false)).toEqual(offset);
});
