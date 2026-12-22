# Task 3 report — Permanent revocable public links

## Implemented

- Added `src/lib/enlaces-publicos.ts`:
  - HMAC-SHA256 bearer tokens using `AUTH_SECRET`.
  - Payload includes protocol version, contest ID, applicant ID, allow-listed document field, and `documentosPublicosVersion`.
  - No time-based expiration.
  - URL helper for `/api/publico/documentos/...` with the signed version and token.
- Added the unauthenticated public PDF route:
  - Validates the allow-listed field and signature before database/storage access.
  - Checks contest closure, enabled public visibility, and current version.
  - Verifies the applicant-to-contest relationship before reading storage.
  - Returns PDFs inline with `Cache-Control: private, no-store`.
  - Does not expose stored filesystem/object-storage paths.
- Added unit and route tests for valid links, tampering, version revocation, disabled visibility, open contests, wrong relationships, missing applicants/documents, invalid fields, and response headers.

## Verification

- Targeted tests: **11 passed**
- Full test suite: **25 files, 197 tests passed**
- TypeScript: `npx tsc --noEmit` passed
- Next build: `DATABASE_URL='postgresql://user:pass@localhost:5432/test' npm run build` passed
- Prisma validation: `DATABASE_URL='postgresql://user:pass@localhost:5432/test' npx prisma validate` passed
- `git diff --check` passed

The test runner emits the existing Vite `configLoader: 'native'` deprecation warning. Prisma commands require `DATABASE_URL`; validation/build were run with a non-connecting placeholder URL.
