# Task 1 report — State, migration, and closure rules

## Implemented

- Added `Concurso.cerradoEn`, `Concurso.documentosPublicos`, and
  `Concurso.documentosPublicosVersion` to `prisma/schema.prisma`.
- Added migration
  `prisma/migrations/20261222130000_cierre_y_visibilidad_documentos/migration.sql`.
  The new columns use nullable/default-safe definitions so existing rows receive
  `cerradoEn = NULL`, `documentosPublicos = false`, and
  `documentosPublicosVersion = 0`.
- Updated `isConcursoActivo` to return `false` for manually closed contests.
- Added the ADMIN-only `cerrarConcurso(id)` action. It rejects missing,
  already-closed, and not-yet-expired contests, persists the closure timestamp,
  records `CERRAR` audit data, and revalidates the admin/public paths.
- Added ADMIN-only `habilitarDocumentosPublicos(id)` and
  `inhabilitarDocumentosPublicos(id)` actions. They require a manual closure,
  toggle visibility, increment `documentosPublicosVersion` on every toggle
  (invalidating old links when disabled), record audit data, and revalidate paths.
- Added focused tests for manual closure state, close timing, already-closed and
  missing contests, admin authorization, and visibility version increments.
- Added audit action labels for the new operations.

## Verification

- RED check: the new manual-closure status test failed before implementation as
  expected.
- Targeted tests: passed — 2 files, 27 tests.
- Full tests: passed — 23 files, 178 tests.
- Prisma validation: passed with a temporary `DATABASE_URL` supplied to the
  command. The first validation attempt without `DATABASE_URL` failed only
  because the environment variable was absent.
- TypeScript: `npx tsc --noEmit` passed.
- Production build: `npm run build` passed.
- `git diff --check` passed.

## Notes / concerns

- Vitest emits the existing Vite `configLoader: 'native'` compatibility warning;
  it does not affect test results.
- This task intentionally does not add public routes, UI, link-serving logic,
  or broad immutability guards.
