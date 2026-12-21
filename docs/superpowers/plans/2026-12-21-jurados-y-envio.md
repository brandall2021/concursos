# Jurados y envío seguro de postulaciones Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Asociar tres jurados a cada concurso y permitir a un administrador enviarles manualmente un correo único con todos los postulantes y enlaces PDF firmados por 20 días.

**Architecture:** Se agregará una relación Prisma `Concurso -> Jurado`, una capa de firma independiente para enlaces de documentos y una acción administrativa que consulta nuevamente todos los datos, genera el correo y registra auditoría. Las URLs firmadas serán credenciales portadoras: no exigirán sesión del panel, pero validarán HMAC, campo, postulante y vencimiento.

**Tech Stack:** Next.js 16.5.1 App Router, Server Actions, Prisma 5/PostgreSQL, NextAuth, Nodemailer, Vitest, HMAC-SHA256.

**Spec:** `docs/superpowers/specs/2026-12-21-jurados-y-envio-design.md`

## Global Constraints

- El formulario debe exigir exactamente tres jurados con nombre, apellido y email válido.
- El botón de envío solo estará disponible para `ADMIN`, con el concurso cerrado y al menos un postulante.
- Cada envío genera tokens nuevos; los anteriores siguen válidos hasta cumplir 20 días.
- No registrar tokens ni URLs completas en logs o auditoría.
- No exponer rutas de disco ni enlaces permanentes.
- Un fallo SMTP no debe borrar ni modificar postulaciones.
- Los tests, build y migraciones Prisma deben pasar antes de integrar.

---

### Task 1: Modelo Prisma y validación de jurados

**Files:**
- Create: `prisma/migrations/20261221120000_jurados_por_concurso/migration.sql`
- Modify: `prisma/schema.prisma`
- Create: `src/lib/jurados.ts`
- Test: `src/lib/jurados.test.ts`
- Modify: `src/actions/concursos.ts`
- Test: `src/actions/concursos.test.ts`

**Interfaces:**
- `type DatosJurado = { nombre: string; apellido: string; email: string }`
- `function parsearJurados(formData: FormData): DatosJurado[] | { error: string }`
- `function validarJurados(jurados: DatosJurado[]): { ok: true; jurados: DatosJurado[] } | { ok: false; error: string }`

- [ ] **Step 1: Escribir pruebas de validación**

Cubrir exactamente tres jurados, nombres vacíos, límites de longitud, emails
inválidos y normalización de correo a minúsculas.

```ts
it('acepta exactamente tres jurados y normaliza sus emails', () => {
  expect(validarJurados([
    { nombre: 'Ana', apellido: 'Pérez', email: 'ANA@EXAMPLE.COM' },
    { nombre: 'Luis', apellido: 'Sosa', email: 'luis@example.com' },
    { nombre: 'Marta', apellido: 'Díaz', email: 'marta@example.com' },
  ])).toEqual({ ok: true, jurados: expect.arrayContaining([
    expect.objectContaining({ email: 'ana@example.com' }),
  ]) })
})
```

- [ ] **Step 2: Ejecutar la prueba y comprobar el fallo**

Run: `npx vitest run src/lib/jurados.test.ts`

Expected: FAIL porque todavía no existen `validarJurados` ni el modelo asociado.

- [ ] **Step 3: Agregar el modelo y la migración**

Agregar `jurados Jurado[]` en `Concurso` y el modelo `Jurado` con `id`,
`concursoId`, `nombre`, `apellido`, `email`, `createdAt`, `updatedAt`,
índice por `concursoId` y cascada al borrar el concurso. La migración debe crear
la tabla, la FK y una restricción para evitar más de tres jurados por operación
de aplicación; la acción comprobará la cardinalidad dentro de una transacción.

- [ ] **Step 4: Implementar validación y persistencia atómica**

En `createConcurso` y `updateConcurso`, leer campos:
`jurado1Nombre`, `jurado1Apellido`, `jurado1Email` hasta `jurado3...`.
Validar antes de modificar la base. En una transacción, crear o reemplazar los
tres jurados junto con el concurso. En el alta, si falla la resolución o los
jurados, no dejar un concurso parcial.

- [ ] **Step 5: Ejecutar pruebas**

Run: `npx vitest run src/lib/jurados.test.ts src/actions/concursos.test.ts`

Expected: PASS, incluyendo que un concurso no puede guardarse con uno, dos o
cuatro jurados.

- [ ] **Step 6: Commit**

```bash
git add prisma/schema.prisma prisma/migrations src/lib/jurados.ts src/lib/jurados.test.ts src/actions/concursos.ts src/actions/concursos.test.ts
git commit -m "Agregar tres jurados por concurso"
```

### Task 2: Formularios de alta y edición de concursos

**Files:**
- Modify: `src/components/ConcursoForm.tsx`
- Modify: `src/app/admin/concursos/nueva/page.tsx`
- Modify: `src/app/admin/concursos/[id]/editar/page.tsx`
- Test: `src/components/ConcursoForm.test.tsx` (crear si no existe)

