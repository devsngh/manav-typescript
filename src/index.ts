/**
 * Manav — official TypeScript / JavaScript SDK.
 *
 * Basic usage:
 *   import { Client } from "manav-sdk";
 *
 *   const client = new Client({ apiKey: "mnv_..." });
 *   const agents = await client.get("/api/agents");
 */

export { Client } from "./client.js";
export type { ClientOptions, RequestOptions } from "./client.js";
export {
  APIError,
  AuthenticationError,
  ManavError,
  NotFoundError,
  RateLimitError,
  ValidationError,
} from "./exceptions.js";
export type { ManavErrorOptions } from "./exceptions.js";
export { VERSION } from "./version.js";
