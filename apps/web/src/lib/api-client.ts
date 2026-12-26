import type { ApiError } from "@/lib/api";

const UNKNOWN_ERROR = "Нешто тргна наопаку. Обидете се повторно.";

type Method = "POST" | "PUT" | "PATCH" | "DELETE";

/** Calls our own API from the browser. Returns null on success, else the error to show. */
export async function sendJson(
  method: Method,
  url: string,
  body?: unknown,
): Promise<ApiError | null> {
  const result = await requestJson<unknown>(method, url, body);
  return "failure" in result ? result.failure : null;
}

/** The same, for a call whose answer is needed. `data` is null when the answer is empty. */
export async function requestJson<Data>(
  method: Method,
  url: string,
  body?: unknown,
): Promise<{ data: Data | null } | { failure: ApiError }> {
  try {
    const response = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (response.ok) {
      const text = await response.text();
      return { data: text ? (JSON.parse(text) as Data) : null };
    }
    const failure = (await response.json()) as Partial<ApiError>;
    return { failure: { ...failure, error: failure.error ?? UNKNOWN_ERROR } };
  } catch {
    // No connection, or a server error without a JSON body.
    return { failure: { error: UNKNOWN_ERROR } };
  }
}
