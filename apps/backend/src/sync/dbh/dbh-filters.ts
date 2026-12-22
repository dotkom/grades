import * as z from "zod"

export const NTNU_DBH_INSTITUTION_ID = 1150

const selectionFilter = {
  TOP: "top",
  ALL: "all",
  ITEM: "item",
  BETWEEN: "between",
  LIKE: "like",
  LESSTHAN: "lessthan",
} as const

export const filterSchema = z.object({
  variabel: z.string(),
  selection: z.object({
    filter: z.enum(selectionFilter),
    values: z.array(z.coerce.string()),
    exclude: z.array(z.coerce.string()).default([""]),
  }),
})

export const buildFilterSchema = z.object({
  values: z.string().array(),
  exclude: z.string().array(),
})
export type BuildFilterInput = z.infer<typeof buildFilterSchema>

export const institutionFilter = filterSchema.parse({
  variabel: "Institusjonskode",
  selection: {
    filter: selectionFilter.ITEM,
    values: [NTNU_DBH_INSTITUTION_ID],
  },
})

export const taskFilter = filterSchema.parse({
  variabel: "Oppgave (ny fra h2012)",
  selection: {
    filter: selectionFilter.ALL,
    values: ["*"],
    exclude: ["1", "2"],
  },
})

export function buildLevelFilter(input: BuildFilterInput) {
  return filterSchema.parse({
    variabel: "Nivå",
    selection: {
      filter: selectionFilter.ITEM,
      values: input.values,
      exclude: input.exclude,
    },
  })
}
