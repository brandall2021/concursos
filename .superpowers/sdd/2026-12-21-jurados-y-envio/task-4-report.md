# Informe Task 4 — Plantilla y envío de correo a jurados

## Estado

Implementado y verificado.

## Cambios realizados

- `src/lib/jurados-email.ts`
  - Define `JuradoMailInput` y `PostulanteMailData`.
  - Implementa `construirCorreoJurados`.
  - Implementa `enviarCorreoJurados`.
  - Envía a los tres jurados indicados, incluyendo expediente, cargo, dedicación y todos los postulantes.
  - Incluye datos de identificación y enlaces firmados únicamente para documentos con path almacenado.
  - Incluye `formularioJtp` cuando existe, sin exigir una nota separada.
  - Genera URLs nuevas en cada construcción mediante `urlDocumentoJurado`; las URLs tienen la vigencia definida por esa función (20 días).
  - No registra credenciales, tokens, URLs firmadas ni payloads.

- `src/lib/email.ts`
  - Agrega `CorreoTexto` y `enviarCorreoTexto`.
  - Reutiliza el transporte Nodemailer y la configuración SMTP existentes, sin duplicar credenciales.

- `src/lib/jurados-email.test.ts`
  - Verifica destinatarios, asunto y contenido del concurso.
  - Verifica todos los datos y documentos de postulantes.
  - Verifica comportamiento condicional de documentos y formulario JTP.
  - Verifica que dos construcciones generen URLs nuevas.
  - Verifica el envío mediante el transporte existente, la ausencia de secretos en logs y el no envío sin SMTP configurado.

## Verificaciones

- Prueba dirigida: `npm test -- src/lib/jurados-email.test.ts` — 5/5 tests.
- Suite completa: `npm test` — 22 archivos, 161 tests aprobados.
- TypeScript: `npx tsc --noEmit` — aprobado.
- Build: `npm run build` — aprobado.
- Higiene del diff: `git diff --check` — aprobado.

La suite muestra el warning existente de Vitest sobre `configLoader: 'native'`; no afecta el resultado.
