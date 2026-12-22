-- AlterTable
ALTER TABLE "user" ADD COLUMN     "primary_faculty_id" TEXT;

-- CreateIndex
CREATE INDEX "user_primary_faculty_id_idx" ON "user"("primary_faculty_id");

-- AddForeignKey
ALTER TABLE "user" ADD CONSTRAINT "user_primary_faculty_id_fkey" FOREIGN KEY ("primary_faculty_id") REFERENCES "faculty"("id") ON DELETE SET NULL ON UPDATE CASCADE;
