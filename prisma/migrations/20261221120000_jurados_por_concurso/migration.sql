-- CreateTable
CREATE TABLE "Jurado" (
    "id" TEXT NOT NULL,
    "concursoId" TEXT NOT NULL,
    "nombre" VARCHAR(120) NOT NULL,
    "apellido" VARCHAR(120) NOT NULL,
    "email" VARCHAR(254) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Jurado_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Jurado_concursoId_idx" ON "Jurado"("concursoId");

-- AddForeignKey
ALTER TABLE "Jurado" ADD CONSTRAINT "Jurado_concursoId_fkey"
    FOREIGN KEY ("concursoId") REFERENCES "Concurso"("id") ON DELETE CASCADE ON UPDATE CASCADE;
