-- Añade tipo/archivado/packing list a eventos, encuestas de predicción,
-- galería de fotos y check-in con QR.
--
-- IMPORTANTE: las columnas publicCode, uploadCode y qrToken son únicas y
-- obligatorias, pero las tablas ya tienen filas. Por eso NO se añaden
-- directamente como NOT NULL (eso fallaría). Se hace en tres pasos:
--   1. añadir la columna como opcional
--   2. rellenar cada fila existente con un valor aleatorio distinto
--   3. marcarla obligatoria y crear el índice único
-- Así ningún dato existente se pierde ni se duplica.

-- ---------------------------------------------------------------------------
-- Event
-- ---------------------------------------------------------------------------
ALTER TABLE "Event" ADD COLUMN     "eventType" TEXT,
ADD COLUMN     "isArchived" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "packingList" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "publicCode" TEXT;

UPDATE "Event"
SET "publicCode" = replace(gen_random_uuid()::text, '-', '')
WHERE "publicCode" IS NULL;

ALTER TABLE "Event" ALTER COLUMN "publicCode" SET NOT NULL;

-- ---------------------------------------------------------------------------
-- Group
-- ---------------------------------------------------------------------------
ALTER TABLE "Group" ADD COLUMN "uploadCode" TEXT;

UPDATE "Group"
SET "uploadCode" = replace(gen_random_uuid()::text, '-', '')
WHERE "uploadCode" IS NULL;

ALTER TABLE "Group" ALTER COLUMN "uploadCode" SET NOT NULL;

-- ---------------------------------------------------------------------------
-- Member
-- ---------------------------------------------------------------------------
ALTER TABLE "Member" ADD COLUMN     "checkedIn" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "checkedInAt" TIMESTAMP(3),
ADD COLUMN     "qrToken" TEXT;

UPDATE "Member"
SET "qrToken" = replace(gen_random_uuid()::text, '-', '')
WHERE "qrToken" IS NULL;

ALTER TABLE "Member" ALTER COLUMN "qrToken" SET NOT NULL;

-- ---------------------------------------------------------------------------
-- Tablas nuevas
-- ---------------------------------------------------------------------------
CREATE TABLE "Poll" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "question" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT false,
    "votingCode" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Poll_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Vote" (
    "id" TEXT NOT NULL,
    "pollId" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "voterName" TEXT,
    "voterToken" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Vote_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Photo" (
    "id" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "contentType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "uploaderName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Photo_pkey" PRIMARY KEY ("id")
);

-- ---------------------------------------------------------------------------
-- Índices
-- ---------------------------------------------------------------------------
CREATE UNIQUE INDEX "Poll_votingCode_key" ON "Poll"("votingCode");
CREATE INDEX "Poll_eventId_idx" ON "Poll"("eventId");
CREATE INDEX "Vote_pollId_idx" ON "Vote"("pollId");
CREATE INDEX "Vote_groupId_idx" ON "Vote"("groupId");
CREATE UNIQUE INDEX "Vote_pollId_voterToken_key" ON "Vote"("pollId", "voterToken");
CREATE INDEX "Photo_groupId_idx" ON "Photo"("groupId");
CREATE UNIQUE INDEX "Event_publicCode_key" ON "Event"("publicCode");
CREATE INDEX "Event_isArchived_idx" ON "Event"("isArchived");
CREATE UNIQUE INDEX "Group_uploadCode_key" ON "Group"("uploadCode");
CREATE UNIQUE INDEX "Member_qrToken_key" ON "Member"("qrToken");

-- ---------------------------------------------------------------------------
-- Claves foráneas
-- ---------------------------------------------------------------------------
ALTER TABLE "Poll" ADD CONSTRAINT "Poll_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Vote" ADD CONSTRAINT "Vote_pollId_fkey" FOREIGN KEY ("pollId") REFERENCES "Poll"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Vote" ADD CONSTRAINT "Vote_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Photo" ADD CONSTRAINT "Photo_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group"("id") ON DELETE CASCADE ON UPDATE CASCADE;
