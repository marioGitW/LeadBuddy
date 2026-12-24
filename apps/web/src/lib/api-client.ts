import type { ApiError } from "@/lib/api";

const UNKNOWN_ERROR = "Нешто тргна наопаку. Обидете се повторно.";

/** Calls our own API from the browser. Returns null on success, else the error to show. */
export async function sendJson(
  method: "POST" | "PUT" | "PATCH",
  url: string,
  body: unknown,
): Promise<ApiError | null> {
  try {
    const response = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (response.ok) return null;
    const failure = (await response.json()) as Partial<ApiError>;
    return { error: failure.error ?? UNKNOWN_ERROR, fields: failure.fields };
  } catch {
    // No connection, or a server error without a JSON body.
    return { error: UNKNOWN_ERROR };
  }
}
