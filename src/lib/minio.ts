// Almacenamiento de PDFs en MinIO (compatible con S3).
// Se activa solo cuando están definidas S3_ENDPOINT + S3_BUCKET + credenciales;
// si no, los archivos siguen yendo al directorio local (UPLOAD_DIR).
import {
  CreateBucketCommand,
  DeleteObjectCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadBucketCommand,
  ListBucketsCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3'

type Config = {
  // Se permiten varias URLs separadas por coma: se prueba cada una y se usa la
  // primera que responda (útil para elegir la IP interna correcta de MinIO).
  endpoints: string[]
  bucket: string
  region: string
  accessKeyId: string
  secretAccessKey: string
}

export function configMinio(): Config | null {
  const endpoints = (process.env.S3_ENDPOINT ?? '')
    .split(',')
    .map((valor) => valor.trim())
    .filter(Boolean)
  const bucket = process.env.S3_BUCKET?.trim()
  const accessKeyId = process.env.S3_ACCESS_KEY?.trim()
  const secretAccessKey = process.env.S3_SECRET_KEY?.trim()
  if (endpoints.length === 0 || !bucket || !accessKeyId || !secretAccessKey) return null
  return {
    endpoints,
    bucket,
    region: process.env.S3_REGION?.trim() || 'us-east-1',
    accessKeyId,
    secretAccessKey,
  }
}

export function usandoMinio(): boolean {
  return configMinio() !== null
}

let cliente: S3Client | null = null
let claveCliente = ''
let endpointActivo = ''

export function endpointMinio(): string {
  return endpointActivo
}

async function clienteS3(cfg: Config): Promise<S3Client> {
  const clave = `${cfg.endpoints.join(',')}|${cfg.region}|${cfg.bucket}|${cfg.accessKeyId}`
  if (cliente && claveCliente === clave) return cliente

  let ultimoError: unknown
  for (const endpoint of cfg.endpoints) {
    const candidato = new S3Client({
      endpoint,
      region: cfg.region,
      // MinIO requiere estilo por path: http://endpoint/bucket/clave
      forcePathStyle: true,
      requestHandler: { connectionTimeout: 3000, socketTimeout: 15000 },
      credentials: {
        accessKeyId: cfg.accessKeyId,
        secretAccessKey: cfg.secretAccessKey,
      },
    })
    try {
      const abortSignal = AbortSignal.timeout(10000)
      await candidato.send(new ListBucketsCommand({}), { abortSignal })
      // El bucket se crea solo la primera vez: así el deploy no depende de un paso manual.
      try {
        await candidato.send(new HeadBucketCommand({ Bucket: cfg.bucket }), { abortSignal })
      } catch {
        await candidato.send(new CreateBucketCommand({ Bucket: cfg.bucket }), { abortSignal })
        console.log(`[minio] Bucket "${cfg.bucket}" creado.`)
      }
      cliente = candidato
      claveCliente = clave
      endpointActivo = endpoint
      return candidato
    } catch (error) {
      candidato.destroy()
      ultimoError = error
      console.warn(`[minio] Endpoint ${endpoint} no disponible:`, error instanceof Error ? error.message : error)
    }
  }
  throw ultimoError ?? new Error('No se pudo conectar con MinIO')
}

function configObligatoria(): Config {
  const cfg = configMinio()
  if (!cfg) throw new Error('MinIO no está configurado (faltan variables S3_*)')
  return cfg
}

// Las claves son las mismas rutas relativas que ya había en la base, con '/'
// como separador. Rechazamos cualquier intento de salirse del bucket.
export function claveSegura(relativa: string): string {
  const clave = relativa.replace(/\\/g, '/').replace(/^\.\//, '')
  const partes = clave.split('/')
  if (
    !clave ||
    clave.startsWith('/') ||
    /^[A-Za-z]:/.test(clave) ||
    partes.some((parte) => parte === '' || parte === '.' || parte === '..')
  ) {
    throw new Error('Ruta de documento fuera del directorio de subidas')
  }
  return clave
}

// Usado por el chequeo admin: prueba credenciales y conectividad desde el propio contenedor.
export async function minioListarBuckets(): Promise<string[]> {
  const cfg = configObligatoria()
  const s3 = await clienteS3(cfg)
  const res = await s3.send(new ListBucketsCommand({}))
  return (res.Buckets ?? []).map((bucket) => bucket.Name ?? '')
}

export async function minioGuardar(
  relativa: string,
  buffer: Buffer,
  contentType = 'application/pdf'
): Promise<void> {
  const cfg = configObligatoria()
  const s3 = await clienteS3(cfg)
  await s3.send(
    new PutObjectCommand({
      Bucket: cfg.bucket,
      Key: claveSegura(relativa),
      Body: buffer,
      ContentType: contentType,
      ContentLength: buffer.length,
    })
  )
}

export async function minioLeer(relativa: string): Promise<Buffer> {
  const cfg = configObligatoria()
  const s3 = await clienteS3(cfg)
  const res = await s3.send(
    new GetObjectCommand({ Bucket: cfg.bucket, Key: claveSegura(relativa) })
  )
  if (!res.Body) throw new Error(`MinIO devolvió un cuerpo vacío para "${relativa}"`)
  return Buffer.from(await res.Body.transformToByteArray())
}

export async function minioBorrar(relativa: string): Promise<void> {
  const cfg = configObligatoria()
  try {
    const s3 = await clienteS3(cfg)
    await s3.send(
      new DeleteObjectCommand({ Bucket: cfg.bucket, Key: claveSegura(relativa) })
    )
  } catch {
    // S3 es idempotente al borrar: un objeto que ya no está no es un error.
  }
}

export async function minioBorrarCarpeta(prefijo: string): Promise<void> {
  const cfg = configObligatoria()
  const prefijoSeguro = `${claveSegura(prefijo)}/`
  const s3 = await clienteS3(cfg)
  let continuationToken: string | undefined

  do {
    const listado = await s3.send(
      new ListObjectsV2Command({
        Bucket: cfg.bucket,
        Prefix: prefijoSeguro,
        ContinuationToken: continuationToken,
      })
    )
    const objetos = (listado.Contents ?? [])
      .map((objeto) => objeto.Key)
      .filter((key): key is string => Boolean(key))
      .map((Key) => ({ Key }))

    if (objetos.length > 0) {
      await s3.send(
        new DeleteObjectsCommand({ Bucket: cfg.bucket, Delete: { Objects: objetos } })
      )
    }
    continuationToken = listado.NextContinuationToken
  } while (continuationToken)
}
