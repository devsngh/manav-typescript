/**
 * Smoke tests — no live API calls. Uses a mock fetch to verify wiring.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  APIError,
  AuthenticationError,
  Client,
  ManavError,
  NotFoundError,
  RateLimitError,
  VERSION,
  ValidationError,
} from "../src/index.js";

describe("VERSION", () => {
  it("is a semver-ish string", () => {
    expect(typeof VERSION).toBe("string");
    expect(VERSION.split(".").length).toBeGreaterThanOrEqual(3);
  });
});

describe("Client init", () => {
  const OLD_ENV = process.env.MANAV_API_KEY;

  beforeEach(() => {
    delete process.env.MANAV_API_KEY;
  });

  afterEach(() => {
    if (OLD_ENV !== undefined) process.env.MANAV_API_KEY = OLD_ENV;
  });

  it("throws AuthenticationError when no key is provided", () => {
    expect(() => new Client()).toThrow(AuthenticationError);
  });

  it("reads apiKey from MANAV_API_KEY env var", () => {
    process.env.MANAV_API_KEY = "mnv_env_key";
    const c = new Client();
    expect(c.apiKey).toBe("mnv_env_key");
  });

  it("explicit apiKey wins over env var", () => {
    process.env.MANAV_API_KEY = "mnv_env";
    const c = new Client({ apiKey: "mnv_explicit" });
    expect(c.apiKey).toBe("mnv_explicit");
  });

  it("defaults to production base URL", () => {
    const c = new Client({ apiKey: "mnv_x" });
    expect(c.baseUrl).toBe("https://api.manavagi.com");
  });

  it("strips trailing slashes from baseUrl", () => {
    const c = new Client({ apiKey: "mnv_x", baseUrl: "https://custom.example.com///" });
    expect(c.baseUrl).toBe("https://custom.example.com");
  });
});

describe("Exception hierarchy", () => {
  it("all subclasses inherit from ManavError", () => {
    expect(new AuthenticationError("x")).toBeInstanceOf(ManavError);
    expect(new NotFoundError("x")).toBeInstanceOf(ManavError);
    expect(new RateLimitError("x")).toBeInstanceOf(ManavError);
    expect(new ValidationError("x")).toBeInstanceOf(ManavError);
    expect(new APIError("x")).toBeInstanceOf(ManavError);
  });

  it("RateLimitError carries retryAfter", () => {
    const e = new RateLimitError("too many", { retryAfter: 42, statusCode: 429 });
    expect(e.retryAfter).toBe(42);
    expect(e.statusCode).toBe(429);
  });

  it("errors preserve status code and body", () => {
    const e = new APIError("boom", { statusCode: 500, body: { detail: "kaboom" } });
    expect(e.statusCode).toBe(500);
    expect(e.body).toEqual({ detail: "kaboom" });
  });
});

describe("Client.request", () => {
  it("sends X-API-Key header on requests", async () => {
    const mockFetch = vi.fn(async () =>
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );

    const client = new Client({ apiKey: "mnv_test_hdr", fetch: mockFetch });
    await client.get("/api/agents");

    expect(mockFetch).toHaveBeenCalledOnce();
    const [, init] = mockFetch.mock.calls[0];
    const headers = (init as RequestInit).headers as Record<string, string>;
    expect(headers["X-API-Key"]).toBe("mnv_test_hdr");
    expect(headers["User-Agent"]).toMatch(/^manav-sdk\//);
  });

  it("maps 401 → AuthenticationError", async () => {
    const mockFetch = vi.fn(async () =>
      new Response(JSON.stringify({ detail: "bad key" }), {
        status: 401,
        headers: { "content-type": "application/json" },
      }),
    );
    const client = new Client({ apiKey: "mnv_x", fetch: mockFetch, maxRetries: 0 });
    await expect(client.get("/foo")).rejects.toThrow(AuthenticationError);
  });

  it("maps 404 → NotFoundError", async () => {
    const mockFetch = vi.fn(async () => new Response("{}", { status: 404 }));
    const client = new Client({ apiKey: "mnv_x", fetch: mockFetch, maxRetries: 0 });
    await expect(client.get("/foo")).rejects.toThrow(NotFoundError);
  });

  it("maps 500 → APIError", async () => {
    const mockFetch = vi.fn(async () => new Response("{}", { status: 500 }));
    const client = new Client({ apiKey: "mnv_x", fetch: mockFetch, maxRetries: 0 });
    await expect(client.get("/foo")).rejects.toThrow(APIError);
  });
});
