-- CreateEnum
CREATE TYPE "UserLogAction" AS ENUM ('CREATE', 'UPDATE', 'DELETE');

-- CreateTable
CREATE TABLE "UserLog" (
    "id" TEXT NOT NULL,
    "actorId" TEXT,
    "actorName" TEXT NOT NULL,
    "actorUsername" TEXT NOT NULL,
    "actorRole" "Role" NOT NULL,
    "targetId" TEXT,
    "targetName" TEXT NOT NULL,
    "targetUsername" TEXT NOT NULL,
    "action" "UserLogAction" NOT NULL,
    "previousRole" "Role",
    "newRole" "Role",
    "previousActive" BOOLEAN,
    "newActive" BOOLEAN,
    "passwordChanged" BOOLEAN NOT NULL DEFAULT false,
    "changedFields" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "UserLog_createdAt_idx" ON "UserLog"("createdAt");

-- CreateIndex
CREATE INDEX "UserLog_targetId_idx" ON "UserLog"("targetId");

-- CreateIndex
CREATE INDEX "UserLog_actorId_idx" ON "UserLog"("actorId");

-- AddForeignKey
ALTER TABLE "UserLog" ADD CONSTRAINT "UserLog_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserLog" ADD CONSTRAINT "UserLog_targetId_fkey" FOREIGN KEY ("targetId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
