# Cierre y visibilidad pública de documentos Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add manual contest closure and revocable bearer links for applicant PDFs visible only from the ADMIN panel.

**Architecture:** Persist closure and visibility state on `Concurso`. Block every mutable applicant/contest operation in server actions once closed, while keeping result operations available. Add a separate HMAC route for non-expiring bearer links whose version is incremented whenever visibility changes.

**Tech Stack:** Next.js 16.5.1, Prisma 5/PostgreSQL, Server Actions, NextAuth, HMAC-SHA256, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-22-cierre-y-visibilidad-design.md`

## Global Constraints

- Closure is allowed only after `fechaCierre`.
- Closed contests block new applications and operational changes.
- Result upload/publication remains available.
- Public links are bearer links, shown only to ADMIN, revocable immediately by version.
- Juror links remain separate and expire after 20 days.
- Public routes validate contest binding before reading storage.

---

### Task 1: State, migration, and closure rules

**Files:** `prisma/schema.prisma`, new migration, `src/lib/concurso-status.ts`, tests, contest action tests.

- [ ] Add `cerradoEn DateTime?`, `documentosPublicos Boolean @default(false)`, and `documentosPublicosVersion Int @default(0)`.
- [ ] Write failing tests for close-after-deadline, open contest rejection, and closed status.
- [ ] Add `cerrarConcurso(id)` requiring ADMIN, setting `cerradoEn` and auditing.
- [ ] Add `habilitarDocumentosPublicos` and `inhabilitarDocumentosPublicos`, requiring ADMIN, closed contest, incrementing version and auditing.
- [ ] Make `isConcursoActivo` return false when `cerradoEn` is set.
- [ ] Run focused tests, Prisma validation, commit.

### Task 2: Enforce immutability and result exception

**Files:** `src/actions/concursos.ts`, `src/actions/postulantes.ts`, `src/actions/observaciones.ts`, `src/actions/documentos-postulante.ts`, `src/actions/resultados.ts`, related tests.

- [ ] Write failing tests proving closed contests reject edit/delete/new application/observations/document uploads.
- [ ] Implement server-side guards that reload the contest and reject closed state.
- [ ] Keep result upload/replace/publish/unpublish available after closure.
- [ ] Ensure juror sending requires explicit closed state.
- [ ] Run full tests and commit.

### Task 3: Permanent revocable public links

**Files:** `src/lib/enlaces-publicos.ts`, tests, public route, `src/lib/jurados-email.ts` only if shared helpers require adjustment.

- [ ] Write failing tests for signed contest-bound links, invalid version, disabled visibility, wrong contest, wrong applicant, and allowed fields.
- [ ] Implement HMAC payload `v1:concursoId:postulanteId:campo:documentosPublicosVersion`.
- [ ] Add route `/api/publico/documentos/[concursoId]/[postulanteId]/[campo]` returning PDF inline only when closed and visible.
- [ ] Verify relation before `leerPdf`; use private no-store cache headers.
- [ ] Generate links only for ADMIN panel rendering; never put them in public listing or juror mail.
- [ ] Run targeted tests and commit.

### Task 4: Admin UI and documentation

**Files:** contest list/detail pages, new client buttons, README/API docs.

- [ ] Add ADMIN-only “Cerrar concurso” button only after `fechaCierre`.
- [ ] Add ADMIN-only “Habilitar visibilidad” / “Inhabilitar visibilidad” button.
- [ ] Show permanent document links only when closed and visibility enabled.
- [ ] Explain bearer-link confidentiality and immediate revocation in the UI.
- [ ] Document the state machine and result exception.
- [ ] Run `npm test`, `npx tsc --noEmit`, `npm run build`, Prisma validation and diff check.
- [ ] Commit and review the whole feature.
