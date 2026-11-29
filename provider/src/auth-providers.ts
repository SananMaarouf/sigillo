// Pure helpers shared by the BetterAuth instance and the sign-in UI.
//
// The provider worker adds the built-in GitHub social provider on top of
// Google. Both sides must agree on whether a provider is available, so this
// module owns the enable check. It deliberately has no runtime imports: the
// Node test suite imports it directly with Node's type stripping.

export type ProviderId = 'google' | 'github'

export type ProviderDefinition = {
  id: ProviderId
  label: string
}

export const PROVIDER_DEFINITIONS: readonly ProviderDefinition[] = [
  { id: 'google', label: 'Google' },
  { id: 'github', label: 'GitHub' },
]

// Only the bindings this module reads. `Env` from worker-configuration.d.ts
// satisfies this structurally, and tests can pass plain objects.
export type ProviderBindings = {
  GOOGLE_CLIENT_ID?: string | null
  GOOGLE_CLIENT_SECRET?: string | null
  GITHUB_CLIENT_ID?: string | null
  GITHUB_CLIENT_SECRET?: string | null
}

export type ProviderCredentials = {
  clientId: string
  clientSecret: string
}

export type SignInRoute = '/sign-in' | '/select-account'

// Query params owned by these routes. They are never forwarded to the OAuth
// identity provider and are stripped before constructing a callback URL.
const LOCAL_QUERY_PARAMS: Record<SignInRoute, readonly string[]> = {
  '/sign-in': ['switch'],
  '/select-account': ['selected'],
}

function nonEmpty(value: string | null | undefined): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : null
}

function readCredentials(
  clientId: string | null | undefined,
  clientSecret: string | null | undefined,
): ProviderCredentials | null {
  const id = nonEmpty(clientId)
  const secret = nonEmpty(clientSecret)
  if (!id || !secret) return null
  return { clientId: id, clientSecret: secret }
}

export function isProviderId(value: string): value is ProviderId {
  return PROVIDER_DEFINITIONS.some((provider) => provider.id === value)
}

export function getProviderCredentials(
  bindings: ProviderBindings,
  provider: ProviderId,
): ProviderCredentials | null {
  switch (provider) {
    case 'google':
      return readCredentials(bindings.GOOGLE_CLIENT_ID, bindings.GOOGLE_CLIENT_SECRET)
    case 'github':
      return readCredentials(bindings.GITHUB_CLIENT_ID, bindings.GITHUB_CLIENT_SECRET)
  }
}

export function isProviderConfigured(bindings: ProviderBindings, provider: ProviderId): boolean {
  return getProviderCredentials(bindings, provider) !== null
}

export function getConfiguredProviders(bindings: ProviderBindings): ProviderDefinition[] {
  return PROVIDER_DEFINITIONS.filter((provider) => isProviderConfigured(bindings, provider.id))
}

// Resolves a submitted FormData `provider` value. Unknown names and providers
// whose bindings are absent are both rejected.
export function resolveConfiguredProvider(
  value: string | null,
  bindings: ProviderBindings,
): ProviderId | null {
  if (!value || !isProviderId(value)) return null
  return isProviderConfigured(bindings, value) ? value : null
}

// The historical Google-only flow skipped the chooser entirely. Keep that
// shortcut when Google is the only configured provider.
export function shouldUseDirectGoogleFlow(configured: readonly ProviderId[]): boolean {
  return configured.length === 1 && configured[0] === 'google'
}

export type SignInView = 'resume' | 'direct-google' | 'chooser'

// Decides what /sign-in renders. A live session resumes the original authorize
// request unless the user explicitly asked to switch accounts.
export function chooseSignInView(args: {
  hasSession: boolean
  switchAccount: boolean
  configured: readonly ProviderId[]
}): SignInView {
  if (args.hasSession && !args.switchAccount) return 'resume'
  if (shouldUseDirectGoogleFlow(args.configured)) return 'direct-google'
  return 'chooser'
}

export function stripLocalQueryParams(
  route: SignInRoute,
  params: URLSearchParams | string,
): URLSearchParams {
  const next = new URLSearchParams(params)
  for (const name of LOCAL_QUERY_PARAMS[route]) next.delete(name)
  return next
}

// Form action for the provider chooser. It carries every original OAuth param
// (including signed `sig`/`exp`) minus this route's local flags.
export function buildChooserActionUrl(args: {
  route: SignInRoute
  origin: string
  oauthQuery: URLSearchParams | string
}): URL {
  const url = new URL(args.route, args.origin)
  url.search = stripLocalQueryParams(args.route, args.oauthQuery).toString()
  return url
}

// Callback handed to BetterAuth for the selected provider. It is always built
// from the known route and the original OAuth query; no request-supplied
// redirect/callback value is trusted. /select-account adds the completion
// marker only here, never on the incoming POST.
export function buildProviderCallbackUrl(args: {
  route: SignInRoute
  origin: string
  oauthQuery: URLSearchParams | string
}): URL {
  const url = buildChooserActionUrl(args)
  if (args.route === '/select-account') url.searchParams.set('selected', '1')
  return url
}

// POST handlers require an exact same-origin Origin header. Missing and
// foreign origins are both rejected.
export function isSameOrigin(
  origin: string | null | undefined,
  requestOrigin: string,
): boolean {
  return typeof origin === 'string' && origin === requestOrigin
}
