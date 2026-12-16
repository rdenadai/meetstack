import { randomUUID } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { Readable } from "node:stream";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  S3StorageAdapter,
  createDatabase,
  PostgresPresentationRepository,
  InMemoryPresentationRepository,
} from "@meetstack/core/server";
import {
  DocumentConversionError,
  LivePresentationService,
  type DocumentConverter,
} from "@meetstack/module-live-presentations/server";
import { buildServer } from "../src/server.js";

const apps: ReturnType<typeof buildServer>[] = [];
afterEach(async () => {
  for (const app of apps.splice(0)) await app.close();
});

async function bootstrapAdmin(app: ReturnType<typeof buildServer>) {
  const bootstrapResponse = await app.inject({
    method: "POST",
    url: "/api/auth/bootstrap",
    payload: {
      name: "Admin Test",
      email: "admin@test.local",
      password: "admin-password-123",
    },
  });
  expect(bootstrapResponse.statusCode).toBe(201);
  const loginResponse = await app.inject({
    method: "POST",
    url: "/api/auth/login",
    payload: { email: "admin@test.local", password: "admin-password-123" },
    headers: { authorization: `Bearer ${bootstrapResponse.json().csrfToken}` },
  });
  expect(loginResponse.statusCode).toBe(200);
  const login = loginResponse.json();
  const cookie = loginResponse.headers["set-cookie"];
  return {
    cookie: Array.isArray(cookie) ? cookie[0] : cookie,
    "x-csrf-token": login.csrfToken,
  };
}

async function enableExternalSources(
  app: ReturnType<typeof buildServer>,
  adminAuth: Record<string, string>,
) {
  const currentResponse = await app.inject({
    method: "GET",
    url: "/api/admin/modules/presentations/settings",
    headers: adminAuth,
  });
  expect(currentResponse.statusCode).toBe(200);
  const current = currentResponse.json();
  const settings = structuredClone(current.global.settings);
  settings.sources.google_slides.enabled = true;
  settings.sources.canva.enabled = true;
  const updateResponse = await app.inject({
    method: "PUT",
    url: "/api/admin/modules/presentations/settings",
    headers: adminAuth,
    payload: {
      settings,
      reason: "Enable external sources for import transport tests",
      expectedVersion: current.global.version,
    },
  });
  expect(updateResponse.statusCode).toBe(200);
}

function setup(failure = false, presentationService?: LivePresentationService) {
  const storage = new S3StorageAdapter({
    bucket: "test-import",
    region: "us-east-1",
  });
  const upload = vi
    .spyOn(storage, "upload")
    .mockImplementation(async (key, body) => {
      if (body instanceof Readable) for await (const chunk of body) void chunk;
      return { key, etag: undefined };
    });
  const remove = vi.spyOn(storage, "delete").mockResolvedValue();
  vi.spyOn(storage, "download").mockImplementation(async () => ({
    body: Readable.from(Buffer.from("PNG")),
    contentType: "image/png",
    contentLength: 3,
    contentRange: undefined,
    etag: undefined,
  }));
  const converter: DocumentConverter = {
    async convert(directory, _source, onPage) {
      const path = join(directory, "page.png");
      await writeFile(path, "PNG");
      await onPage(path, 1);
      if (failure) throw new DocumentConversionError(422, "Invalid document");
      return 1;
    },
  };
  const app = buildServer({
    storage,
    documentConverter: converter,
    presentationService,
  });
  apps.push(app);
  return { app, upload, remove };
}

const request = {
  method: "POST" as const,
  url: "/api/presentations/import?title=Imported",
  headers: { "content-type": "application/pdf" },
  payload: Buffer.from("%PDF-1.4\nfixture"),
};

