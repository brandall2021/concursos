-- Add manual closure and versioned public-document visibility state.
ALTER TABLE "Concurso"
    ADD COLUMN "cerradoEn" TIMESTAMP(3),
    ADD COLUMN "documentosPublicos" BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN "documentosPublicosVersion" INTEGER NOT NULL DEFAULT 0;