**Interfaces:**
- El componente recibirá `jurados: DatosJurado[]` en edición y renderizará
  siempre los grupos `jurado1`, `jurado2`, `jurado3`.

- [ ] **Step 1: Escribir pruebas del formulario**

Verificar que se muestran tres grupos y que cada uno contiene nombre, apellido
e email; en edición verificar que los valores existentes se cargan.

- [ ] **Step 2: Ejecutar la prueba y comprobar el fallo**

Run: `npx vitest run src/components/ConcursoForm.test.tsx`

Expected: FAIL porque el formulario actual no renderiza campos de jurados.

- [ ] **Step 3: Agregar la sección “Jurados”**

Usar los componentes `Input` existentes, `required` en los nueve campos,
`type="email"` en emails y texto explicativo de que recibirán la información
del concurso. No colocar secretos ni documentos en el navegador.

- [ ] **Step 4: Pasar datos de edición y conservar errores**

Incluir `concurso.jurados` en las consultas de las páginas de edición y
preservar los valores enviados cuando la Server Action devuelve un error.

- [ ] **Step 5: Ejecutar pruebas y build**

Run: `npx vitest run src/components/ConcursoForm.test.tsx && npm run build`

Expected: PASS y build exitoso.

- [ ] **Step 6: Commit**

```bash
git add src/components/ConcursoForm.tsx src/app/admin/concursos/nueva/page.tsx src/app/admin/concursos/[id]/editar/page.tsx src/components/ConcursoForm.test.tsx
git commit -m "Agregar jurados al formulario de concursos"
```

### Task 3: Enlaces firmados y descarga de documentos

**Files:**
- Create: `src/lib/enlaces-jurados.ts`
- Test: `src/lib/enlaces-jurados.test.ts`
- Create: `src/app/api/jurados/documentos/[concursoId]/[postulanteId]/[campo]/route.ts`

**Interfaces:**
- `const VIGENCIA_JURADOS_MS = 20 * 24 * 60 * 60 * 1000`
- `function crearTokenDocumento(input: { postulanteId: string; campo: CampoDocumentoAuxiliar; exp: number }): string`
- `function verificarTokenDocumento(input: { postulanteId: string; campo: string; exp: string; token: string; ahora?: number }): boolean`
- `function urlDocumentoJurado(baseUrl: string, postulanteId: string, campo: CampoDocumentoAuxiliar, ahora?: number): string`

- [ ] **Step 1: Escribir pruebas criptográficas**

Cubrir token válido, alteración de `postulanteId`, campo no permitido, expiración,
timestamp no entero, secreto ausente y tokens distintos entre dos envíos.

```ts
it('rechaza un enlace después de 20 días', () => {
  const ahora = Date.parse('2026-12-21T00:00:00Z')
  const url = urlDocumentoJurado('p-1', 'cv', 'https://concursos.face-unt.ar', ahora)
  const exp = new URL(url).searchParams.get('exp')!
  const token = new URL(url).searchParams.get('t')!
  expect(verificarTokenDocumento({ postulanteId: 'p-1', campo: 'cv', exp, token, ahora: ahora + VIGENCIA_JURADOS_MS + 1 })).toBe(false)
})
```

- [ ] **Step 2: Ejecutar la prueba y comprobar el fallo**

Run: `npx vitest run src/lib/enlaces-jurados.test.ts`

Expected: FAIL porque el módulo y la ruta no existen.

- [ ] **Step 3: Implementar HMAC y URLs**

Firmar una cadena versionada que incluya `postulanteId`, `campo` y `exp`.
Comparar la firma con `timingSafeEqual`, aceptar solo campos de
`CAMPOS_DOCUMENTO_AUXILIAR` y usar `AUTH_SECRET`.

- [ ] **Step 4: Implementar la ruta**

Validar token antes de consultar el archivo; consultar el postulante por ID,
resolver el path mediante el mapa existente, devolver PDF inline y
`Cache-Control: private, no-store`. Responder `401` para firma/expiración
inválida, `404` para postulante/documento inexistente y nunca devolver la ruta
interna.

- [ ] **Step 5: Ejecutar pruebas**