describe("presentation import transport", () => {
  it("persists a protected deck with public slide proxy and no credentials", async () => {
    const { app, upload } = setup();
    const adminAuth = await bootstrapAdmin(app);
    const response = await app.inject({
      ...request,
      headers: { ...request.headers, ...adminAuth },
    });
    expect(response.statusCode).toBe(201);
    const { id, deck, hostToken } = response.json();
    expect(hostToken).toMatch(/^[a-f0-9]{64}$/);
    expect(deck.source).toBe("pdf");
    expect(deck.conversionStatus).toBe("completed");
    expect(upload).toHaveBeenCalledOnce();
    // Without credentials should return 401
    expect(
      (await app.inject(`/api/presentations/decks/${id}`)).statusCode,
    ).toBe(401);
    // With hostToken + session cookie should succeed and return the deck
    const authorized = await app.inject({
      url: `/api/presentations/decks/${id}`,
      headers: { ...adminAuth, authorization: `Bearer ${hostToken}` },
    });
    expect(authorized.statusCode).toBe(200);
    const authorizedDeck = authorized.json();
    expect(authorizedDeck.slides).toHaveLength(deck.slides.length);
    expect(authorizedDeck.slides[0].id).toBe("slide-0-qr");
    expect(authorizedDeck.slides[1].order).toBe(1);
    // Public slide proxy should work without auth
    const image = await app.inject(deck.slides[1].imageUrl);
    expect(image.statusCode).toBe(200);
    expect(image.headers["content-type"]).toBe("image/png");
    expect(image.body).not.toContain(hostToken);
    expect(
      (
        await app.inject(
          `/api/presentations/decks/${id}/slides/${randomUUID()}/image`,
        )
      ).statusCode,
    ).toBe(404);
  });

  it("compensates uploaded artifacts when conversion fails", async () => {
    const { app, upload, remove } = setup(true);
    const adminAuth = await bootstrapAdmin(app);
    expect(
      (
        await app.inject({
          ...request,
          headers: { ...request.headers, ...adminAuth },
        })
      ).statusCode,
    ).toBe(422);
    expect(remove).toHaveBeenCalledWith(upload.mock.calls[0]![0]);
  });

  it("compensates artifacts when durable deck creation fails", async () => {
    const repository = new InMemoryPresentationRepository();
    vi.spyOn(repository, "createDeck").mockRejectedValue(
      new Error("Database unavailable"),
    );
    const { app, upload, remove } = setup(
      false,
      new LivePresentationService(repository),
    );
    const adminAuth = await bootstrapAdmin(app);
    expect(
      (
        await app.inject({
          ...request,
          headers: { ...request.headers, ...adminAuth },
        })
      ).statusCode,
    ).toBe(503);
    expect(remove).toHaveBeenCalledWith(upload.mock.calls[0]![0]);
  });

  it("rejects oversized and mismatched documents before conversion", async () => {
    const { app, upload } = setup();
    const adminAuth = await bootstrapAdmin(app);
    expect(
      (
        await app.inject({
          ...request,
          headers: { ...request.headers, ...adminAuth },
          payload: Buffer.from("not pdf"),
        })
      ).statusCode,
    ).toBe(415);
    expect(
      (
        await app.inject({
          ...request,
          headers: { ...request.headers, ...adminAuth },
          payload: Buffer.alloc(15 * 1024 * 1024 + 1),
        })
      ).statusCode,
    ).toBe(413);
    expect(upload).not.toHaveBeenCalled();
  });

  it("imports Google Slides presentations and creates embed deck with Slide 0 QR code", async () => {
    const { app } = setup();
    const adminAuth = await bootstrapAdmin(app);
    await enableExternalSources(app, adminAuth);
    const res = await app.inject({
      method: "POST",
      url: "/api/presentations/import/external",
      headers: { "content-type": "application/json", ...adminAuth },
      payload: {
        title: "Minha Apresentação Google",
        url: "https://docs.google.com/presentation/d/1XJyeFOEY-GVgJmKQT9JZ8IvbxGmLkh1K6IKh_1RZoGk/edit?usp=sharing",
        mode: "embed",
      },
    });
    expect(res.statusCode).toBe(201);
    const data = JSON.parse(res.body);
    expect(data.deck.source).toBe("google_slides");
    expect(data.deck.capabilities.offline).toBe(false);
    expect(data.deck.capabilities.laser).toBe(true);
    expect(data.deck.slides).toHaveLength(2);
    expect(data.deck.slides[0].id).toBe("slide-0-qr");
    expect(data.deck.slides[1].visualType).toBe("embed");
    expect(data.deck.slides[1].externalEmbedUrl).toContain(
      "https://docs.google.com/presentation/d/1XJyeFOEY-GVgJmKQT9JZ8IvbxGmLkh1K6IKh_1RZoGk/embed",
    );
  });

  it("imports Canva presentations and creates embed deck", async () => {
    const { app } = setup();
    const adminAuth = await bootstrapAdmin(app);
    await enableExternalSources(app, adminAuth);
    const res = await app.inject({
      method: "POST",
      url: "/api/presentations/import/external",
      headers: { "content-type": "application/json", ...adminAuth },
      payload: {
        title: "Design Canva",
        url: "https://www.canva.com/design/DAHYfLAZ1mg/2XKwJCjD4LxyD8_VZ_fuFA/edit?utm_content=DAHYfLAZ1mg",
      },
    });
    expect(res.statusCode).toBe(201);
    const data = JSON.parse(res.body);
    expect(data.deck.source).toBe("canva");
    expect(data.deck.slides[1].externalEmbedUrl).toBe(
      "https://www.canva.com/design/DAHYfLAZ1mg/2XKwJCjD4LxyD8_VZ_fuFA/view?embed",
    );
  });

  it("blocks SSRF attempts on external presentation import", async () => {
    const { app } = setup();
    const adminAuth = await bootstrapAdmin(app);
    const res = await app.inject({
      method: "POST",
      url: "/api/presentations/import/external",
      headers: { "content-type": "application/json", ...adminAuth },
      payload: {
        url: "https://127.0.0.1/evil",
      },
    });
    expect(res.statusCode).toBe(403);

    const res2 = await app.inject({
      method: "POST",
      url: "/api/presentations/import/external",
      headers: { "content-type": "application/json", ...adminAuth },
      payload: {
        url: "https://evil.com/fake",
      },
    });
    expect(res2.statusCode).toBe(400);
  });

  it("fails closed without configured object storage", async () => {
    const app = buildServer();
    const adminAuth = await bootstrapAdmin(app);
    apps.push(app);
    expect(
      (
        await app.inject({
          ...request,
          headers: { ...request.headers, ...adminAuth },
        })
      ).statusCode,
    ).toBe(503);
  });
});

