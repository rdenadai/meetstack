import { setStudioCsrf } from "@meetstack/ui";
import { afterEach, describe, expect, it, vi } from "vitest";
import { crmApi } from "../src/presentation/client.js";

describe("crmApi CSRF", () => {
  afterEach(() => {
    setStudioCsrf(undefined);
    vi.unstubAllGlobals();
  });

  it("sends the studio CSRF token on mutations", async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(JSON.stringify({ id: "e1" }), {
          status: 201,
          headers: { "content-type": "application/json" },
        }),
    );
    vi.stubGlobal("fetch", fetchMock);
    vi.stubGlobal("window", {
      location: {
        href: "http://studio.test/",
        origin: "http://studio.test",
      },
      dispatchEvent: vi.fn(),
    });
    setStudioCsrf("csrf-123");

    await crmApi.createEvent({ eventName: "Conf", edition: "2026" });

    const [url, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toBe("/api/crm/events");
    expect(new Headers(init.headers).get("x-csrf-token")).toBe("csrf-123");
  });
});
