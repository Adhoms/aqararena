import { createHash } from "node:crypto";
import { emailKey } from "./clients";

/** The throttle keys of the addresses offers are emailed to (offer-actions.ts); the erasure clears a client's (client-erasure.ts). */
export const RECIPIENT_PREFIX = "offer-email-to:";

/** An address as a throttle key: hashed, so the address itself is never stored there. Null without one. */
export function recipientKey(email: string | null | undefined): string | null {
  const key = emailKey(email);
  return key && RECIPIENT_PREFIX + createHash("sha256").update(key).digest("hex").slice(0, 32);
}
