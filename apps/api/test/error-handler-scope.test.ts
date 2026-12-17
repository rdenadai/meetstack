import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { ModuleRegistry, SessionService } from "@meetstack/core";
import { buildServer } from "../src/server.js";
import { bootstrapAdminSession } from "./helpers/auth-test-helper.js";

// Module error handlers must stay scoped to their own routes instead of
// replacing the root handler for every route.
describe("module error handler scope", () => {
  let app: FastifyInstance;
  let headers: Record<string, string>;

  beforeAll(async () => {
    app = buildServer({
      registry: new ModuleRegistry(),
      sessionService: new SessionService(),
    });
    await app.ready();
    headers = (await bootstrapAdminSession(app)).headers;
  });

  afterAll(async () => {
    await app.close();
  });

  const invalidJson = (url: string) =>
    app.inject({
      method: "POST",
      url,
      headers: { ...headers, "content-type": "application/json" },
      payload: "{not-json",
    });

  it("keeps interaction 404 errors as 404", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/api/interactions/rooms/NOPE00/state",
      headers,
    });
    expect(res.statusCode).toBe(404);
    expect(res.json().message).not.toMatch(/CRM/);
  });

  it.each(["/api/sessions", "/api/interactions/rooms", "/api/crm/events"])(
    "returns 400 for invalid JSON on %s",
    async (url) => {
      const res = await invalidJson(url);
      expect(res.statusCode).toBe(400);
      expect(res.json().code).toBe("FST_ERR_CTP_INVALID_JSON_BODY");
    },
  );
});
