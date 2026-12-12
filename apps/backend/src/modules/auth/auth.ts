import type { DBClient } from "@grades/db"
import { config, defineConfiguration } from "@grades/environment"
import { getLogger } from "@grades/logger"
import { betterAuth } from "better-auth"
import { prismaAdapter } from "better-auth/adapters/prisma"
import { APIError, createAuthMiddleware } from "better-auth/api"
import { fromNodeHeaders } from "better-auth/node"
import { decryptOAuthToken } from "better-auth/oauth2"
import { genericOAuth } from "better-auth/plugins/generic-oauth"
import { minutesToSeconds } from "date-fns"
import { secondsInDay } from "date-fns/constants"
import type { FastifyInstance } from "fastify"
import type { UserService } from "../user/user-service"

const FeideProviderId = "feide"
const logger = getLogger("auth")

const authEnv = defineConfiguration({
  BETTER_AUTH_SECRET: config(process.env.BETTER_AUTH_SECRET),
  BETTER_AUTH_URL: config(process.env.BETTER_AUTH_URL, {
    prd: "https://api.grades.no",
    dev: "http://localhost:5555",
  }),
  AUTH_FEIDE_ISSUER: config(process.env.AUTH_FEIDE_ISSUER, "https://auth.dataporten.no"),
  AUTH_FEIDE_CLIENT_ID: config(process.env.AUTH_FEIDE_CLIENT_ID),
  AUTH_FEIDE_CLIENT_SECRET: config(process.env.AUTH_FEIDE_CLIENT_SECRET),
})

// Better-auth doesn't have an option for not mounting certain paths, so we manually only allow the few paths required for authentication.
const ALLOWED_AUTH_PATHS = new Set(["/sign-in/social", "/callback/:id", "/get-session", "/sign-out", "/error"])

type CreateAuthOptions = {
  prisma: DBClient
  userService: UserService
  trustedOrigins: string[]
}

export function createAuth({ prisma, userService, trustedOrigins }: CreateAuthOptions) {
  const isProduction = (process.env.DOPPLER_ENVIRONMENT ?? "dev") === "prd"

  return betterAuth({
    baseURL: authEnv.BETTER_AUTH_URL,
    secret: authEnv.BETTER_AUTH_SECRET,
    trustedOrigins,
    database: prismaAdapter(prisma, {
      provider: "postgresql",
    }),
    rateLimit: {
      enabled: true,
      storage: "database",
    },
    session: {
      expiresIn: secondsInDay * 7,
      updateAge: secondsInDay,
      cookieCache: {
        enabled: true,
        maxAge: minutesToSeconds(5),
        strategy: "compact",
      },
    },
    account: {
      encryptOAuthTokens: true,
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (!ALLOWED_AUTH_PATHS.has(ctx.path)) {
          throw new APIError("NOT_FOUND")
        }

        if (ctx.path === "/callback/:id" && ctx.params?.id !== FeideProviderId) {
          throw new APIError("NOT_FOUND")
        }
      }),
      after: createAuthMiddleware(async (ctx) => {
        if (ctx.path !== "/callback/:id" || ctx.params?.id !== FeideProviderId) {
          return
        }

        const newSession = ctx.context.newSession
        if (newSession === null) {
          return
        }

        const feideAccount = await ctx.context.internalAdapter
          .findAccounts(newSession.user.id)
          .then((accounts) => accounts.find((account) => account.providerId === FeideProviderId))
        if (feideAccount?.accessToken == null || feideAccount.accessToken === "") {
          return
        }

        const accessToken = await decryptOAuthToken(feideAccount.accessToken, ctx.context)

        try {
          await prisma.$transaction(async (tx) => {
            await userService.syncFeideGroups(tx, newSession.user.id, accessToken)
          })
        } catch (cause) {
          logger.error("Failed to sync Feide groups for user %s: %o", newSession.user.id, cause)
        }
      }),
    },
    user: {
      additionalFields: {
        feideSubject: {
          type: "string",
          required: true,
          input: true,
        },
      },
    },
    databaseHooks: {
      user: {
        update: {
          before: async (data) => {
            // feideSubject is immutable after creation
            if ("feideSubject" in data) {
              const { feideSubject: _, ...rest } = data
              return { data: rest }
            }
          },
        },
      },
    },
    advanced: {
      database: {
        generateId: "uuid",
        joins: true,
      },
      crossSubDomainCookies: {
        enabled: isProduction,
        domain: "grades.no",
      },
    },
    plugins: [
      genericOAuth({
        config: [
          {
            providerId: FeideProviderId,
            clientId: authEnv.AUTH_FEIDE_CLIENT_ID,
            clientSecret: authEnv.AUTH_FEIDE_CLIENT_SECRET,
            discoveryUrl: `${authEnv.AUTH_FEIDE_ISSUER}/.well-known/openid-configuration`,
            scopes: [
              "openid",
              "email",
              "profile",
              "groups-edu",
            ],
            overrideUserInfo: true,
            mapProfileToUser: (profile) => ({
              feideSubject: profile.sub,
            }),
          },
        ],
      }),
    ],
  })
}

export type Auth = ReturnType<typeof createAuth>

/**
 * https://better-auth.com/docs/integrations/fastify
 */
export function registerAuthRoutes(server: FastifyInstance, auth: Auth) {
  server.route({
    method: ["GET", "POST"],
    url: "/api/auth/*",
    async handler(request, reply) {
      try {
        const url = new URL(request.url, authEnv.BETTER_AUTH_URL)
        const headers = fromNodeHeaders(request.headers)

        const hasBody = request.method !== "GET" && request.method !== "HEAD" && request.body != null
        const req = new Request(url.toString(), {
          method: request.method,
          headers,
          ...(hasBody ? { body: JSON.stringify(request.body) } : {}),
        })

        const response = await auth.handler(req)
        reply.status(response.status)
        const setCookies = response.headers.getSetCookie()

        response.headers.forEach((value, key) => {
          if (key.toLowerCase() === "set-cookie") {
            return
          }
          reply.header(key, value)
        })

        if (setCookies.length > 0) {
          reply.header("set-cookie", setCookies)
        }

        const body = response.body === null ? null : await response.text()
        return reply.send(body)
      } catch (cause) {
        logger.error("Authentication request failed: %o", cause)
        return reply.status(500).send({
          error: "Internal authentication error",
          code: "AUTH_FAILURE",
        })
      }
    },
  })
}
