export const SearchFieldSize = {
  sm: "sm",
  lg: "lg",
} as const

export type SearchFieldSize = (typeof SearchFieldSize)[keyof typeof SearchFieldSize]

export const searchFieldSizeClassNames = {
  [SearchFieldSize.sm]: {
    group: "h-9",
    input: "text-sm",
  },
  [SearchFieldSize.lg]: {
    group: "h-12",
    input: "text-base",
  },
} as const
