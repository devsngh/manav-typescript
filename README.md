# Manav TypeScript / JavaScript SDK

Official TypeScript client for the [Manav AI](https://manavagi.com) platform.
Works in Node.js 18+ and modern browsers.

## Install

```bash
npm install manav-sdk
```

Also works with yarn, pnpm, bun.

## Quick start

Generate an API key at [platform.manavagi.com/settings/api-keys](https://platform.manavagi.com/settings/api-keys), then:

```typescript
import { Client } from "manav-sdk";

const client = new Client({ apiKey: "mnv_..." });

// List your agents
const agents = await client.get("/api/agents");
console.log(agents);

// Send a message to an agent
const response = await client.post("/api/chat/dialogues/stream", {
  agent_name: "manav",
  message: "What's on my task list today?",
});
```

Or set the API key via environment variable:

```bash
export MANAV_API_KEY=mnv_...
```

```typescript
import { Client } from "manav-sdk";
const client = new Client(); // picks up MANAV_API_KEY automatically
```

## Typed responses

Pass a type parameter to get proper autocomplete on the response:

```typescript
interface Agent {
  id: string;
  agent_name: string;
  role: string;
}

const agents = await client.get<Agent[]>("/api/agents");
for (const a of agents) {
  console.log(a.agent_name); // ← typed
}
```

## Error handling

The SDK throws typed exceptions:

```typescript
import {
  Client,
  AuthenticationError,
  NotFoundError,
  RateLimitError,
} from "manav-sdk";

const client = new Client({ apiKey: "mnv_..." });

try {
  const result = await client.post("/api/agents", { name: "my-bot" });
} catch (err) {
  if (err instanceof AuthenticationError) {
    console.error("Bad or expired API key");
  } else if (err instanceof RateLimitError) {
    console.error(`Rate limited — retry after ${err.retryAfter}s`);
  } else if (err instanceof NotFoundError) {
    console.error("Resource not found");
  } else {
    throw err;
  }
}
```

Exception hierarchy:

```
ManavError                    // root — catch-all
├── AuthenticationError       // 401 — bad/missing/expired API key
├── NotFoundError             // 404 — resource doesn't exist / no access
├── RateLimitError            // 429 — .retryAfter has seconds
├── ValidationError           // other 4xx — bad payload
└── APIError                  // 5xx — unexpected server error
```

Every exception also exposes `.statusCode` and `.body` for debugging.

## Configuration

```typescript
const client = new Client({
  apiKey: "mnv_...",
  baseUrl: "https://api.manavagi.com", // default
  timeoutMs: 30_000,                    // default
  maxRetries: 2,                        // default — retries on 429/5xx
  fetch: customFetch,                   // optional — bring your own fetch
});
```

## Retries

By default the SDK retries on `429` (rate limit) and `5xx` (server errors),
honoring the `Retry-After` header when present, otherwise using exponential
backoff. Set `maxRetries: 0` to disable.

## Node vs browser

- **Node 18+**: works out of the box using the built-in `fetch`.
- **Node <18**: install a fetch polyfill (`undici`, `node-fetch`) and pass via `{ fetch }`.
- **Browsers**: works. Note that CORS on your API must allow the browser origin
  (already handled for `platform.manavagi.com` in prod).
- **Cloudflare Workers / Deno / Bun**: works — all support standard `fetch`.

## Versioning

Follows [semantic versioning](https://semver.org/). While the SDK is in `0.x`,
minor releases may include breaking changes — pin exact versions in production.

## Development

```bash
git clone https://github.com/devsngh/manav-typescript.git
cd manav-typescript
npm install
npm test
npm run build
```

## Regenerating the low-level API client

The low-level typed API modules (coming in v0.2) are regenerated from the live
OpenAPI schema at `https://api.manavagi.com/openapi.json`. A weekly GitHub Actions
workflow does this automatically and opens a PR when new endpoints appear.

## License

MIT — see [LICENSE](./LICENSE).

## Links

- [Platform](https://manavagi.com)
- [App](https://platform.manavagi.com)
- [Docs](https://docs.manavagi.com)
- [Python SDK](https://github.com/devsngh/manav-python)
- [Issues](https://github.com/devsngh/manav-typescript/issues)
