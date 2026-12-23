-- CreateTable
CREATE TABLE "course_offering" (
    "id" TEXT NOT NULL,
    "course_id" TEXT NOT NULL,
    "academic_year" INTEGER NOT NULL,
    "name_no" TEXT NOT NULL,
    "name_en" TEXT,
    "credits" DOUBLE PRECISION,
    "study_level" "study_level" NOT NULL,
    "content_no" TEXT,
    "content_en" TEXT,
    "teaching_methods_no" TEXT,
    "teaching_methods_en" TEXT,
    "learning_outcomes_no" TEXT,
    "learning_outcomes_en" TEXT,
    "exam_type_no" TEXT,
    "exam_type_en" TEXT,
    "taught_semesters" "semester"[] DEFAULT ARRAY[]::"semester"[],
    "teaching_languages" "teaching_language"[] DEFAULT ARRAY[]::"teaching_language"[],
    "campuses" "campus"[] DEFAULT ARRAY[]::"campus"[],
    "faculty_id" TEXT,
    "department_id" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "course_offering_pkey" PRIMARY KEY ("id")
);

-- Move all course data to a single course offering with the academic year equal to
-- the last year the course was taught, or the current year at the time of the migration (2026) if the course is still being taught.
INSERT INTO "course_offering" (
    "id",
    "course_id",
    "academic_year",
    "name_no",
    "name_en",
    "credits",
    "study_level",
    "content_no",
    "content_en",
    "teaching_methods_no",
    "teaching_methods_en",
    "learning_outcomes_no",
    "learning_outcomes_en",
    "exam_type_no",
    "exam_type_en",
    "taught_semesters",
    "teaching_languages",
    "campuses",
    "faculty_id",
    "department_id",
    "created_at",
    "updated_at"
)
SELECT
    gen_random_uuid()::text,
    "id",
    COALESCE("last_year_taught", 2026),
    "name_no",
    "name_en",
    "credits",
    "study_level",
    "content_no",
    "content_en",
    "teaching_methods_no",
    "teaching_methods_en",
    "learning_outcomes_no",
    "learning_outcomes_en",
    "exam_type_no",
    "exam_type_en",
    "taught_semesters",
    "teaching_languages",
    "campuses",
    "faculty_id",
    "department_id",
    "created_at",
    "updated_at"
FROM "course";

-- CreateIndex
CREATE INDEX "course_offering_name_no_idx" ON "course_offering" USING GIN ("name_no" gin_trgm_ops);

-- CreateIndex
CREATE INDEX "course_offering_name_en_idx" ON "course_offering" USING GIN ("name_en" gin_trgm_ops);

-- CreateIndex
CREATE INDEX "course_offering_faculty_id_idx" ON "course_offering"("faculty_id");

-- CreateIndex
CREATE INDEX "course_offering_department_id_idx" ON "course_offering"("department_id");

-- CreateIndex
CREATE UNIQUE INDEX "course_offering_course_id_academic_year_key" ON "course_offering"("course_id", "academic_year");

-- AddForeignKey
ALTER TABLE "course_offering" ADD CONSTRAINT "course_offering_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "course"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_offering" ADD CONSTRAINT "course_offering_faculty_id_fkey" FOREIGN KEY ("faculty_id") REFERENCES "faculty"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_offering" ADD CONSTRAINT "course_offering_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "department"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- DropForeignKey
ALTER TABLE "course" DROP CONSTRAINT "course_department_id_fkey";

-- DropForeignKey
ALTER TABLE "course" DROP CONSTRAINT "course_faculty_id_fkey";

-- DropIndex
DROP INDEX "course_department_id_idx";

-- DropIndex
DROP INDEX "course_faculty_id_idx";

-- DropIndex
DROP INDEX "course_name_en_idx";

-- DropIndex
DROP INDEX "course_name_no_idx";

-- AlterTable
ALTER TABLE "course" DROP COLUMN "campuses",
DROP COLUMN "content_en",
DROP COLUMN "content_no",
DROP COLUMN "credits",
DROP COLUMN "department_id",
DROP COLUMN "exam_type_en",
DROP COLUMN "exam_type_no",
DROP COLUMN "faculty_id",
DROP COLUMN "learning_outcomes_en",
DROP COLUMN "learning_outcomes_no",
DROP COLUMN "name_en",
DROP COLUMN "name_no",
DROP COLUMN "study_level",
DROP COLUMN "taught_semesters",
DROP COLUMN "teaching_languages",
DROP COLUMN "teaching_methods_en",
DROP COLUMN "teaching_methods_no";
