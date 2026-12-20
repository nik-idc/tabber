-- AlterTable
ALTER TABLE "tabs" ADD COLUMN     "deleted_at" TIMESTAMPTZ(3);

-- CreateIndex
CREATE INDEX "tabs_deleted_at_idx" ON "tabs"("deleted_at");
