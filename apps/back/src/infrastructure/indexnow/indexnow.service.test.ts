import { HttpResponse, http } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { ConfigService } from "@nestjs/config";
import { z } from "zod";
import { IndexNowService } from "./indexnow.service";

const TEST_KEY = "indexnow-nonproduction-test-fixture";
const INDEXNOW_URL = "https://api.indexnow.org/indexnow";

const body = z.object({
  host: z.string(),
  key: z.string(),
  keyLocation: z.string(),
  urlList: z.array(z.string()),
});

const production = () =>
  new IndexNowService(
    new ConfigService({
      front_url: "https://sarpbc.org/",
      indexnow: { key: TEST_KEY },
      production: true,
    }),
  );

describe(IndexNowService, () => {
  const server = setupServer();
  let requests: Request[];

  const serve = (respond: () => Response) => {
    server.use(
      http.post(INDEXNOW_URL, ({ request }) => {
        requests.push(request.clone());

        return respond();
      }),
    );
  };

  const sent = async () =>
    await Promise.all(
      requests.map(async (request) => body.parse(JSON.parse(await request.text()))),
    );

  beforeAll(() => {
    server.listen({ onUnhandledFrame: "error" });
  });

  beforeEach(() => {
    requests = [];
  });

  afterEach(() => {
    server.resetHandlers();
  });

  afterAll(() => {
    server.close();
  });

  it("submits each path once per locale, with a verifiable key location", async () => {
    serve(() => new HttpResponse(null, { status: 202 }));

    await expect(
      production().submit(["/", "/team/vitality", "/team/vitality"], ["en", "fr", "de"]),
    ).resolves.toBe(true);

    await expect(sent()).resolves.toStrictEqual([
      {
        host: "sarpbc.org",
        key: TEST_KEY,
        keyLocation: `https://sarpbc.org/${TEST_KEY}.txt`,
        urlList: [
          "https://sarpbc.org/",
          "https://sarpbc.org/fr/",
          "https://sarpbc.org/de/",
          "https://sarpbc.org/team/vitality",
          "https://sarpbc.org/fr/team/vitality",
          "https://sarpbc.org/de/team/vitality",
        ],
      },
    ]);
  });

  it("splits a large submission into requests of at most 10,000 URLs", async () => {
    serve(() => new HttpResponse(null, { status: 200 }));
    const paths = Array.from({ length: 6000 }, (_, index) => `/matches/${index}/final`);

    await expect(production().submit(paths, ["en", "fr"])).resolves.toBe(true);

    const bodies = await sent();
    const counts = bodies.map(({ urlList }) => urlList.length);
    expect(counts.toSorted((a, b) => b - a)).toStrictEqual([10_000, 2000]);
  });

  it("sends nothing without a path", async () => {
    serve(() => new HttpResponse(null, { status: 202 }));

    await expect(production().submit([], ["en"])).resolves.toBe(false);
    expect(requests).toHaveLength(0);
  });

  it("does not notify search engines during development", async () => {
    serve(() => new HttpResponse(null, { status: 202 }));

    const service = new IndexNowService(
      new ConfigService({ indexnow: { key: TEST_KEY }, production: false }),
    );

    expect(service.enabled).toBe(false);
    await expect(service.submit(["/"], ["en"])).resolves.toBe(false);
    expect(requests).toHaveLength(0);
  });

  it("does not use any default key when production configuration is missing", async () => {
    serve(() => new HttpResponse(null, { status: 202 }));

    const service = new IndexNowService(
      new ConfigService({ front_url: "https://sarpbc.org", production: true }),
    );

    expect(service.enabled).toBe(false);
    await expect(service.submit(["/"], ["en"])).resolves.toBe(false);
    expect(requests).toHaveLength(0);
  });

  it("reports a failure without throwing when IndexNow cannot be reached", async () => {
    serve(() => HttpResponse.error());

    await expect(production().submit(["/"], ["en"])).resolves.toBe(false);
  });

  it("reports a failure without throwing when IndexNow rejects a notification", async () => {
    serve(() => new HttpResponse(null, { status: 429 }));

    await expect(production().submit(["/"], ["en"])).resolves.toBe(false);
  });
});
