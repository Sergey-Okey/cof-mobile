import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'
import ts from 'typescript'

// Execute the native helpers against a local API stub. No auth session,
// provider login, legal consent or network request is performed by these tests.
function loadHelper(path, imports) {
  const source = readFileSync(new URL(path, import.meta.url), 'utf8')
  const transpiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText
  const exports = {}
  vm.runInNewContext(transpiled, {
    exports,
    require: (name) => {
      assert.ok(Object.hasOwn(imports, name), 'Unexpected import: ' + name)
      return imports[name]
    },
    encodeURIComponent,
  })
  return exports
}

function setup() {
  const requests = []
  const api = {
    API_URL: 'https://cof-board.invalid',
    ApiError: class extends Error {},
    apiRequest: async (route, options) => {
      requests.push({ route, method: options?.method, body: JSON.parse(options?.body || '{}') })
      return { requiresVerification: true }
    },
  }
  const auth = loadHelper('../lib/auth.ts', { './api': api })
  const oauth = loadHelper('../lib/oauth.ts', { './api': api, './auth': auth })
  return { auth, oauth, requests }
}

test('existing-account OAuth login never asserts acceptance of legal documents', () => {
  const { oauth } = setup()
  for (const provider of ['google', 'yandex']) {
    const url = new URL(oauth.authorizationUrl(provider, false, false))
    assert.equal(url.pathname, '/api/auth/' + provider)
    assert.equal(url.searchParams.get('client'), 'mobile')
    assert.equal(url.searchParams.has('acceptedTerms'), false)
    assert.equal(url.searchParams.has('termsVersion'), false)
  }
})

test('OAuth registration carries the current legal version only after explicit consent', () => {
  const { oauth, auth } = setup()
  const accepted = new URL(oauth.authorizationUrl('google', true, true))
  const notAccepted = new URL(oauth.authorizationUrl('google', true, false))
  assert.equal(accepted.searchParams.get('acceptedTerms'), 'true')
  assert.equal(accepted.searchParams.get('termsVersion'), auth.TERMS_VERSION)
  assert.equal(auth.TERMS_VERSION, '2026-12-20')
  assert.equal(notAccepted.searchParams.has('acceptedTerms'), false)
  assert.equal(notAccepted.searchParams.has('termsVersion'), false)
})

test('email registration forwards the exact latest legal version to the existing endpoint', async () => {
  const { auth, requests } = setup()
  await auth.register('Test@Example.invalid', 'testPassword!1', 'Test', true, 'mock-token')
  assert.equal(requests.length, 1)
  assert.deepEqual(requests[0], {
    route: '/api/auth/register',
    method: 'POST',
    body: {
      email: 'test@example.invalid',
      password: 'testPassword!1',
      name: 'Test',
      acceptedTerms: true,
      termsVersion: '2026-12-20',
      turnstileToken: 'mock-token',
    },
  })
})