it.skipIf(
  !process.env.MEETSTACK_TEST_DATABASE_URL ||
    !process.env.MEETSTACK_TEST_S3_ENDPOINT,
)(
  "persists imported artifacts across API instances using PostgreSQL and S3",
  async () => {
    const database = createDatabase({
      connectionString: process.env.MEETSTACK_TEST_DATABASE_URL,
    });
    const bucket = `presentation-${randomUUID()}`;
    const makeStorage = () =>
      new S3StorageAdapter({
        bucket,
        region: "us-east-1",
        endpoint: process.env.MEETSTACK_TEST_S3_ENDPOINT,
        forcePathStyle: true,
        credentials: {
          accessKeyId: process.env.MEETSTACK_TEST_S3_ACCESS_KEY_ID!,
          secretAccessKey: process.env.MEETSTACK_TEST_S3_SECRET_ACCESS_KEY!,
        },
      });
    const storage = makeStorage();
    await storage.ensureBucket({ createIfMissing: true });
    const first = buildServer({
      storage,
      presentationService: new LivePresentationService(
        new PostgresPresentationRepository(database.db),
      ),
      documentConverter: {
        async convert(directory, _source, onPage) {
          const path = join(directory, "page.png");
          await writeFile(path, "PNG durable artifact");
          await onPage(path, 1);
          return 1;
        },
      },
    });
    const second = buildServer({
      storage: makeStorage(),
      presentationService: new LivePresentationService(
        new PostgresPresentationRepository(database.db),
      ),
    });
    let key: string | undefined;
    try {
      const address = await first.listen({ host: "127.0.0.1", port: 0 });
      const response = await fetch(`${address}${request.url}`, {
        method: "POST",
        headers: request.headers,
        body: request.payload,
      });
      expect(response.status).toBe(201);
      const { id, deck, hostToken } = (await response.json()) as {
        id: string;
        deck: { slides: { id: string; imageUrl: string }[] };
        hostToken: string;
      };
      const slide = deck.slides[0]!;
      key = `presentations/${id}/${slide.id}.png`;
      expect(
        (
          await second.inject({
            url: `/api/presentations/decks/${id}`,
            headers: { authorization: `Bearer ${hostToken}` },
          })
        ).statusCode,
      ).toBe(200);
      const image = await second.inject(slide.imageUrl);
      expect(image.statusCode).toBe(200);
      expect(image.body).toBe("PNG durable artifact");
    } finally {
      if (key) await storage.delete(key);
      await first.close();
      await second.close();
      await database.close();
    }
  },
  60_000,
);
