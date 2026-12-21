# Task 3 report — Enlaces firmados y descarga de documentos

## Status

Completed.

## Implemented

- Added `src/lib/enlaces-jurados.ts` with:
  - 20-day exact expiry via `VIGENCIA_JURADOS_MS`.
  - Versioned (`v1`) HMAC-SHA256 payloads containing postulante ID, document field, and expiry.
  - `timingSafeEqual` signature validation.
  - `AUTH_SECRET` validation.
  - Allow-list validation through `CAMPOS_DOCUMENTO_AUXILIAR`.
  - Rejection of malformed, altered, and expired links.
  - URL generation using `exp` and `t` query parameters.
- Added the public route
  `src/app/api/jurados/documentos/[postulanteId]/[campo]/route.ts`.
  - Validates the bearer token before querying the database or reading storage.
  - Resolves document paths only through the established field map.
  - Returns 401 for invalid links and 404 for missing postulantes/documents.
  - Returns PDFs inline with `Cache-Control: private, no-store`.
  - Does not expose storage paths or permanent links.
- Added crypto and route tests covering valid links, expiry, malformed expiry,
  altered inputs, missing secret, URL generation, pre-lookup rejection, PDF
  response behavior, and missing postulantes.

## Verification

- `npx vitest run src/lib/enlaces-jurados.test.ts 'src/app/api/jurados/documentos/[postulanteId]/[campo]/route.test.ts'`
  - 2 files, 9 tests passed.
- `npm test`
  - 21 files, 156 tests passed.
- `npx tsc --noEmit`
  - Passed.
- `npm run build`
  - Passed; route included as
    `/api/jurados/documentos/[postulanteId]/[campo]`.
- `git diff --check`
  - Passed.

## Concerns

- Vitest and Next.js emit an existing Vite config warning about CommonJS/ESM
  config loading; it does not affect test or build success.
