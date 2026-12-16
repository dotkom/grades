export const LetterGrade = {
  A: "A",
  B: "B",
  C: "C",
  D: "D",
  E: "E",
  F: "F",
} as const

export type LetterGrade = (typeof LetterGrade)[keyof typeof LetterGrade]

export const LETTER_GRADE_COLOR_CLASSES: Record<LetterGrade, string> = {
  A: "text-(--grade-a)",
  B: "text-(--grade-b)",
  C: "text-(--grade-c)",
  D: "text-(--grade-d)",
  E: "text-(--grade-e)",
  F: "text-(--grade-f)",
}
