-- AlterTable
ALTER TABLE "Vote" ADD COLUMN     "isManual" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "addedById" TEXT,
ADD COLUMN     "addedByName" TEXT;

-- CreateIndex
CREATE INDEX "Vote_pollId_groupId_isManual_idx" ON "Vote"("pollId", "groupId", "isManual");

-- CreateIndex
CREATE INDEX "Vote_addedById_idx" ON "Vote"("addedById");

-- AddForeignKey
ALTER TABLE "Vote" ADD CONSTRAINT "Vote_addedById_fkey" FOREIGN KEY ("addedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
