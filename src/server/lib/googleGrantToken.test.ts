import { createClient, type Client } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import type * as GoogleGrantTokenModule from "./googleGrantToken";

// Real in-memory SQLite: the point of this module is mapping a stored Google
// subject to the local account row id that better-auth 1.7 selects by, which a
// mocked db cannot check.

const mocks = vi.hoisted(() => ({
  env: { DATABASE_PROVIDER: "d1" },
  getAccessToken: vi.fn(),
}));

vi.mock("cloudflare:workers", () => ({ env: mocks.env }));
vi.mock("@/lib/auth", () => ({
  getAuth: () => ({ api: { getAccessToken: mocks.getAccessToken } }),
}));

let client: Client;
let mintGoogleGrantAccessToken: typeof GoogleGrantTokenModule.mintGoogleGrantAccessToken;

beforeAll(async () => {
  client = createClient({ url: "file::memory:" });
  const testDb = drizzle(client);
  // testDb only exists at runtime, so the module under test must load after
  // these mocks: the sanctioned use of doMock + dynamic import.
  vi.doMock("@/db", () => ({ db: testDb }));
  vi.doMock("@/db/d1/client", () => ({ d1Db: testDb }));
  vi.doMock("@/db/pg/client", () => ({ pgDb: null }));
  await client.executeMultiple(`
    CREATE TABLE account (
      id TEXT PRIMARY KEY,
      account_id TEXT NOT NULL,
      provider_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );
    INSERT INTO account (id, account_id, provider_id, user_id, created_at) VALUES
      ('row-old', 'google-sub-a', 'google-search-console', 'u1', 1),
      ('row-new', 'google-sub-b', 'google-search-console', 'u1', 2),
      ('row-ga4', 'google-sub-a', 'google-analytics', 'u1', 3),
      ('row-other', 'google-sub-c', 'google-search-console', 'u2', 4);
  `);
  ({ mintGoogleGrantAccessToken } = await import("./googleGrantToken"));
});

beforeEach(() => {
  mocks.getAccessToken.mockResolvedValue({ accessToken: "tok" });
});

afterAll(() => client.close());

describe("mintGoogleGrantAccessToken", () => {
  it("selects the grant by its local row id, never the Google subject", async () => {
    await expect(
      mintGoogleGrantAccessToken({
        userId: "u1",
        providerId: "google-analytics",
        providerAccountId: "google-sub-a",
      }),
    ).resolves.toBe("tok");
    expect(mocks.getAccessToken).toHaveBeenLastCalledWith({
      body: { accountId: "row-ga4", userId: "u1" },
    });
  });

  it("falls back to the user's oldest grant when no subject is stored", async () => {
    await mintGoogleGrantAccessToken({
      userId: "u1",
      providerId: "google-search-console",
    });
    expect(mocks.getAccessToken).toHaveBeenLastCalledWith({
      body: { accountId: "row-old", userId: "u1" },
    });
  });

  it("never mints for another user's grant", async () => {
    await expect(
      mintGoogleGrantAccessToken({
        userId: "u1",
        providerId: "google-search-console",
        providerAccountId: "google-sub-c",
      }),
    ).resolves.toBeUndefined();
    expect(mocks.getAccessToken).not.toHaveBeenCalled();
  });
});
