-- @param {Int} $1:offset
-- @param {Int} $2:limit
-- @param {String} $3:search?
-- @param {String} $4:searchContains?
-- @param $5:bySemester
-- @param $6:byTeachingLanguage
-- @param $7:byCampus
-- @param {Float} $8:minAverageGrade?
-- @param {String} $9:sortOrder
-- @param {String} $10:firstSortBy?
-- @param {String} $11:secondSortBy?
-- @param {String} $12:thirdSortBy?
-- @param {Boolean} $13:byIsStillTaught?
-- @param {String} $14:enrollmentUserId?
-- @param {String} $15:enrollmentRelation?
-- @param $16:byFacultyId?
-- @param $17:byDepartmentId?
-- @param $18:byExcludedCourseId?

-- DOCS: https://www.prisma.io/docs/orm/prisma-client/using-raw-sql/typedsql

WITH latest_offering AS (
  SELECT DISTINCT ON (course_offering."course_id")
    course_offering."course_id",
    course_offering."academic_year",
    course_offering."name_no",
    course_offering."name_en",
    course_offering."credits",
    course_offering."study_level",
    course_offering."taught_semesters",
    course_offering."teaching_languages",
    course_offering."campuses",
    course_offering."faculty_id",
    course_offering."department_id"
  FROM "course_offering" course_offering
  ORDER BY course_offering."course_id", course_offering."academic_year" DESC
),
-- First, we find the IDs of the courses that match the search term.
-- Using UNION so that indexes can be used on the individual columns.
search_ids AS (
  SELECT "id"
  FROM "course"
  WHERE $4::text IS NOT NULL
    AND "code" ILIKE $4
  UNION
  SELECT offering."course_id" AS "id"
  FROM "course_offering" offering
  INNER JOIN latest_offering latest
    ON latest."course_id" = offering."course_id"
    AND latest."academic_year" = offering."academic_year"
  WHERE $4::text IS NOT NULL
    AND offering."name_no" ILIKE $4
  UNION
  SELECT offering."course_id" AS "id"
  FROM "course_offering" offering
  INNER JOIN latest_offering latest
    ON latest."course_id" = offering."course_id"
    AND latest."academic_year" = offering."academic_year"
  WHERE $4::text IS NOT NULL
    AND offering."name_en" ILIKE $4
  UNION
  SELECT "course_id" AS "id"
  FROM "course_alias"
  WHERE $4::text IS NOT NULL
    AND "alias" ILIKE $4
),
-- Filter once. Two branches so indexes are used when searching.
-- 1. search is null: all courses matching filters
-- 2. search is not null: courses matching filters and search_ids
filtered AS (
  SELECT
    course."id",
    course."code",
    offering."name_no",
    offering."name_en",
    offering."credits",
    offering."study_level",
    course."grade_type",
    course."last_year_taught",
    course."candidate_count",
    course."average_grade_last_three_years",
    course."pass_rate_last_three_years",
    offering."taught_semesters",
    offering."teaching_languages",
    offering."campuses",
    ARRAY[]::text[] AS aliases
  FROM "course" course
  INNER JOIN latest_offering offering ON offering."course_id" = course."id"
  WHERE $4::text IS NULL
    AND (
      cardinality($5::"semester"[]) = 0
      OR offering."taught_semesters" && $5::"semester"[]
    )
    AND (
      cardinality($6::"teaching_language"[]) = 0
      OR offering."teaching_languages" && $6::"teaching_language"[]
    )
    AND (
      cardinality($7::"campus"[]) = 0
      OR offering."campuses" && $7::"campus"[]
    )
    AND (
      $8::double precision IS NULL
      OR course."average_grade_last_three_years" >= $8
    )
    AND course."candidate_count" > 0
    AND (
      $13::boolean IS NULL
      OR (course."last_year_taught" IS NULL) = $13::boolean
    )
    AND (
      $14::text IS NULL
      OR (
        $15 = 'NONE' AND NOT EXISTS (
          SELECT 1 FROM "user_course" uc
          WHERE uc."course_id" = course."id" AND uc."user_id" = $14
        )
        OR $15 = 'ANY' AND EXISTS (
          SELECT 1 FROM "user_course" uc
          WHERE uc."course_id" = course."id" AND uc."user_id" = $14
        )
        OR $15 IN ('NOT_STARTED', 'IN_PROGRESS', 'COMPLETED') AND EXISTS (
          SELECT 1 FROM "user_course" uc
          WHERE uc."course_id" = course."id"
            AND uc."user_id" = $14
            AND CASE
              WHEN uc."start_date" IS NOT NULL AND uc."start_date" > now() THEN 'NOT_STARTED'
              WHEN uc."end_date" IS NULL OR uc."end_date" > now() THEN 'IN_PROGRESS'
              ELSE 'COMPLETED'
            END = $15
        ) 
      )
    )
    AND (
      cardinality($16::text[]) = 0
      OR offering."faculty_id" = ANY($16::text[])
    )
    AND (
      cardinality($17::text[]) = 0
      OR offering."department_id" = ANY($17::text[])
    )
    AND (
      cardinality($18::text[]) = 0
      OR NOT (course."id" = ANY($18::text[]))
    )
  UNION ALL
  SELECT
    course."id",
    course."code",
    offering."name_no",
    offering."name_en",
    offering."credits",
    offering."study_level",
    course."grade_type",
    course."last_year_taught",
    course."candidate_count",
    course."average_grade_last_three_years",
    course."pass_rate_last_three_years",
    offering."taught_semesters",
    offering."teaching_languages",
    offering."campuses",
    COALESCE(abbr.aliases, ARRAY[]::text[]) AS aliases
  FROM "course" course
  INNER JOIN latest_offering offering ON offering."course_id" = course."id"
  INNER JOIN search_ids ON search_ids."id" = course."id"
  LEFT JOIN (
    SELECT
      course_id,
      array_agg(alias) AS aliases
    FROM "course_alias"
    GROUP BY course_id
  ) abbr ON abbr.course_id = course."id"
  WHERE $4::text IS NOT NULL
    AND (
      cardinality($5::"semester"[]) = 0
      OR offering."taught_semesters" && $5::"semester"[]
    )
    AND (
      cardinality($6::"teaching_language"[]) = 0
      OR offering."teaching_languages" && $6::"teaching_language"[]
    )
    AND (
      cardinality($7::"campus"[]) = 0
      OR offering."campuses" && $7::"campus"[]
    )
    AND (
      $8::double precision IS NULL
      OR course."average_grade_last_three_years" >= $8
    )
    AND course."candidate_count" > 0
    AND (
      $13::boolean IS NULL
      OR (course."last_year_taught" IS NULL) = $13::boolean
    )
    AND (
      $14::text IS NULL
      OR (
        $15 = 'NONE' AND NOT EXISTS (
          SELECT 1 FROM "user_course" uc
          WHERE uc."course_id" = course."id" AND uc."user_id" = $14
        )
        OR $15 = 'ANY' AND EXISTS (
          SELECT 1 FROM "user_course" uc
          WHERE uc."course_id" = course."id" AND uc."user_id" = $14
        )
        OR $15 IN ('NOT_STARTED', 'IN_PROGRESS', 'COMPLETED') AND EXISTS (
          SELECT 1 FROM "user_course" uc
          WHERE uc."course_id" = course."id"
            AND uc."user_id" = $14
            AND CASE
              WHEN uc."start_date" IS NOT NULL AND uc."start_date" > now() THEN 'NOT_STARTED'
              WHEN uc."end_date" IS NULL OR uc."end_date" > now() THEN 'IN_PROGRESS'
              ELSE 'COMPLETED'
            END = $15
        )
      )
    )
    AND (
      cardinality($16::text[]) = 0
      OR offering."faculty_id" = ANY($16::text[])
    )
    AND (
      cardinality($17::text[]) = 0
      OR offering."department_id" = ANY($17::text[])
    )
    AND (
      cardinality($18::text[]) = 0
      OR NOT (course."id" = ANY($18::text[]))
    )
),
page AS (
  SELECT
    filtered."id",
    filtered."code",
    filtered."name_no",
    filtered."name_en",
    filtered."credits",
    filtered."study_level",
    filtered."grade_type",
    filtered."last_year_taught",
    filtered."candidate_count",
    filtered."average_grade_last_three_years",
    filtered."pass_rate_last_three_years",
    filtered."taught_semesters",
    filtered."teaching_languages",
    filtered."campuses"
  FROM filtered
  LEFT JOIN "user_course" enrollment
    ON $14::text IS NOT NULL
    AND (
      $10 = 'ENROLLMENT_END'
      OR $11 = 'ENROLLMENT_END'
      OR $12 = 'ENROLLMENT_END'
    )
    AND enrollment."course_id" = filtered."id"
    AND enrollment."user_id" = $14
  ORDER BY
    (filtered."last_year_taught" IS NULL) DESC,
    CASE
      WHEN $3::text IS NULL OR btrim($3) = '' THEN NULL
      ELSE course_rank_score(
        filtered."code",
        filtered.aliases,
        filtered."name_no",
        filtered."name_en",
        $3
      )
    END DESC,

    CASE WHEN $9 = 'desc' AND $10 = 'ENROLLMENT_END' THEN enrollment."end_date" END DESC NULLS FIRST,
    CASE WHEN $9 = 'asc' AND $10 = 'ENROLLMENT_END' THEN enrollment."end_date" END ASC NULLS LAST,
    CASE WHEN $9 = 'desc' AND $11 = 'ENROLLMENT_END' THEN enrollment."end_date" END DESC NULLS FIRST,
    CASE WHEN $9 = 'asc' AND $11 = 'ENROLLMENT_END' THEN enrollment."end_date" END ASC NULLS LAST,
    CASE WHEN $9 = 'desc' AND $12 = 'ENROLLMENT_END' THEN enrollment."end_date" END DESC NULLS FIRST,
    CASE WHEN $9 = 'asc' AND $12 = 'ENROLLMENT_END' THEN enrollment."end_date" END ASC NULLS LAST,

    CASE WHEN $9 = 'asc' THEN
      CASE $10
        WHEN 'AVERAGE_GRADE' THEN filtered."average_grade_last_three_years"
        WHEN 'PASS_RATE' THEN filtered."pass_rate_last_three_years"
        WHEN 'CANDIDATE_COUNT' THEN filtered."candidate_count"::double precision
      END
    END ASC NULLS LAST,
    CASE WHEN $9 = 'desc' THEN
      CASE $10
        WHEN 'AVERAGE_GRADE' THEN filtered."average_grade_last_three_years"
        WHEN 'PASS_RATE' THEN filtered."pass_rate_last_three_years"
        WHEN 'CANDIDATE_COUNT' THEN filtered."candidate_count"::double precision
      END
    END DESC NULLS LAST,

    CASE WHEN $9 = 'asc' THEN
      CASE $11
        WHEN 'AVERAGE_GRADE' THEN filtered."average_grade_last_three_years"
        WHEN 'PASS_RATE' THEN filtered."pass_rate_last_three_years"
        WHEN 'CANDIDATE_COUNT' THEN filtered."candidate_count"::double precision
      END
    END ASC NULLS LAST,
    CASE WHEN $9 = 'desc' THEN
      CASE $11
        WHEN 'AVERAGE_GRADE' THEN filtered."average_grade_last_three_years"
        WHEN 'PASS_RATE' THEN filtered."pass_rate_last_three_years"
        WHEN 'CANDIDATE_COUNT' THEN filtered."candidate_count"::double precision
      END
    END DESC NULLS LAST,

    CASE WHEN $9 = 'asc' THEN
      CASE $12
        WHEN 'AVERAGE_GRADE' THEN filtered."average_grade_last_three_years"
        WHEN 'PASS_RATE' THEN filtered."pass_rate_last_three_years"
        WHEN 'CANDIDATE_COUNT' THEN filtered."candidate_count"::double precision
      END
    END ASC NULLS LAST,
    CASE WHEN $9 = 'desc' THEN
      CASE $12
        WHEN 'AVERAGE_GRADE' THEN filtered."average_grade_last_three_years"
        WHEN 'PASS_RATE' THEN filtered."pass_rate_last_three_years"
        WHEN 'CANDIDATE_COUNT' THEN filtered."candidate_count"::double precision
      END
    END DESC NULLS LAST,

    filtered."id" DESC
  OFFSET $1
  LIMIT $2
)
SELECT
  page."id",
  page."code",
  page."name_no" AS "nameNo",
  page."name_en" AS "nameEn",
  page."credits",
  page."study_level" AS "studyLevel",
  page."grade_type" AS "gradeType",
  page."last_year_taught" AS "lastYearTaught",
  page."candidate_count" AS "candidateCount",
  page."average_grade_last_three_years" AS "averageGradeLastThreeYears",
  page."pass_rate_last_three_years" AS "passRateLastThreeYears",
  to_jsonb(page."taught_semesters") AS "taughtSemesters",
  to_jsonb(page."teaching_languages") AS "teachingLanguages",
  to_jsonb(page."campuses") AS "campuses"
FROM page;
