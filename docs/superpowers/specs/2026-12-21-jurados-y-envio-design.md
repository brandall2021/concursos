# Jurados y envío seguro de postulaciones

## Objetivo

Permitir que cada concurso tenga tres jurados identificados por nombre,
apellido y correo electrónico, y que un administrador envíe manualmente a los
tres el mismo correo con la información de todos los postulantes y enlaces
firmados a sus documentos.

## Alcance funcional

- El alta y edición de un concurso solicitará exactamente tres jurados.
- Cada jurado tendrá nombre, apellido y correo validado.
- El panel mostrará los jurados asociados al concurso.
- El botón de envío estará disponible solo para `ADMIN`, con el concurso
  cerrado y al menos un postulante.
- Cada click genera un nuevo envío y nuevos enlaces.
- Los enlaces anteriores no se revocan; vencen individualmente a los 20 días.
- El envío se registra en auditoría.

## Modelo de datos

Se agregará `Jurado`:

- `id`
- `concursoId`
- `nombre`
- `apellido`
- `email`
- `createdAt`
- `updatedAt`

La relación será `Concurso 1:N Jurado`, con eliminación en cascada al borrar el
concurso. Se validará que un concurso tenga tres jurados al guardar.

## Flujo de envío

1. `ADMIN` pulsa el botón del concurso cerrado.
2. El servidor vuelve a consultar el concurso, jurados y postulantes; no confía
   en datos enviados por el navegador.
3. Para cada documento disponible crea una URL con:
   - identificador del postulante y campo;
   - fecha de vencimiento;
   - firma HMAC con `AUTH_SECRET`.
4. Genera un correo único con los tres destinatarios y el detalle de todos los
   postulantes.
5. Envía mediante el SMTP existente.
6. Registra auditoría con concurso, cantidad de postulantes, destinatarios y
   vencimiento; nunca registra tokens ni URLs firmadas completas.

## Acceso a documentos

Se agregará una ruta pública de descarga que valide:

- firma HMAC;
- campo de documento permitido;
- postulante existente;
- relación del postulante con el concurso indicado;
- vencimiento de 20 días.

La ruta devolverá el PDF inline con `Cache-Control: private, no-store`. No se
expondrán rutas de disco, nombres internos ni enlaces permanentes.

## Errores y reenvíos

- Si falta un jurado, un postulante o un documento, el servidor devuelve un
  error claro y no envía el correo.
- Si SMTP falla, la inscripción permanece intacta y el administrador recibe un
  error para reintentar.
- Un nuevo envío crea nuevos tokens y no modifica los anteriores.
- La operación será idempotente solo respecto de la acción explícita; cada
  pulsación confirmada representa un nuevo envío.

## Autorización y privacidad

- Solo `ADMIN` podrá enviar el correo. Los enlaces firmados funcionarán como
  credenciales portadoras para los jurados destinatarios, sin exigirles una
  cuenta en el panel.
- La validación de autorización se realiza en el servidor.
- Los enlaces son secretos de acceso durante su vigencia; no se mostrarán en
  logs ni se incluirán completos en auditoría. Cualquier persona que obtenga un
  enlace podrá usarlo hasta su vencimiento, por lo que el correo debe tratarse
  como información confidencial.
- El correo contiene datos personales y documentos; la interfaz advertirá esta
  consecuencia antes del envío.

## Pruebas

- Validación de exactamente tres jurados.
- Validación de nombres, apellidos y correos.
- Rechazo para concursos abiertos, sin postulantes o sin jurados.
- Rechazo para usuarios `USER`.
- Firma válida, firma alterada, campo inválido y enlace vencido.
- Nuevo envío produce tokens distintos.
- Correo con los tres destinatarios y todos los documentos.
- Auditoría sin secretos.
- Tests existentes, build y migración Prisma.
