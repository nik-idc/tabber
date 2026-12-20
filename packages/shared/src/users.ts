// User facts that the API and the web app must agree on: profile limits and
// the shapes of the API's answers. No zod here, so the web app's main
// download doesn't need it (the API's schemas are in auth.ts).

/** The longest display name. */
export const MAX_DISPLAY_NAME_LENGTH = 50;

/** Profile pictures are stored as squares this many pixels wide. */
export const AVATAR_SIZE = 256;

/**
 * The image types accepted for a profile picture: each MIME type, and the
 * name the API's image library (sharp) gives the format. The web app crops
 * the picked image and uploads the result as one of these.
 */
export const AVATAR_FORMATS: Record<string, string> = {
  "image/jpeg": "jpeg",
  "image/png": "png",
  "image/webp": "webp",
};

/** The MIME types of `AVATAR_FORMATS`. */
export const AVATAR_TYPES = Object.keys(AVATAR_FORMATS);

/** The formats of `AVATAR_FORMATS`, for messages. */
export const AVATAR_FORMATS_TEXT = "JPEG, PNG, or WebP";

/** The largest picture upload the API accepts. */
export const MAX_AVATAR_BYTES = 5 * 1024 * 1024;

/** The logged-in user's own account. The email is never shown to others. */
export interface Account {
  id: string;
  username: string;
  email: string;
  /** Null when the user hasn't set one. */
  displayName: string | null;
  /** Null without a picture. Changes with each new picture. */
  avatarUrl: string | null;
  /** ISO date and time. */
  createdAt: string;
}

/** A public tab, as listed on its owner's profile. */
export interface ProfileTab {
  id: string;
  title: string;
  artist: string;
  /** ISO date and time. */
  createdAt: string;
  /** ISO date and time. */
  updatedAt: string;
}

/** What anyone can see at `/u/:username`. */
export interface Profile {
  username: string;
  displayName: string | null;
  avatarUrl: string | null;
  /** When the account was made. ISO date and time. */
  createdAt: string;
  /** Public tabs only, last edited first. */
  tabs: ProfileTab[];
}

/** The answer to "is this username free?" while signing up. */
export interface UsernameAvailability {
  available: boolean;
}
