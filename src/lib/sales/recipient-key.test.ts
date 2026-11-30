import assert from "node:assert/strict";
import { test } from "node:test";
import { RECIPIENT_PREFIX, recipientKey } from "./recipient-key";

test("one address, one throttle key, in any case; the address itself is not in it", () => {
  const key = recipientKey("ahmed@example.com");
  assert.equal(key, recipientKey(" Ahmed@Example.COM "));
  assert.notEqual(key, recipientKey("sara@example.com"));
  assert.match(key ?? "", new RegExp(`^${RECIPIENT_PREFIX}[0-9a-f]{32}$`));
  for (const none of [null, undefined, "", "  "]) assert.equal(recipientKey(none), null);
});
