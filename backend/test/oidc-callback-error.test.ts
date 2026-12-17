import http from 'node:http'
import type { AddressInfo } from 'node:net'

import * as client from 'openid-client'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { callbackErrorCode } from '../src/lib/oidc.js'

type TokenReply = (response: http.ServerResponse) => void

let tokenReply: TokenReply = () => {}
let base = ''
const LAST_PORT_BLOCKED_BY_FETCH = 10080

const server = http.createServer((request, response) => {
  if (request.url?.startsWith('/.well-known/openid-configuration')) {
    response.setHeader('content-type', 'application/json')
    response.end(JSON.stringify({
      issuer: base,
      authorization_endpoint: `${base}/auth`,
      token_endpoint: `${base}/token`,
      jwks_uri: `${base}/jwks`,
      response_types_supported: ['code'],
    }))
    return
  }
  if (request.url === '/token') {
    request.resume()
    request.on('end', () => tokenReply(response))
    return
  }
  response.statusCode = 404
  response.end()
})

beforeAll(async () => {
  const listen = async (): Promise<number> => {
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    const { port } = server.address() as AddressInfo
    if (port > LAST_PORT_BLOCKED_BY_FETCH) return port
    await new Promise<void>((resolve) => server.close(() => resolve()))
    return listen()
  }
  base = `http://127.0.0.1:${await listen()}`
})

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()))
})

function reply(status: number, body: string, headers: Record<string, string> = {}): TokenReply {
  return (response) => {
    response.statusCode = status
    for (const [name, value] of Object.entries(headers)) response.setHeader(name, value)
    response.end(body)
  }
}

const json = { 'content-type': 'application/json' }

async function codeFor(promise: Promise<unknown>): Promise<string> {
  try {
    await promise
  } catch (error) {
    return callbackErrorCode(error)
  }
  throw new Error('le fournisseur a accepté')
}

async function exchange(behaviour: TokenReply, auth: client.ClientAuth = client.ClientSecretBasic('secret')): Promise<string> {
  tokenReply = behaviour
  const config = await client.discovery(new URL(base), 'client-id', undefined, auth, { execute: [client.allowInsecureRequests] })
  return codeFor(client.authorizationCodeGrant(config, new URL('http://app.test/cb?code=x&state=st'), {
    pkceCodeVerifier: 'v'.repeat(43),
    expectedState: 'st',
    expectedNonce: 'n',
    idTokenExpected: true,
  }))
}

async function authorizationReturn(query: string): Promise<string> {
  const config = await client.discovery(new URL(base), 'client-id', undefined, client.None(), { execute: [client.allowInsecureRequests] })
  return codeFor(client.authorizationCodeGrant(config, new URL(`http://app.test/cb?${query}`), {
    pkceCodeVerifier: 'v'.repeat(43),
    expectedState: 'st',
  }))
}

describe('échange du code chez un fournisseur OIDC', () => {
  it('invalid_client dans un défi Bearer', async () => {
    expect(await exchange(reply(401, '{"error":"invalid_client"}', { ...json, 'www-authenticate': 'Bearer realm="Doorkeeper", error="invalid_client"' }))).toBe('oidc_client_rejected')
  })

  it('défi Basic sans error, invalid_client dans le corps', async () => {
    expect(await exchange(reply(401, '{"error":"invalid_client"}', { ...json, 'www-authenticate': 'Basic realm="oauth"' }))).toBe('oidc_client_rejected')
  })

  it('défi Basic sans error ni corps lisible', async () => {
    expect(await exchange(reply(401, 'Unauthorized', { 'content-type': 'text/plain', 'www-authenticate': 'Basic realm="oauth"' }))).toBe('oidc_client_rejected')
  })

  it('invalid_client dans le corps, sans en-tête', async () => {
    expect(await exchange(reply(401, '{"error":"invalid_client"}', json))).toBe('oidc_client_rejected')
  })

  it('unauthorized_client dans le corps', async () => {
    expect(await exchange(reply(400, '{"error":"unauthorized_client"}', json))).toBe('oidc_client_rejected')
  })

  it('502 en HTML derrière un proxy', async () => {
    expect(await exchange(reply(502, '<html>bad gateway</html>', { 'content-type': 'text/html' }))).toBe('oidc_unavailable')
  })

  it('503 temporarily_unavailable', async () => {
    expect(await exchange(reply(503, '{"error":"temporarily_unavailable"}', json))).toBe('oidc_unavailable')
  })

  it('invalid_grant reste un échec simple', async () => {
    expect(await exchange(reply(400, '{"error":"invalid_grant"}', json))).toBe('oidc_failed')
  })

  it('connexion coupée en pleine requête', async () => {
    expect(await exchange((response) => response.socket?.destroy())).toBe('oidc_unavailable')
  })
})

describe('retour de la page d’autorisation', () => {
  it.each([
    ['access_denied', 'oidc_denied'],
    ['login_required', 'oidc_denied'],
    ['consent_required', 'oidc_denied'],
    ['interaction_required', 'oidc_denied'],
    ['unauthorized_client', 'oidc_client_rejected'],
    ['invalid_client', 'oidc_client_rejected'],
    ['server_error', 'oidc_unavailable'],
    ['temporarily_unavailable', 'oidc_unavailable'],
    ['invalid_scope', 'oidc_failed'],
    ['invalid_request', 'oidc_failed'],
  ])('error=%s', async (error, expected) => {
    expect(await authorizationReturn(`error=${error}&state=st`)).toBe(expected)
  })

  it('state faux', async () => {
    expect(await authorizationReturn('code=x&state=autre')).toBe('oidc_failed')
  })
})

describe('hors réponse du fournisseur', () => {
  it('fournisseur injoignable', async () => {
    const error = new TypeError('fetch failed', { cause: Object.assign(new Error('connect'), { code: 'ECONNREFUSED' }) })
    expect(await callbackErrorCode(error)).toBe('oidc_unavailable')
  })

  it('ID token invalide', async () => {
    expect(await callbackErrorCode(new Error('unexpected ID Token "aud" (audience) claim value'))).toBe('oidc_failed')
  })
})
