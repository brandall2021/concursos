# Task 2 report — Formulario de alta y edición de concursos

## Estado

Implementado.

## Cambios

- `src/components/ConcursoForm.tsx`
  - Agregados exactamente tres grupos de jurado.
  - Cada grupo incluye campos obligatorios de nombre, apellido y email.
  - Los nombres de campo siguen el contrato `jurado1...` a `jurado3...`.
  - Los emails usan `type="email"` y los datos existentes se precargan al editar.
  - Se conservaron el manejo de errores, el envío, la carga de resolución y el resto del formulario.
- `src/app/admin/concursos/nueva/page.tsx`
  - El formulario de alta muestra los tres grupos mediante `ConcursoForm`.
- `src/app/admin/concursos/[id]/editar/page.tsx`
  - Se cargan los jurados relacionados con orden estable (`createdAt`, luego `id`).
  - Se pasan nombre, apellido y email al formulario para precarga.

## Verificación

- `npm test -- --run src/lib/jurados.test.ts src/actions/concursos.test.ts`
  - 2 archivos, 19 tests aprobados.
- `npm run build`
  - Build de producción Next.js aprobado.
- `git diff --check`
  - Sin errores de whitespace.

## Observaciones

- El proyecto no tiene setup de pruebas de componentes React, por lo que no se agregó un test de renderizado.
- El warning existente de Vitest sobre `configLoader: 'native'` no afecta los resultados.
