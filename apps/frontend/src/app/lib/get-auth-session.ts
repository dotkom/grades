import { authClient } from "@/app/lib/auth-client"
import { headers } from "next/headers"

export async function getAuthSession() {
  const requestHeaders = await headers()
  const cookie = requestHeaders.get("cookie")
  if (cookie === null || cookie === "") {
    return null
  }

  const { data, error } = await authClient.getSession({
    fetchOptions: {
      headers: { cookie },
    },
  })
  if (error !== null || data === null) {
    return null
  }

  return data
}
