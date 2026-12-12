import fastifyCors from "@fastify/cors"
import { getLogger } from "@grades/logger"
import { captureException } from "@sentry/node"
import {
  type CreateFastifyContextOptions,
  type FastifyTRPCPluginOptions,
  fastifyTRPCPlugin,
} from "@trpc/server/adapters/fastify"
import { fromNodeHeaders } from "better-auth/node"
import { secondsInDay } from "date-fns/constants"
import fastify from "fastify"
import rawBody from "fastify-raw-body"
import { type AppRouter, appRouter } from "../app-router"
import { createConfiguration } from "../configuration"
import { registerObservabilityProbeRoutes } from "../http-routes/observability-probe"
import "../instrumentation"
import { createAuth, registerAuthRoutes } from "../modules/auth/auth"
import { createServiceLayer, createThirdPartyClients } from "../modules/core"
import { createTrpcContext } from "../trpc"

const logger = getLogger("grades-backend")

const configuration = createConfiguration()
const allowedOrigins = configuration.ALLOWED_ORIGINS.split(",")

const dependencies = createThirdPartyClients(configuration)
const serviceLayer = await createServiceLayer(dependencies)
const auth = createAuth({
  prisma: dependencies.prisma,
  trustedOrigins: allowedOrigins,
  userService: serviceLayer.userService,
})

export async function createFastifyContext({ req }: CreateFastifyContextOptions) {
  try {
    const session = await auth.api.getSession({
      headers: fromNodeHeaders(req.headers),
    })
    if (session === null) {
      return createTrpcContext(serviceLayer, null)
    }

    return createTrpcContext(serviceLayer, { subject: session.user.id })
  } catch (error) {
    // Treat a failed session lookup as a non-authenticated request
    logger.error(error)
    captureException(error)

    return createTrpcContext(serviceLayer, null)
  }
}

const server = fastify({
  routerOptions: {
    maxParamLength: 5000,
  },
})
await server.register(rawBody, {
  field: "rawBody",
  global: false,
  encoding: "utf8",
  runFirst: true,
  routes: [],
  jsonContentTypes: [],
})
server.setErrorHandler((error) => {
  logger.error(error)
  console.error(error)
  captureException(error)
})
await server.register(fastifyCors, {
  origin: allowedOrigins,
  methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization", "Cache-Control", "X-Requested-With", "X-CSRF-Token", "Origin"],
  credentials: true,
  maxAge: secondsInDay,
})

registerAuthRoutes(server, auth)

server.register(fastifyTRPCPlugin, {
  prefix: "/api/trpc",
  trpcOptions: {
    router: appRouter,
    createContext: createFastifyContext,
  } satisfies FastifyTRPCPluginOptions<AppRouter>["trpcOptions"],
})

registerObservabilityProbeRoutes(server)

// Prevent indexing of the backend server
server.addHook("onSend", async (_request, reply, payload) => {
  reply.header("X-Robots-Tag", "noindex, nofollow")
  return payload
})

server.get("/robots.txt", (_request, reply) => {
  reply.header("Content-Type", "text/plain; charset=utf-8")
  return "User-agent: *\nDisallow: /\n"
})

await server.listen({ port: 5555, host: "0.0.0.0" })

logger.info("Started backend server on http://0.0.0.0:5555")
