import { createNavigation } from "next-intl/navigation"
import { routing } from "./routing"

// Lightweight wrappers around Next.js' navigation
// APIs that consider the routing configuration
export const { Link, redirect, usePathname, useRouter, getPathname } = createNavigation(routing)

export function withSearchParams(pathname: string, searchParams: URLSearchParams): string {
  const search = searchParams.toString()
  if (search === "") {
    return pathname
  }

  return `${pathname}?${search}`
}
