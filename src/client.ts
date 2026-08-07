/**
 * Manav client — top-level entry point.
 *
 * Wraps native fetch to add:
 *   - X-API-Key auth on every request
 *   - JSON body handling
 *   - Error responses mapped to typed exceptions
 *   - Simple retry on 429/5xx with exponential backoff (honors Retry-After)
 *
 * The `.agents`, `.chat`, `.tasks`, ... namespaces are placeholders here.
 * Once the openapi codegen (`@hey-api/openapi-ts`) lands, they're wired to
 * generated typed API modules — but the top-level ergonomic surface stays
 * stable across regenerations.
 */

import {
  APIError,
  AuthenticationError,
  ManavError,
  NotFoundError,
  RateLimitError,
  ValidationError,
} from "./exceptions.js";
import { VERSION } from "./version.js";

export const DEFAULT_BASE_URL = "https://api.manavagi.com";
export const DEFAULT_TIMEOUT_MS = 30_000;
export const DEFAULT_MAX_RETRIES = 2;
export const USER_AGENT = `manav-sdk/${VERSION}`;

export interface ClientOptions {
  /** API key from platform.manavagi.com/settings/api-keys. Falls back to MANAV_API_KEY env var. */
  apiKey?: string;
  /** API base URL. Defaults to https://api.manavagi.com. */
  baseUrl?: string;
  /** Per-request timeout in milliseconds. Defaults to 30_000. */
  timeoutMs?: number;
  /** Retry count on 429 and 5xx. Defaults to 2. */
  maxRetries?: number;
  /** Custom fetch implementation. Defaults to global fetch. */
  fetch?: typeof fetch;
}

export interface RequestOptions {
  /** Query parameters serialized into the URL. */
  query?: Record<string, string | number | boolean | undefined | null>;
  /** JSON body — serialized automatically. */
  json?: unknown;
  /** Extra headers, merged over the SDK defaults. */
  headers?: Record<string, string>;
  /** Per-request timeout override. */
  timeoutMs?: number;
  /** Per-request retry override. */
  maxRetries?: number;
  /** AbortSignal from the caller. */
  signal?: AbortSignal;
}

function apiKeyFromEnv(): string | undefined {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const envAny = (globalThis as any).process?.env;
  return envAny?.MANAV_API_KEY;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function raiseForStatus(response: Response): Promise<void> {
  if (response.status < 400) return;

  let body: unknown = null;
  let message = `HTTP ${response.status}`;
  try {
    body = await response.clone().json();
    if (body && typeof body === "object") {
      const b = body as { detail?: string; message?: string };
      message = b.detail ?? b.message ?? message;
    }
  } catch {
    body = (await response.clone().text()) || null;
  }

  const options = { statusCode: response.status, body };

  if (response.status === 401) throw new AuthenticationError(message, options);
  if (response.status === 404) throw new NotFoundError(message, options);
  if (response.status === 429) {
    const retryHdr = response.headers.get("Retry-After");
    const retryAfter = retryHdr && /^\d+$/.test(retryHdr) ? parseInt(retryHdr, 10) : undefined;
    throw new RateLimitError(message, { ...options, retryAfter });
  }
  if (response.status < 500) throw new ValidationError(message, options);
  throw new APIError(message, options);
}

export class Client {
  readonly apiKey: string;
  readonly baseUrl: string;
  readonly timeoutMs: number;
  readonly maxRetries: number;
  private readonly _fetch: typeof fetch;

  constructor(options: ClientOptions = {}) {
    const apiKey = options.apiKey ?? apiKeyFromEnv();
    if (!apiKey) {
      throw new AuthenticationError(
        "No API key provided. Pass { apiKey: 'mnv_...' } or set MANAV_API_KEY env var. " +
          "Generate a key at https://platform.manavagi.com/settings/api-keys",
      );
    }
    this.apiKey = apiKey;
    this.baseUrl = (options.baseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, "");
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.maxRetries = options.maxRetries ?? DEFAULT_MAX_RETRIES;
    this._fetch = options.fetch ?? globalThis.fetch;
    if (!this._fetch) {
      throw new ManavError(
        "No fetch implementation available. Pass { fetch } explicitly, or use Node 18+.",
      );
    }
  }

  private buildUrl(path: string, query?: RequestOptions["query"]): string {
    const url = new URL(path, this.baseUrl + "/");
    if (query) {
      for (const [k, v] of Object.entries(query)) {
        if (v === undefined || v === null) continue;
        url.searchParams.set(k, String(v));
      }
    }
    return url.toString();
  }

  private buildHeaders(extra?: Record<string, string>): Record<string, string> {
    return {
      "X-API-Key": this.apiKey,
      "User-Agent": USER_AGENT,
      "Accept": "application/json",
      ...extra,
    };
  }

  /**
   * Low-level request with retry-on-429/5xx.
   * Use only if a high-level namespace doesn't cover what you need.
   */
  async request(method: string, path: string, options: RequestOptions = {}): Promise<Response> {
    const maxRetries = options.maxRetries ?? this.maxRetries;
    const timeoutMs = options.timeoutMs ?? this.timeoutMs;
    let attempt = 0;

    // eslint-disable-next-line no-constant-condition
    while (true) {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
      // If caller passed a signal, honor both.
      options.signal?.addEventListener("abort", () => controller.abort(), { once: true });

      let response: Response;
      try {
        const headers = this.buildHeaders(options.headers);
        if (options.json !== undefined) headers["Content-Type"] = "application/json";
        response = await this._fetch(this.buildUrl(path, options.query), {
          method,
          headers,
          body: options.json !== undefined ? JSON.stringify(options.json) : undefined,
          signal: controller.signal,
        });
      } finally {
        clearTimeout(timeoutId);
      }

      if (response.status < 429 || attempt >= maxRetries) {
        await raiseForStatus(response);
        return response;
      }
      const retryHdr = response.headers.get("Retry-After");
      const delayMs =
        retryHdr && /^\d+$/.test(retryHdr) ? parseInt(retryHdr, 10) * 1000 : 2 ** attempt * 1000;
      await sleep(delayMs);
      attempt++;
    }
  }

  async get<T = unknown>(path: string, options: RequestOptions = {}): Promise<T> {
    const r = await this.request("GET", path, options);
    return (await r.json()) as T;
  }

  async post<T = unknown>(path: string, json?: unknown, options: RequestOptions = {}): Promise<T> {
    const r = await this.request("POST", path, { ...options, json });
    return (await r.json()) as T;
  }

  async patch<T = unknown>(
    path: string,
    json?: unknown,
    options: RequestOptions = {},
  ): Promise<T> {
    const r = await this.request("PATCH", path, { ...options, json });
    return (await r.json()) as T;
  }

  async put<T = unknown>(path: string, json?: unknown, options: RequestOptions = {}): Promise<T> {
    const r = await this.request("PUT", path, { ...options, json });
    return (await r.json()) as T;
  }

  async delete<T = unknown>(path: string, options: RequestOptions = {}): Promise<T> {
    const r = await this.request("DELETE", path, options);
    // 204 No Content — return undefined as T
    if (r.status === 204) return undefined as T;
    return (await r.json()) as T;
  }
}
