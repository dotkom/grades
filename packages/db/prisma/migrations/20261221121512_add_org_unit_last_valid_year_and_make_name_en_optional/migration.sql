-- AlterTable
ALTER TABLE "department" ADD COLUMN     "last_valid_year" INTEGER,
ALTER COLUMN "name_en" DROP NOT NULL;

-- AlterTable
ALTER TABLE "faculty" ADD COLUMN     "last_valid_year" INTEGER,
ALTER COLUMN "name_en" DROP NOT NULL;
