-- CreateTable
CREATE TABLE "user_course" (
    "user_id" TEXT NOT NULL,
    "course_id" TEXT NOT NULL,
    "start_date" TIMESTAMPTZ(3),
    "end_date" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_course_pkey" PRIMARY KEY ("user_id","course_id")
);

-- CreateTable
CREATE TABLE "user_study_programme" (
    "start_date" TIMESTAMPTZ(3),
    "end_date" TIMESTAMPTZ(3),
    "user_id" TEXT NOT NULL,
    "study_programme_id" TEXT NOT NULL,
    "study_specialization_id" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_study_programme_pkey" PRIMARY KEY ("user_id","study_programme_id")
);

-- CreateTable
CREATE TABLE "study_programme" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "study_programme_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "study_specialization" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "study_programme_id" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "study_specialization_pkey" PRIMARY KEY ("id")
);

-- AlterTable
ALTER TABLE "user" ADD COLUMN     "primary_department_id" TEXT;

-- AddForeignKey
ALTER TABLE "user" ADD CONSTRAINT "user_primary_department_id_fkey" FOREIGN KEY ("primary_department_id") REFERENCES "department"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- CreateIndex
CREATE INDEX "user_primary_department_id_idx" ON "user"("primary_department_id");

-- CreateIndex
CREATE INDEX "user_course_course_id_idx" ON "user_course"("course_id");

-- CreateIndex
CREATE INDEX "user_course_user_id_idx" ON "user_course"("user_id");

-- CreateIndex
CREATE INDEX "user_study_programme_study_programme_id_idx" ON "user_study_programme"("study_programme_id");

-- CreateIndex
CREATE INDEX "user_study_programme_study_specialization_id_idx" ON "user_study_programme"("study_specialization_id");

-- CreateIndex
CREATE INDEX "user_study_programme_user_id_idx" ON "user_study_programme"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "study_programme_code_key" ON "study_programme"("code");

-- CreateIndex
CREATE UNIQUE INDEX "study_specialization_code_key" ON "study_specialization"("code");

-- CreateIndex
CREATE INDEX "study_specialization_study_programme_id_idx" ON "study_specialization"("study_programme_id");

-- CreateIndex
CREATE UNIQUE INDEX "study_specialization_id_study_programme_id_key" ON "study_specialization"("id", "study_programme_id");

-- AddForeignKey
ALTER TABLE "user_course" ADD CONSTRAINT "user_course_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_course" ADD CONSTRAINT "user_course_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "course"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_study_programme" ADD CONSTRAINT "user_study_programme_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_study_programme" ADD CONSTRAINT "user_study_programme_study_programme_id_fkey" FOREIGN KEY ("study_programme_id") REFERENCES "study_programme"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_study_programme" ADD CONSTRAINT "user_study_programme_study_specialization_id_study_program_fkey" FOREIGN KEY ("study_specialization_id", "study_programme_id") REFERENCES "study_specialization"("id", "study_programme_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "study_specialization" ADD CONSTRAINT "study_specialization_study_programme_id_fkey" FOREIGN KEY ("study_programme_id") REFERENCES "study_programme"("id") ON DELETE CASCADE ON UPDATE CASCADE;
