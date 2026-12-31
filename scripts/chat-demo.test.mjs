import assert from 'node:assert/strict'
import test from 'node:test'
import { handleChat } from '../supabase/functions/shop-assistant/chat.mjs'

const target = 'https://cuykkaxdcwovjcrvjlna.supabase.co'
const origin = 'https://spy-fashion-demo.vercel.app'
const config = {
  SHOP_ASSISTANT_LIVE: 'true',
  SHOP_ASSISTANT_DEMO_ORIGIN: origin,
  PREFERENCES_BACKEND_ENABLED: 'false',
  SUPABASE_URL: target,
  SUPABASE_ANON_KEY: 'mock',
  GEMINI_API_KEY: 'mock',
  GEMINI_MODEL: 'gemini-3.1-flash-lite',
}

function request(body, from = origin) {
  const headers = { authorization: 'Bearer mock' }
  if (from) headers.origin = from
  return new Request(target + '/functions/v1/shop-assistant', {
    method: body ? 'POST' : 'OPTIONS', headers, body: JSON.stringify(body),
  })
}

const message = { message: 'yes', context: { greeting: 'Hi! Welcome to Spy Fashions.', history: [] } }

test('only the configured demo Preview origin passes hosted CORS', async () => {
  const response = await handleChat(request(), config, assert.fail, assert.fail)
  assert.equal(response.status, 204)
  assert.equal(response.headers.get('access-control-allow-origin'), origin)
  for (const from of ['', 'http://localhost:5173', 'https://other.vercel.app', origin + '.invalid']) {
    assert.equal((await handleChat(request(message, from), config, assert.fail, assert.fail)).status, 403)
  }
  for (const approved of [undefined, '*', 'https://example.invalid']) {
    const response = await handleChat(request(message, approved || origin),
      { ...config, SHOP_ASSISTANT_DEMO_ORIGIN: approved }, assert.fail, assert.fail)
    assert.equal(response.status, 403)
  }
})

test('misconfigured demo fails before Auth, database or Gemini calls', async () => {
  for (const override of [
    { GEMINI_API_KEY: undefined }, { GEMINI_API_KEY: ' ' }, { GEMINI_MODEL: undefined },
    { SHOP_ASSISTANT_LIVE: 'false' }, { PREFERENCES_BACKEND_ENABLED: 'true' },
    { SUPABASE_URL: 'https://alpxvlfazwnkhntmsaew.supabase.co' },
    { SUPABASE_URL: 'https://other.supabase.co' }, { SUPABASE_URL: 'http://localhost:54321' },
  ]) {
    const response = await handleChat(request(message), { ...config, ...override }, assert.fail, assert.fail)
    assert.equal(response.status, 503)
  }
})

test('verified demo customer gets mocked GenerateContent and V5 stays disabled', async () => {
  const calls = []
  const send = async url => {
    calls.push(url)
    if (url === target + '/auth/v1/user') return Response.json({ id: 'customer' })
    if (url === target + '/rest/v1/rpc/is_store_admin') return Response.json(false)
    assert.fail('Unexpected backend call')
  }
  const client = () => ({ models: { generateContent: async ({ model, contents }) => {
    assert.equal(model, config.GEMINI_MODEL)
    assert.equal(contents.at(-1).parts[0].text, 'yes')
    return { text: 'What would you like to shop for?' }
  } } })
  const response = await handleChat(request(message), { ...config, preferenceQuery: assert.fail }, client, send)
  assert.equal(response.status, 200)
  assert.equal((await response.json()).reply, 'What would you like to shop for?')
  assert.deepEqual(calls, [target + '/auth/v1/user', target + '/rest/v1/rpc/is_store_admin'])
  const disabled = await handleChat(request({ preferenceAction: { type: 'active' } }), config, assert.fail, send)
  assert.equal(disabled.status, 503)
  const failure = await handleChat(request(message), config, () => ({
    models: { generateContent: async () => { throw new Error('mock upstream failure') } },
  }), send)
  assert.equal(failure.status, 502)
  assert.equal((await failure.json()).error, 'Shopping assistant unavailable')
})

test('502 diagnostics distinguish failure stages without exposing private error data', async t => {
  const log = t.mock.method(console, 'error', () => {})
  const send = async url => url.endsWith('/user') ? Response.json({ id: 'customer' }) : Response.json(false)
  const rejected = Object.assign(new Error('{"reason":"API_KEY_INVALID","detail":"private-data"}'), { status: 400 })
  for (const [generate, stage, category, status] of [
    [() => { throw rejected }, 'gemini.generate', 'API_KEY_INVALID', 400],
    [() => ({ text: '' }), 'gemini.generate', 'empty_reply', null],
    [() => ({ functionCalls: [{ name: 'search_products', args: {} }] }), 'gemini.generate', 'missing_filters', null],
    [() => ({ functionCalls: [{ name: 'search_products', args: { keyword: 'shirt' } }] }), 'catalogue.search', 'invalid_catalogue', null],
  ]) {
    const response = await handleChat(request({ ...message, message: 'private-data' }), config,
      () => ({ models: { generateContent: generate } }), send)
    assert.equal(response.status, 502)
    assert.deepEqual(await response.json(), { error: 'Shopping assistant unavailable' })
    const [label, details] = log.mock.calls.at(-1).arguments
    assert.equal(label, 'shop-assistant 502')
    assert.deepEqual(details, { stage, category, upstreamStatus: status, elapsedMs: details.elapsedMs })
    assert.ok(Number.isFinite(details.elapsedMs))
  }
  assert.equal(log.mock.callCount(), 4)
})
