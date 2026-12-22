# Task 2 report — Enforce immutability and result exception

## Status

Complete. Closed-contest mutation guards are enforced server-side after loading the
contest state, while result operations remain available for explicitly closed
contests.

## Changes

- `src/actions/concursos.ts`
  - `updateConcurso` rejects contests with `cerradoEn`.
  - `deleteConcurso` rejects contests with `cerradoEn` before touching files.
- `src/actions/postulantes.ts`
  - New inscriptions reject contests with `cerradoEn`.
  - Applicant deletion loads the related contest and rejects it when closed.
- `src/actions/observaciones.ts`
  - Observation updates load the related contest and reject closed contests.
- `src/actions/documentos-postulante.ts`
  - Applicant document uploads/replacements load `cerradoEn` and reject closed
    contests before PDF validation or disk writes.
- `src/actions/jurados.ts`
  - Sending applications to jurors now requires explicit `cerradoEn`; a
    date-derived closed status alone is insufficient.
- `src/lib/resultados.ts` and `src/actions/resultados.ts`
  - Result publication accepts the persisted closed state as an explicit
    exception, including replacement/publication after closure.
- Focused action tests cover every blocked mutation and result publication after
  explicit closure.

Existing ADMIN/USER authorization checks were preserved.

## Verification

- Targeted tests:
  - `npx vitest run src/actions/concursos.test.ts src/actions/postulantes.test.ts src/actions/observaciones.test.ts src/actions/documentos-postulante.test.ts src/actions/jurados.test.ts src/actions/resultados.test.ts src/lib/resultados.test.ts`
  - 7 files, 85 tests passed.
- Full tests:
  - `npm test`
  - 23 files, 186 tests passed.
- TypeScript:
  - `npx tsc --noEmit` passed.
- Production build:
  - `npm run build` passed.
- Prisma:
  - `DATABASE_URL='postgresql://user:pass@localhost:5432/db' npx prisma validate` passed.
- `git diff --check` passed.

The first full test run had one non-deterministic duplicate generated-code
failure; rerunning the unchanged suite passed all 186 tests.

## Commit

The implementation is committed as:

`feat: enforce closed contest mutation guards`

## Concerns

- Vitest emits the existing Vite `configLoader: 'native'` warning.
- Prisma validation requires `DATABASE_URL` in the environment; validation was
  run with a syntactically valid placeholder URL.
