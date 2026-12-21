# API pública

## Documentos de postulaciones para jurados

### `GET /api/jurados/documentos/[concursoId]/[postulanteId]/[campo]`

Descarga un PDF de una postulación mediante un enlace firmado que recibe un
jurado. No requiere iniciar sesión en el panel administrativo.

#### Parámetros

- `concursoId`: identificador del concurso al que pertenece la postulación.
- `postulanteId`: identificador de la postulación.
- `campo`: documento permitido (`solicitud`, `dniArchivo`, `cv`,
  `antecedentes` o `formularioJtp`).
- `exp`: vencimiento Unix en milisegundos.
- `n`: nonce único del envío.
- `t`: firma HMAC del concurso, postulante, campo, vencimiento y nonce.

Los enlaces se generan únicamente desde el correo de jurados y vencen a los
20 días. Cada envío usa un nonce nuevo, incluso si ocurre en el mismo
milisegundo; no revoca los anteriores.
Los parámetros son credenciales confidenciales: no deben copiarse a logs,
tickets, auditorías ni documentación.

#### Respuestas

- `200`: PDF inline, con `Cache-Control: private, no-store`.
- `401`: firma ausente, inválida o vencida.
- `404`: postulante inexistente, campo no permitido o documento no disponible.

La ruta no recibe ni expone rutas de disco, nombres internos, credenciales,
tokens de aplicación ni datos reales de ejemplo.
