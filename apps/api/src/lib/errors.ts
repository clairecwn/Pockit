import type { ZodTypeAny, z } from "zod";

/** Error with an HTTP status and a stable machine code. Messages must never contain secrets or upstream URLs. */
export class AppError extends Error {
  constructor(
    readonly status: 400 | 404 | 413 | 422 | 429 | 500 | 502 | 503 | 504,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export function parseOrThrow<S extends ZodTypeAny>(schema: S, data: unknown): z.infer<S> {
  const r = schema.safeParse(data);
  if (!r.success) {
    const msg = r.error.issues.map((i) => `${i.path.join(".") || "input"}: ${i.message}`).join("; ");
    throw new AppError(400, "invalid_request", msg);
  }
  return r.data;
}
