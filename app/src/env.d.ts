// Type augmentation for the test-only TEST_MIGRATIONS binding injected via
// miniflare config in vite.config.ts.

declare namespace Cloudflare {
  interface Env {
    TEST_MIGRATIONS: D1Migration[]
    // Strada server token. Not part of wrangler's generated bindings because
    // telemetry is off by default in this fork (blank STRADA_PROJECT_ID). It is
    // only read when a project id is set. If you add it to `secrets.required`
    // and regenerate types, this declaration becomes redundant, not conflicting.
    STRADA_TOKEN: string
  }
}

interface D1Migration {
  name: string
  queries: string[]
}

// nodejs_compat exposes process.env at runtime in Cloudflare Workers.
// Only the subset we actually use is declared to avoid pulling in @types/node.
declare var process: { env: Record<string, string | undefined> }
