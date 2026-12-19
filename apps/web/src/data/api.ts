// Requests to the API, shared by the account and tab modules.

/** A failed request, with the API's message and one message per field. */
export class ApiError extends Error {
  readonly status: number;
  readonly fieldErrors: Record<string, string>;

  constructor(
    message: string,
    status: number,
    fieldErrors: Record<string, string> = {},
  ) {
    super(message);
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

/** Status 0: the request never got an answer. */
const OFFLINE = new ApiError("Can't reach the server. Try again later.", 0);

/** Messages for answers whose own message isn't meant for people. */
const STATUS_MESSAGES: Record<number, string> = {
  413: "This tab is too big to save.",
};

/**
 * Sends a request to the API. `path` starts after `/api`. A `body` is sent
 * as JSON; with `zip`, it's also compressed, which makes big scores much
 * smaller to upload. Throws ApiError if the request fails.
 */
export async function apiRequest(
  method: string,
  path: string,
  options: { body?: unknown; zip?: boolean } = {},
): Promise<Response> {
  const { body, zip = false } = options;
  const headers: Record<string, string> = {};
  let payload: BodyInit | undefined;
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    payload = JSON.stringify(body);
    if (zip) {
      headers["Content-Encoding"] = "gzip";
      payload = await gzip(payload);
    }
  }

  let response: Response;
  try {
    // The browser sends the session cookie by itself.
    response = await fetch(`/api${path}`, { method, headers, body: payload });
  } catch {
    throw OFFLINE;
  }
  if (!response.ok) {
    const data = (await response.json().catch(() => ({}))) as {
      message?: unknown;
      errors?: Record<string, string>;
    };
    throw new ApiError(
      STATUS_MESSAGES[response.status] ??
        (typeof data.message === "string"
          ? data.message
          : "Something went wrong. Try again."),
      response.status,
      data.errors,
    );
  }
  return response;
}

/**
 * Compresses text with gzip, using the browser's built-in CompressionStream.
 * Scores are repetitive JSON, so they often shrink to a tenth or less.
 */
async function gzip(text: string): Promise<Blob> {
  const stream = new Blob([text])
    .stream()
    .pipeThrough(new CompressionStream("gzip"));
  return new Response(stream).blob();
}
