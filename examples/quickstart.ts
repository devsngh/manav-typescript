/**
 * Quickstart — list your agents.
 *
 * Set MANAV_API_KEY first:
 *   export MANAV_API_KEY=mnv_...
 *
 * Then run:
 *   npx tsx examples/quickstart.ts
 */

import { AuthenticationError, Client, RateLimitError } from "manav-sdk";

async function main(): Promise<void> {
  try {
    const client = new Client();
    const agents = await client.get<unknown[]>("/api/agents");
    console.log(`Found ${Array.isArray(agents) ? agents.length : "?"} agents`);
    if (Array.isArray(agents)) {
      for (const a of agents.slice(0, 3)) {
        const r = a as { agent_name?: string; name?: string };
        console.log(`  - ${r.agent_name ?? r.name ?? "?"}`);
      }
    }
  } catch (err) {
    if (err instanceof AuthenticationError) {
      console.error("Set MANAV_API_KEY env var — get a key from");
      console.error("https://platform.manavagi.com/settings/api-keys");
    } else if (err instanceof RateLimitError) {
      console.error(`Rate limited — try again in ${err.retryAfter ?? 60}s`);
    } else {
      throw err;
    }
  }
}

main();
