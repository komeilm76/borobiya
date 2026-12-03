import type { FastifyInstance, FastifyRequest } from "fastify";

const startedAtByRequest = new WeakMap<FastifyRequest, number>();

/**
 * Adds correlation and timing headers to every response.
 *
 * `x-request-id` mirrors Fastify's own request id so a client report can be
 * matched to a server log line. `x-response-time-ms` is a coarse server-side
 * duration (not a browser/network measurement). Neither header carries user
 * data, and neither changes the response body or status.
 */
export function registerRequestContext(app: FastifyInstance): void {
  app.addHook("onRequest", async (request, reply) => {
    startedAtByRequest.set(request, Date.now());
    reply.header("x-request-id", request.id);
  });

  app.addHook("onSend", async (request, reply, payload) => {
    const startedAt = startedAtByRequest.get(request);
    if (startedAt !== undefined) {
      reply.header("x-response-time-ms", String(Math.max(0, Date.now() - startedAt)));
    }
    startedAtByRequest.delete(request);
    return payload;
  });
}
