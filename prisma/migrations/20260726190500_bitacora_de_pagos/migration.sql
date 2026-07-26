-- CreateEnum
CREATE TYPE "PaymentLogAction" AS ENUM ('UPDATE', 'DELETE');

-- CreateTable
CREATE TABLE "PaymentLog" (
    "id" TEXT NOT NULL,
    "actorId" TEXT,
    "actorName" TEXT NOT NULL,
    "actorUsername" TEXT NOT NULL,
    "actorRole" "Role" NOT NULL,
    "memberId" TEXT,
    "memberName" TEXT NOT NULL,
    "groupId" TEXT,
    "groupName" TEXT NOT NULL,
    "eventId" TEXT,
    "eventName" TEXT NOT NULL,
    "action" "PaymentLogAction" NOT NULL,
    "previousStatus" "PaymentStatus",
    "newStatus" "PaymentStatus",
    "previousAmount" DECIMAL(10,2),
    "newAmount" DECIMAL(10,2),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PaymentLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PaymentLog_createdAt_idx" ON "PaymentLog"("createdAt");

-- CreateIndex
CREATE INDEX "PaymentLog_eventId_createdAt_idx" ON "PaymentLog"("eventId", "createdAt");

-- CreateIndex
CREATE INDEX "PaymentLog_memberId_idx" ON "PaymentLog"("memberId");

-- CreateIndex
CREATE INDEX "PaymentLog_actorId_idx" ON "PaymentLog"("actorId");

-- AddForeignKey
ALTER TABLE "PaymentLog" ADD CONSTRAINT "PaymentLog_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentLog" ADD CONSTRAINT "PaymentLog_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Member"("id") ON DELETE SET NULL ON UPDATE CASCADE;

