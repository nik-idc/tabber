import {
  AVATAR_FORMATS_TEXT,
  AVATAR_TYPES,
  MAX_DISPLAY_NAME_LENGTH,
} from "@tabber/shared/users";
import { useEffect, useRef, useState } from "react";
import { Link, useFetcher } from "react-router";
import type { User } from "../data/account";
import type { settingsAction } from "../pages/SettingsPage";
import { cn } from "../utils/cn";
import { Avatar } from "./Avatar";
import { AvatarCropper } from "./AvatarCropper";
import { PAGE_BUTTON_CLASS, PRIMARY_BUTTON_CLASS } from "./TabsPageLayout";
import { TextField } from "./TextField";

/**
 * The largest file that can be picked. Only the cropped square is uploaded,
 * so this just keeps the browser from opening something huge.
 */
const MAX_PICKED_BYTES = 20 * 1024 * 1024;

/** The logged-in user's picture and display name, on the Settings page. */
export function ProfileSettings({ user }: { user: User }) {
  return (
    <section className="flex flex-col gap-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold">Profile</h2>
        <Link
          to={`/u/${user.username}`}
          className="text-sm text-accent hover:underline"
        >
          View your profile
        </Link>
      </div>
      <PictureSetting avatarUrl={user.avatarUrl} />
      <DisplayNameSetting displayName={user.displayName} />
    </section>
  );
}

function PictureSetting({ avatarUrl }: { avatarUrl: string | null }) {
  // Two fetchers, so removing doesn't clear an upload's error, and the
  // other way around.
  const upload = useFetcher<typeof settingsAction>();
  const remove = useFetcher<typeof settingsAction>();
  const fileInputRef = useRef<HTMLInputElement>(null);
  // The picked image, while it's being cropped.
  const [pickedUrl, setPickedUrl] = useState<string | null>(null);
  const [pickError, setPickError] = useState<string | null>(null);

  // An object URL keeps the file in memory until it's revoked. This runs
  // when another file is picked or the component goes away.
  useEffect(() => {
    if (!pickedUrl) return;
    return () => URL.revokeObjectURL(pickedUrl);
  }, [pickedUrl]);

  const isUploading = upload.state !== "idle";
  const uploadError = upload.data?.error;
  // The cropper closes once the upload worked.
  const uploaded = !isUploading && upload.data?.error === null;
  const isCropping = pickedUrl !== null && !uploaded;

  function pick(file: File | undefined) {
    if (!file) return;
    if (!AVATAR_TYPES.includes(file.type)) {
      setPickError(`Choose a ${AVATAR_FORMATS_TEXT} image.`);
      return;
    }
    if (file.size > MAX_PICKED_BYTES) {
      setPickError("Choose an image under 20 MB.");
      return;
    }
    setPickError(null);
    // Forgets the last upload's result, which would close the cropper.
    upload.reset();
    setPickedUrl(URL.createObjectURL(file));
  }

  return (
    <fieldset>
      <legend className="mb-3 font-semibold">Picture</legend>
      {/* A dialog: it shows on top of the page. */}
      {isCropping && (
        <AvatarCropper
          imageUrl={pickedUrl}
          isSaving={isUploading}
          error={uploadError ?? undefined}
          onSave={(image) => {
            const form = new FormData();
            form.set("intent", "avatar");
            form.set("avatar", image);
            void upload.submit(form, {
              method: "post",
              encType: "multipart/form-data",
            });
          }}
          onCancel={() => setPickedUrl(null)}
        />
      )}
      <div className="flex items-center gap-4">
        <Avatar src={avatarUrl} className="w-24" />
        <div className="flex flex-col items-start gap-2">
          <div className="flex flex-wrap gap-3">
            {/* The file input is hidden; the button opens its file picker. */}
            <input
              ref={fileInputRef}
              type="file"
              accept={AVATAR_TYPES.join(",")}
              hidden
              onChange={(event) => {
                pick(event.target.files?.[0]);
                // Lets you pick the same file again.
                event.target.value = "";
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className={PAGE_BUTTON_CLASS}
            >
              {avatarUrl ? "Change picture" : "Upload picture"}
            </button>
            {avatarUrl && (
              <remove.Form method="post">
                <input type="hidden" name="intent" value="remove-avatar" />
                <button
                  type="submit"
                  disabled={remove.state !== "idle"}
                  className={cn(PAGE_BUTTON_CLASS, "text-danger")}
                >
                  Remove
                </button>
              </remove.Form>
            )}
          </div>
          <p className="text-sm text-muted">
            {AVATAR_FORMATS_TEXT}. Shown to everyone.
          </p>
          {(pickError ?? remove.data?.error) && (
            <p role="alert" className="text-sm text-danger">
              {pickError ?? remove.data?.error}
            </p>
          )}
        </div>
      </div>
    </fieldset>
  );
}

function DisplayNameSetting({ displayName }: { displayName: string | null }) {
  const fetcher = useFetcher<typeof settingsAction>();
  const isSaving = fetcher.state !== "idle";
  const saved = !isSaving && fetcher.data?.error === null;

  return (
    <fetcher.Form method="post" className="flex flex-col gap-2">
      <input type="hidden" name="intent" value="display-name" />
      <div className="flex flex-wrap items-start gap-3">
        <TextField
          label="Display name"
          name="displayName"
          hint="Shown above your username. Leave it empty to show only your username."
          defaultValue={displayName ?? ""}
          maxLength={MAX_DISPLAY_NAME_LENGTH}
          className="w-full max-w-sm"
        />
        {/* `mt-6`: lines the button up with the input, below its label. */}
        <button
          type="submit"
          disabled={isSaving}
          className={cn(PRIMARY_BUTTON_CLASS, "mt-6")}
        >
          {isSaving ? "Saving…" : "Save"}
        </button>
      </div>
      {/* Announced by screen readers when it appears. */}
      <p aria-live="polite" className="text-sm">
        {saved && <span className="text-muted">Saved.</span>}
        {fetcher.data?.error && (
          <span className="text-danger">{fetcher.data.error}</span>
        )}
      </p>
    </fetcher.Form>
  );
}
