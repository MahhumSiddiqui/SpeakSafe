-- Feature 9: safe (duress) password that opens an empty decoy private space.
-- AlterTable
ALTER TABLE "ReporterAccount" ADD COLUMN     "decoyOfId" TEXT,
ADD COLUMN     "duressAuthHash" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "ReporterAccount_decoyOfId_key" ON "ReporterAccount"("decoyOfId");

-- AddForeignKey
ALTER TABLE "ReporterAccount" ADD CONSTRAINT "ReporterAccount_decoyOfId_fkey" FOREIGN KEY ("decoyOfId") REFERENCES "ReporterAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;

