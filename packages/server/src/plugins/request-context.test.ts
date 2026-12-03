import Fastify from "fastify";
import { describe, expect, it } from "vitest";
import { registerRequestContext } from "./request-context";

describe("request context plugin", () => {
  it("adds a request id and a non-negative response-time header without changing the body", async () => {
    const app = Fastify({ logger: false });
    registerRequestContext(app);
    app.get("/ping", async () => ({ ok: true }));

    const response = await app.inject({ method: "GET", url: "/ping" });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ ok: true });
    expect(response.headers["x-request-id"]).toBeTruthy();
    expect(Number(response.headers["x-response-time-ms"])).toBeGreaterThanOrEqual(0);
    await app.close();
  });
});
