# Cierre y visibilidad pública de documentos

## Objetivo

Permitir que un administrador cierre manualmente un concurso una vez superada
su fecha de cierre. Desde ese momento no se aceptan postulaciones ni cambios
operativos, salvo la gestión del resultado. Los documentos pueden habilitarse
como enlaces públicos portadores y revocarse inmediatamente desde el panel.

## Reglas

- `cerradoEn` persistido indica cierre manual; antes de esa marca no se permite
  la operación de cierre.
- Todos los usuarios del panel (`ADMIN` y `USER`) pueden consultar concursos
  cerrados, su ficha, postulantes, documentos habilitados y exportaciones.
- Un concurso cerrado no admite editar datos, borrar el concurso, nuevas
  inscripciones, observaciones, reemplazo de documentos de postulantes ni
  cambios sobre sus postulaciones.
- Cargar, reemplazar, publicar, despublicar y quitar el resultado sigue
  permitido.
- `documentosPublicos` y `documentosPublicosVersion` controlan la visibilidad.
  Cada cambio de visibilidad incrementa la versión.
- Los enlaces públicos (documentos y botón «Copiar vínculo») se muestran a
  todos los usuarios del panel (`ADMIN` y `USER`) en concursos cerrados con
  visibilidad habilitada, pero quien posea el enlace puede abrirlo sin sesión.
  El cierre, la habilitación/inhabilitación de visibilidad y las mutaciones
  siguen siendo exclusivas de `ADMIN`.
- Un enlace público contiene concurso, postulante, campo y versión, y se firma
  con HMAC. No expira por tiempo, pero deja de funcionar si la visibilidad se
  deshabilita o cambia la versión.
- Los enlaces de jurados con vencimiento de 20 días siguen siendo un flujo
  separado.

## Seguridad

La ruta pública debe comprobar firma, concurso, postulante perteneciente al
concurso, campo permitido, concurso cerrado y visibilidad habilitada antes de
leer almacenamiento. Debe usar `Cache-Control: private, no-store` y no revelar
rutas internas.
