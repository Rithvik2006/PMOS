import type { z } from "zod";

// A raw ZodError thrown from a Server Action fails to round-trip over the
// Flight/RSC response — the client never gets a normal rejected promise, so
// the calling component's try/catch never runs (surfaces to the user as a
// hard crash — minified React error #441 — instead of a toast). Converting
// to a plain Error here keeps the message but stays serializable.
export function parseOrThrow<T extends z.ZodTypeAny>(schema: T, values: unknown): z.infer<T> {
  const result = schema.safeParse(values);
  if (!result.success) {
    throw new Error(result.error.issues[0]?.message ?? "Invalid input");
  }
  return result.data;
}