Run: `npx vitest run src/lib/enlaces-jurados.test.ts src/lib/uploads.test.ts`

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/lib/enlaces-jurados.ts src/lib/enlaces-jurados.test.ts src/app/api/jurados
git commit -m "Agregar enlaces temporales para documentos de jurados"
```

### Task 4: Plantilla y envío de correo a jurados

**Files:**
- Modify: `src/lib/email.ts`
- Create: `src/lib/jurados-email.ts`
- Test: `src/lib/jurados-email.test.ts`
- Modify: `src/lib/auditoria.ts`

**Interfaces:**
- `type JuradoMailInput = { concurso: ConcursoMailData; jurados: JuradoMailData[]; postulantes: PostulanteMailData[]; baseUrl: string }`
- `function construirCorreoJurados(input: JuradoMailInput): { to: string[]; subject: string; text: string; html?: string }`
- `function enviarCorreoJurados(input: JuradoMailInput): Promise<void>`

- [ ] **Step 1: Escribir pruebas de contenido**

Verificar tres destinatarios, expediente, datos de todos los postulantes, enlace
por cada documento y ausencia de tokens en logs/auditoría. Verificar que el
correo no se construye con postulantes de otro concurso.

- [ ] **Step 2: Ejecutar la prueba y comprobar el fallo**

Run: `npx vitest run src/lib/jurados-email.test.ts`

Expected: FAIL porque no existe la plantilla ni el envío.

- [ ] **Step 3: Implementar plantilla**

Extender el transporte Nodemailer existente sin duplicar configuración SMTP.
Usar `to: jurados.map(j => j.email)`, asunto institucional y texto claro.
Para cada postulante incluir nombre, DNI, email, código, fecha y enlaces de
documentos; usar `urlDocumentoJurado` para cada documento disponible.

- [ ] **Step 4: Mantener privacidad**

No imprimir el correo completo con datos personales en logs. El resultado de
la función no debe incluir secretos adicionales ni credenciales SMTP.

- [ ] **Step 5: Ejecutar pruebas**

Run: `npx vitest run src/lib/jurados-email.test.ts`

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/lib/email.ts src/lib/jurados-email.ts src/lib/jurados-email.test.ts
git commit -m "Agregar correo de documentación para jurados"
```

### Task 5: Acción administrativa y botón de envío

**Files:**
- Create: `src/actions/jurados.ts`
- Test: `src/actions/jurados.test.ts`
- Modify: `src/app/admin/concursos/[id]/postulantes/page.tsx`
- Create: `src/components/EnviarJuradosButton.tsx`

**Interfaces:**
- `function enviarPostulacionesAJurados(concursoId: string): Promise<{ success: true; cantidadPostulantes: number } | { error: string }>`

- [ ] **Step 1: Escribir pruebas de autorización y reglas**

Cubrir:

```ts
it('rechaza a USER')
it('rechaza concurso abierto')
it('rechaza concurso sin postulantes')
it('rechaza concurso sin exactamente tres jurados')
it('envía a los tres jurados y registra auditoría')
it('genera enlaces nuevos en cada envío')
```

Mockear Prisma, SMTP y reloj; no usar datos reales ni enviar correo en tests.

- [ ] **Step 2: Ejecutar la prueba y comprobar el fallo**

Run: `npx vitest run src/actions/jurados.test.ts`

Expected: FAIL porque la acción y el botón no existen.

- [ ] **Step 3: Implementar la acción**

Usar `requireAdmin`, cargar el concurso con sus tres jurados y postulantes,
comprobar `isConcursoActivo(concurso) === false`, validar SMTP y llamar a
`enviarCorreoJurados`. Generar URLs dentro de la acción para que cada llamada
produzca expiraciones/tokens nuevos. Registrar solo `concursoId`,
`cantidadPostulantes`, destinatarios y fecha de vencimiento.

- [ ] **Step 4: Implementar el botón**

Mostrarlo solo cuando la sesión sea `ADMIN`, el concurso esté cerrado y haya
postulantes. Exigir confirmación explícita, mostrar estado pendiente, resultado
exitoso y error de SMTP. No incluir datos de postulantes en props innecesarias.

- [ ] **Step 5: Ejecutar pruebas**

Run: `npx vitest run src/actions/jurados.test.ts src/lib/jurados-email.test.ts`

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/actions/jurados.ts src/actions/jurados.test.ts src/components/EnviarJuradosButton.tsx src/app/admin/concursos/[id]/postulantes/page.tsx
git commit -m "Agregar envío manual de postulaciones a jurados"
```

### Task 6: Integración, documentación y verificación final

**Files:**
- Modify: `README.md`
- Modify: `docs/api/README.md`
- Modify: `.env.example` only if the implementation adds a new variable
- Test: all existing tests

- [ ] **Step 1: Documentar operación**

Documentar alta de jurados, condición de concurso cerrado, reenvío con nuevos
enlaces, vigencia de 20 días, tratamiento confidencial del correo y necesidad
de SMTP configurado.

- [ ] **Step 2: Verificar migraciones**

Run: `npx prisma validate && npx prisma generate`

Expected: schema válido y cliente generado.

- [ ] **Step 3: Ejecutar suite y build**

Run: `npm test && npm run build`

Expected: todos los tests pasan y Next.js completa el build sin errores.

- [ ] **Step 4: Revisar seguridad**

Comprobar que:

- `USER` recibe `401/redirect` al invocar la acción de envío;
- los tokens no aparecen en logs ni auditoría;
- un enlace vencido devuelve `401`;
- un enlace de otro campo o postulante devuelve `401/404`;
- la migración no cambia documentos existentes;
- el correo no se envía si faltan jurados o SMTP.

- [ ] **Step 5: Commit final**

```bash
git add README.md docs/api/README.md
git commit -m "Documentar operación de jurados y envíos seguros"
```

- [ ] **Step 6: Integración**

Después de verificar, ejecutar `git push origin main2` y aplicar la migración
en Dokploy mediante el proceso normal de redeploy. No cargar datos reales de
jurados ni postulantes durante las pruebas.
