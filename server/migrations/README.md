# Migrations — Quick Note App server

No migration has been needed yet, and no runner is wired in. This file is
the agreed approach for the first schema change that existing notes must
survive, so it is designed once instead of improvised under pressure.
Full context: [`../DATABASE.md`](../DATABASE.md#migrations).

## Convention

- One file per migration in this folder: `NNNN-short-name.js`
  (zero-padded, monotonically increasing, never renumbered or edited after
  it has run anywhere). This server is ESM, so migrations use
  `export async function up(db) {}` / `export async function down(db) {}`.
- `db` is the native MongoDB driver `Db` object (not Mongoose models — a
  migration must keep working after the app schema moves on).
- Applied migrations are recorded in a `_migrations` collection
  (`{ name, appliedAt }`). The runner (to be added with the first real
  migration) applies pending files in name order, records each only after
  it succeeds, and refuses to run if a recorded migration file is missing.
- Index changes normally go through `npm run db:indexes -- --apply`, not
  migrations — unless the index depends on backfilled data (backfill first,
  then index).

## Rules

1. **Expand → dual-write → backfill → switch reads → contract.** Add the
   new field, have new code write both shapes, backfill, switch reads,
   remove the old shape in a *later* migration/deploy. Track the old-shape
   document count until it is measured zero. The frontend
   mirrors the note shape, so a note-field change is also a sync-protocol
   change: additive optional fields only, backward-compatible with
   already-deployed clients.
2. **Do not touch `updatedAt`/`version` in a backfill** unless that is the
   explicit point of the migration. Bumping `updatedAt` makes every
   migrated note look newly edited to delta sync (full re-download for
   every client) and can flip last-write-wins outcomes against offline
   edits. State in the file header that both are left untouched.
3. **Idempotent and batched backfills.** Filter excludes already-migrated
   documents, write with `bulkWrite` in batches, so a crashed migration is
   safely re-run.
4. **Reversible where practical.** `down` undoes `up` for additive changes.
   For destructive steps, say so in the file header and rely on the
   pre-migration backup instead of pretending reversibility.
5. **Backup first** for anything that drops or rewrites data; rehearse on a
   restored staging copy (see DATABASE.md restore drill). Notes are
   irreplaceable user data.
6. **Dry-run first.** Log how many documents would be touched before
   touching them; run against staging and read the numbers.

## Template

```js
// 0001-example-add-field.js
// Expand step: adds `exampleField` derived from `existingField`.
// Leaves updatedAt/version untouched. Reversible; safe to re-run.
export async function up(db) {
  const filter = { exampleField: { $exists: false } };
  const total = await db.collection('qnnotes').countDocuments(filter);
  console.log(`[migration 0001] ${total} notes to backfill`);
  const cursor = db.collection('qnnotes').find(filter).batchSize(500);
  let ops = [];
  for await (const doc of cursor) {
    ops.push({
      updateOne: {
        filter: { _id: doc._id },
        update: { $set: { exampleField: doc.existingField } },
      },
    });
    if (ops.length === 500) {
      await db.collection('qnnotes').bulkWrite(ops, { ordered: false });
      ops = [];
    }
  }
  if (ops.length) await db.collection('qnnotes').bulkWrite(ops, { ordered: false });
}

export async function down(db) {
  await db.collection('qnnotes').updateMany({}, { $unset: { exampleField: '' } });
}
```

## Candidate first migrations (not scheduled)

- Dropping the unused text index if search stays substring-based (schema
  change + `db:indexes -- --apply`, no data migration).
- Composite delta-sync cursor support fields, if sync volume grows (see
  the pagination caveat in DATABASE.md).
