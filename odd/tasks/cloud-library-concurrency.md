# Cloud library concurrency (RT-003)

Branch: `feat/cloud-library-concurrency` · Delivery: `ask-on-risk`, chose single PR with `size:exception` (746 changed lines) · Test runner: `pnpm -r test` (vitest) · High risk: item 1 (persisted data), item 3 (shared contract) · Route: inline, dependent units.

Make the snapshot write of the online library safe: a client that has not seen the latest
server revision must not be able to overwrite another device's changes.

## Specs

- **S1.** `PUT /api/cloud/library` must compare the caller's `baseRevision` with the stored
  revision. A mismatch fails with `409 CONFLICT` and a body that carries the current
  snapshot (`current.songs`, `current.setlists`, `current.revision`); nothing is written.
  This is the fix for RT-003 ("El snapshot completo pisa cambios de otro dispositivo").
- **S2.** `GET /api/cloud/library` returns `revision` (an opaque string; `""` when the user
  has never saved). `updatedAt` stays as today.
- **S3.** The shared contract lives in `packages/contracts`: `CloudLibraryBodySchema`
  accepts an optional `baseRevision` (default `""`) and `CloudLibrarySnapshot` includes
  `revision: string`.
- **S4.** The web client merges the conflict snapshot into the local state and retries the
  save, bounded to 3 attempts. When the bound is exhausted the existing
  `cloud.error` notice and `status: "error"` are used; no new UI strings.
- **S5.** Local mode is unchanged: `AUTH_MODE=none` still answers `404 CLOUD_DISABLED` and
  never touches Firestore.
- **S6.** Documentation reflects the new contract: `docs/engineering/05-catalogo-api.md`,
  `docs/engineering/03-modelo-dominio.md` and RT-003 in `docs/engineering/12-matriz-riesgos.md`.
- **S7.** Merge semantics do not change: songs by `sourceKey`, newest `updatedAt` wins;
  setlists by `id`.

## Acceptance criteria (per spec)

- S1: stale write → 409 with `current`; stored data unchanged; matching write → 200. Covered
  by `apps/server/tests/cloud-library.test.ts`.
- S2: fresh library returns `revision: ""`; after a write it changes. Covered by the same file.
- S3: `CloudLibraryBodySchema.parse({songs:[],setlists:[]}).baseRevision === ""` and
  `CloudLibraryBodySchema.parse({...,baseRevision:'r1'}).baseRevision === "r1"`.
- S4: conflict merge + retry ends `saved` and calls `onMerge` with the union; exhausted
  retries end `error` with one warning. Covered by `apps/web/tests/cloud-hook.test.tsx` and
  `apps/web/tests/api.test.ts`.
- S5: existing test "is disabled in local mode" keeps passing.
- S6: docs updated in the same feature.
- S7: `apps/web/tests/cloud-merge.test.ts` unchanged and green.

## Tasks

| ID | Specs | Route | Status | Commit / evidence |
|----|-------|-------|--------|-------------------|
| T1 | S3 | inline | done | 9197add |
| T2 | S1, S2 | inline | done | 86f62ab, correction 27ebaa2 |
| T3 | S4 | inline | done | web 454 tests, e2e chromium 40 passed |
| T4 | S6 | inline | done | API catalog, domain model, risk matrix, README, PRODUCT |

## Log

- **L1.** User: "¿Qué mejoras se pueden realizar?" — then, after the prioritized list,
  user: "sí", accepting the recommendation to start with RT-003.
- **L2.** Audit evidence: `PUT /api/cloud/library` calls `store.replace()` with the whole
  snapshot (`apps/server/src/routes/cloud-library.ts:44`); the merge by `updatedAt` only
  happens in the browser when loading (`apps/web/src/sync/useCloudLibrary.ts:60-68`), so a
  second device that saved after that load is overwritten silently.
- **L3.** Design decision: revision-based optimistic concurrency over per-resource
  endpoints. Same round-trip count in the happy path, no new routes, and the client already
  owns the merge function that a 409 needs. Firestore gate: a transaction on the user root
  document bumps `revision`; the data batches run after the gate, as they already did.
- **L4.** `baseRevision` is optional in the schema and defaults to `""`, so an old client
  without the field cannot silently overwrite a non-empty library: it receives 409 instead.
- **L5.** Independent verifier (`gentle-ai-verify`) did not complete: the runtime reported
  "Free usage limit reached". The native 3-lens review (`review-risk`, `review-resilience`,
  `review-reliability`) did run and is the outside view for this branch.
- **L6.** Native review found the Firestore gate was not atomic with the collection writes
  (R1-001, R1-002, R3-001, R4-1, corroborated by the refuter). Correction in commit
  `27ebaa2`: `FirestoreCloudLibraryStore` stages the next snapshot under its own revision,
  flips the root pointer in the transaction only after every item exists, filters reads by
  the root revision and retries on a moving pointer. Validator passed and the approval was
  acknowledged (authority burned, lineage `review-f408f5cfe0eb3ca4`).
- **L7.** Advisory, non-blocking follow-ups from the same review: `clear()` leaves a
  non-empty revision in Firestore but `''` in memory; no unit test constructs
  `FirestoreCloudLibraryStore`; the debounced-conflict test uses real timers; a 409 whose
  body fails validation consumes the response before the fallback error parse. Do not reopen
  this review for them.
- **L8.** User authorized publication ("hazlo"). Chain strategy asked once (`ask-on-risk`,
  746 changed lines > 400): user chose a single PR with `size:exception`. Pushed
  `feat/cloud-library-concurrency` and opened one PR to `main`.
