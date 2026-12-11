import { env } from "@/env"
import type { AppRouter } from "@grades/backend"
import * as trpc from "@trpc/client"
import { headers } from "next/headers"
import superjson from "superjson"

export const server = trpc.createTRPCProxyClient<AppRouter>({
  links: [
    trpc.httpLink({
      transformer: superjson,
      url: `${env.BACKEND_HOST}/api/trpc`,
      headers: async () => {
        const requestHeaders = await headers()
        const cookie = requestHeaders.get("cookie")
        if (cookie == null || cookie === "") {
          return {}
        }

        return { cookie }
      },
    }),
  ],
})

/**
 * A static TRPC client that can be used to fetch data without headers, e.g. for sitemap generation.
 */
export const staticServer = trpc.createTRPCProxyClient<AppRouter>({
  links: [
    trpc.httpLink({
      transformer: superjson,
      url: `${env.BACKEND_HOST}/api/trpc`,
    }),
  ],
})
