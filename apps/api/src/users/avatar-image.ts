import { BadRequestException } from "@nestjs/common";
import {
  AVATAR_FORMATS,
  AVATAR_FORMATS_TEXT,
  AVATAR_SIZE,
} from "@tabber/shared/users";
import sharp from "sharp";

/** The formats sharp may read. It knows more, like SVG, which stay refused. */
const ACCEPTED_FORMATS = new Set(Object.values(AVATAR_FORMATS));

/**
 * Bigger images are refused before they're decoded: 40 million pixels is
 * plenty for a phone photo, and a small file can't unpack into a huge one.
 */
const MAX_INPUT_PIXELS = 40_000_000;

function unreadable() {
  return new BadRequestException(
    `This image can't be read. Try a ${AVATAR_FORMATS_TEXT} image.`,
  );
}

/**
 * Turns an uploaded picture into the stored one: a square WebP, AVATAR_SIZE
 * pixels wide. The image is decoded and drawn again, so:
 * - metadata, like the GPS location phones save in photos, is left out
 *   (sharp keeps none unless asked to);
 * - other people's browsers only ever decode a file sharp made, never the
 *   uploaded one, which could be crafted to attack image decoders.
 */
export async function toAvatarImage(upload: Buffer): Promise<Buffer> {
  // `failOn: "error"`: refuse damaged files rather than guess.
  const image = sharp(upload, {
    limitInputPixels: MAX_INPUT_PIXELS,
    failOn: "error",
  });
  try {
    const { format } = await image.metadata();
    if (!ACCEPTED_FORMATS.has(format)) throw unreadable();
    return await image
      // Applies the EXIF Orientation tag to the pixels. Photos, especially
      // from phones, are often saved sideways, with a tag in their metadata
      // that says how to turn them. The metadata, tag included, is left out
      // of the result, so without this they'd show up sideways.
      .rotate()
      // The web app already sends a square; `cover` crops anything else.
      .resize(AVATAR_SIZE, AVATAR_SIZE, { fit: "cover" })
      .webp({ quality: 85 })
      .toBuffer();
  } catch (error) {
    if (error instanceof BadRequestException) throw error;
    throw unreadable();
  }
}
