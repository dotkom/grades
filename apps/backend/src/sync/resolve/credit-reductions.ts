import type { CreditsReduction } from "../ntnu/course-page-parser"

/**
 * Combines credit reductions from the Norwegian and English NTNU pages.
 * When both pages list the same overlapping course, the Norwegian amount is kept.
 */
export function combineNorwegianAndEnglishNtnuCreditReductions(
  norwegianCreditReductions: CreditsReduction[],
  englishCreditReductions: CreditsReduction[]
): CreditsReduction[] {
  const reductionCreditsByCourseCode = new Map<string, number>()

  for (const reduction of englishCreditReductions) {
    reductionCreditsByCourseCode.set(reduction.overlapCourseCode, reduction.reductionCredits)
  }

  for (const reduction of norwegianCreditReductions) {
    reductionCreditsByCourseCode.set(reduction.overlapCourseCode, reduction.reductionCredits)
  }

  return [...reductionCreditsByCourseCode.entries()].map(([overlapCourseCode, reductionCredits]) => ({
    overlapCourseCode,
    reductionCredits,
  }))
}
