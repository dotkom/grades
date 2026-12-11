import { env } from "@/env"
import type { Auth } from "@grades/backend/auth"
import { inferAdditionalFields } from "better-auth/client/plugins"
import { createAuthClient } from "better-auth/react"

export const authClient = createAuthClient({
  baseURL: env.NEXT_PUBLIC_BACKEND_HOST,
  fetchOptions: {
    credentials: "include",
  },
  plugins: [inferAdditionalFields<Auth>()],
})

export function signIn(callbackURL = env.NEXT_PUBLIC_ORIGIN) {
  return authClient.signIn.social({
    provider: "feide",
    callbackURL,
  })
}

export function signOut() {
  return authClient.signOut({ disableRedirect: true })
}

export type AuthSession = typeof authClient.$Infer.Session
export type SessionUser = AuthSession["user"]
