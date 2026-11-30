import assert from "node:assert/strict";
import { test } from "node:test";
import { DELETED_CLIENT_NAME } from "./clients";
import { asSnapshot, eraseSnapshotClient, SNAPSHOT_VERSION } from "./offer-snapshot";

test("a stored snapshot is read back only when it has this version's shape", () => {
  const good = { v: SNAPSHOT_VERSION, listPrice: 1, price: 1, schedule: { rows: [] }, plan: { fingerprint: "x" }, unit: {}, project: {}, developer: {}, salesperson: {}, client: {} };
  assert.equal(asSnapshot(good), good);
  for (const bad of [null, 1, "x", {}, { ...good, v: 2 }, { ...good, schedule: null }]) assert.equal(asSnapshot(bad), null);
});

test("erasing the client leaves no name or phone in an offer's snapshot, and nothing else changes", () => {
  const snap = { v: SNAPSHOT_VERSION, price: 1, client: { name: "أحمد علي", phone: "01012345678" }, salesperson: { nameAr: "سارة", phone: "01000000000" } };
  const erased = eraseSnapshotClient(snap) as typeof snap;
  assert.deepEqual(erased.client, { name: DELETED_CLIENT_NAME, phone: null });
  assert.deepEqual(erased.salesperson, snap.salesperson);
  assert.equal(erased.price, 1);
  assert.doesNotMatch(JSON.stringify(erased), /أحمد|01012345678/);
  // A snapshot this code can't read (an old shape) still loses its client fields.
  assert.deepEqual(eraseSnapshotClient({ v: 0, client: { name: "x", phone: "y", email: "z" } }), { v: 0, client: { name: DELETED_CLIENT_NAME, phone: null } });
  assert.equal(eraseSnapshotClient(null), null);
});
