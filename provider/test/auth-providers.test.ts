import { test } from 'node:test'
import assert from 'node:assert/strict'

import {
  buildChooserActionUrl,
  buildProviderCallbackUrl,
  chooseSignInView,
  getConfiguredProviders,
  isSameOrigin,
  resolveConfiguredProvider,
  stripLocalQueryParams,
  type ProviderBindings,
} from '../src/auth-providers.ts'

const BOTH = {
  GOOGLE_CLIENT_ID: 'google-id',
  GOOGLE_CLIENT_SECRET: 'google-secret',
  GITHUB_CLIENT_ID: 'github-id',
  GITHUB_CLIENT_SECRET: 'github-secret',
}

const GOOGLE_ONLY = {
  GOOGLE_CLIENT_ID: 'google-id',
  GOOGLE_CLIENT_SECRET: 'google-secret',
}

const OAUTH_QUERY =
  'client_id=abc&redirect_uri=https%3A%2F%2Fapp.example%2Fcb&scope=openid&state=xyz&sig=signature&exp=123'

const providerIds = (bindings: ProviderBindings) =>
  getConfiguredProviders(bindings).map((provider) => provider.id)

test('configured providers require both id and secret', () => {
  assert.deepEqual(providerIds(BOTH), ['google', 'github'])
  assert.deepEqual(providerIds(GOOGLE_ONLY), ['google'])
  assert.deepEqual(
    providerIds({ ...BOTH, GITHUB_CLIENT_SECRET: '   ' }),
    ['google'],
  )
})

test('POST provider allowlist rejects unknown and unconfigured providers', () => {
  assert.equal(resolveConfiguredProvider('github', BOTH), 'github')
  assert.equal(resolveConfiguredProvider('github', GOOGLE_ONLY), null)
  assert.equal(resolveConfiguredProvider('evil', BOTH), null)
  assert.equal(resolveConfiguredProvider('', BOTH), null)
  assert.equal(resolveConfiguredProvider(null, BOTH), null)
})

test('POST requires an exact same-origin Origin header', () => {
  const origin = 'https://auth.sanan.no'
  assert.equal(isSameOrigin(origin, origin), true)
  assert.equal(isSameOrigin('https://evil.example', origin), false)
  assert.equal(isSameOrigin(null, origin), false)
  assert.equal(isSameOrigin(undefined, origin), false)
  assert.equal(isSameOrigin(`${origin}/`, origin), false)
})

test('chooser action preserves OAuth params and strips the local switch flag', () => {
  const params = new URLSearchParams(`${OAUTH_QUERY}&switch=1`)
  const action = buildChooserActionUrl({
    route: '/sign-in',
    origin: 'https://auth.sanan.no',
    oauthQuery: params,
  })

  assert.equal(action.origin, 'https://auth.sanan.no')
  assert.equal(action.pathname, '/sign-in')
  assert.equal(action.searchParams.get('switch'), null)
  assert.equal(action.searchParams.get('client_id'), 'abc')
  assert.equal(action.searchParams.get('state'), 'xyz')
  assert.equal(action.searchParams.get('sig'), 'signature')
  assert.equal(action.searchParams.get('exp'), '123')
})

test('select-account preserves signed params and only adds selected on the provider callback', () => {
  const params = new URLSearchParams(`${OAUTH_QUERY}&selected=0`)
  const action = buildChooserActionUrl({
    route: '/select-account',
    origin: 'https://auth.sanan.no',
    oauthQuery: params,
  })
  assert.equal(action.searchParams.get('selected'), null)
  assert.equal(action.searchParams.get('sig'), 'signature')

  // An incoming selected=1 must never be interpreted as a completed selection
  // by POST; the marker is only added to the provider callback.
  const callback = buildProviderCallbackUrl({
    route: '/select-account',
    origin: 'https://auth.sanan.no',
    oauthQuery: new URLSearchParams(`${OAUTH_QUERY}&selected=1`),
  })
  assert.equal(callback.pathname, '/select-account')
  assert.equal(callback.searchParams.getAll('selected').length, 1)
  assert.equal(callback.searchParams.get('selected'), '1')
  assert.equal(callback.searchParams.get('sig'), 'signature')
  assert.equal(callback.searchParams.get('exp'), '123')
  assert.equal(callback.searchParams.get('client_id'), 'abc')
})

test('sign-in callback never carries the local switch flag', () => {
  const callback = buildProviderCallbackUrl({
    route: '/sign-in',
    origin: 'https://auth.sanan.no',
    oauthQuery: new URLSearchParams(`${OAUTH_QUERY}&switch=1&selected=1`),
  })
  assert.equal(callback.pathname, '/sign-in')
  assert.equal(callback.searchParams.get('switch'), null)
  // /sign-in does not own `selected`; it is an OAuth pass-through there.
  assert.equal(callback.searchParams.get('sig'), 'signature')
})

test('stripLocalQueryParams does not mutate the input params', () => {
  const input = new URLSearchParams('switch=1&selected=1&client_id=abc')
  const stripped = stripLocalQueryParams('/sign-in', input)
  assert.equal(input.get('switch'), '1')
  assert.equal(stripped.get('switch'), null)
  assert.equal(stripped.get('client_id'), 'abc')
})

test('a live session resumes authorize instead of prompting again', () => {
  assert.equal(
    chooseSignInView({ hasSession: true, switchAccount: false, configured: ['google', 'github'] }),
    'resume',
  )
  assert.equal(
    chooseSignInView({ hasSession: true, switchAccount: true, configured: ['google', 'github'] }),
    'chooser',
  )
})

test('Google-only keeps the historical direct flow; multiple providers show the chooser', () => {
  assert.equal(
    chooseSignInView({ hasSession: false, switchAccount: false, configured: ['google'] }),
    'direct-google',
  )
  assert.equal(
    chooseSignInView({ hasSession: false, switchAccount: false, configured: ['google', 'github'] }),
    'chooser',
  )
})
