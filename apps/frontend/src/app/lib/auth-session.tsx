"use client"

import type { AuthSession } from "@/app/lib/auth-client"
import { authClient } from "@/app/lib/auth-client"
import { createContext, useContext, type PropsWithChildren } from "react"

const AuthSessionContext = createContext<AuthSession | null>(null)

export function AuthSessionProvider({
  initialAuthSession,
  children,
}: PropsWithChildren<{ initialAuthSession: AuthSession | null }>) {
  return <AuthSessionContext value={initialAuthSession}>{children}</AuthSessionContext>
}

export function useAuthSession() {
  const initialAuthSession = useContext(AuthSessionContext)
  const { data, isPending } = authClient.useSession()
  const authSession = isPending ? initialAuthSession : data
  const sessionUser = authSession?.user ?? null

  return {
    authSession,
    sessionUser,
    isSignedIn: sessionUser !== null,
  }
}
