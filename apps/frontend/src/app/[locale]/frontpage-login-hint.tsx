"use client"

import { signIn } from "@/app/lib/auth-client"
import { Link, Paragraph } from "@heroui/react"
import { useTranslations } from "next-intl"

export const FrontpageLoginHint = () => {
  const t = useTranslations("Frontpage")

  return (
    <Paragraph size="sm" color="muted">
      {t.rich("loginHint", {
        login: (chunks) => (
          <Link
            className="font-medium underline"
            onPress={async () => {
              await signIn(window.location.href)
            }}
          >
            {chunks}
          </Link>
        ),
      })}
    </Paragraph>
  )
}
