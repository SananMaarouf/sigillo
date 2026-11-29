// Provider secret bindings.
//
// These live here rather than in the Wrangler-generated
// worker-configuration.d.ts so regenerating types does not wipe them and the
// generated file stays free of deployment-specific secret names. No values are
// declared here, only binding names.
//
// Google is expected on every deployment. GitHub is optional: the runtime
// enables it only when both GitHub bindings are non-empty.
declare namespace Cloudflare {
  interface Env {
    BETTER_AUTH_SECRET: string
    GOOGLE_CLIENT_ID: string
    GOOGLE_CLIENT_SECRET: string
    GITHUB_CLIENT_ID?: string
    GITHUB_CLIENT_SECRET?: string
  }
}
