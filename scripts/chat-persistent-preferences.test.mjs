import test from 'node:test'
import assert from 'node:assert/strict'
import { handleChat } from '../supabase/functions/shop-assistant/chat.mjs'

const url = 'http://127.0.0.1:57721'
const customer = '10000000-0000-4000-8000-000000000001'
const other = '10000000-0000-4000-8000-000000000002'
const token = '20000000-0000-4000-8000-000000000001'
const prepare = { type: 'prepare', purpose: 'brands', version: 'v1', values: ['QA'] }
const confirm = { type: 'confirm', purpose: 'brands', version: 'v1', consent: true, confirmation: token }

async function call(action, query, session = 'a', overrides = {}) {
  const request = new Request(url, { method: 'POST',
    headers: session ? { authorization: 'Bearer ' + session } : {},
    body: typeof action === 'string' ? action : JSON.stringify({ preferenceAction: action }) })
  const env = { SUPABASE_URL: url, SUPABASE_ANON_KEY: 'mock', GEMINI_API_KEY: 'mock', GEMINI_MODEL: 'mock',
    SHOP_ASSISTANT_LIVE: 'true', PREFERENCES_BACKEND_ENABLED: 'true', preferenceQuery: query, ...overrides }
  const response = await handleChat(request, env, assert.fail, async (target, options) => {
    assert.equal(options.headers.authorization, 'Bearer ' + session)
    if (target === url + '/auth/v1/user') {
      if (session === 'expired') return new Response(null, { status: 401 })
      return Response.json({ id: session === 'b' ? other : customer, is_anonymous: session === 'guest' })
    }
    assert.equal(target, url + '/rest/v1/rpc/is_store_admin')
    return Response.json(session === 'admin')
  })
  const body = await response.json()
  assert.doesNotMatch(JSON.stringify(body), new RegExp(customer + '|' + other + '|private-secret'))
  return [response.status, body]
}

test('disabled flags, invalid sessions and admin checks block all preference operations', async () => {
  let calls = 0
  const query = () => { calls++ }
  for (const action of [prepare, confirm, { type: 'active' }, { type: 'withdraw', purpose: 'brands' }]) {
    for (const session of ['', 'expired', 'guest', 'admin']) {
      assert.equal((await call(action, query, session))[0], session === 'admin' ? 403 : 401)
    }
    for (const settings of [{ SHOP_ASSISTANT_LIVE: 'false' }, { PREFERENCES_BACKEND_ENABLED: 'false' },
      { SUPABASE_URL: 'https://example.invalid' }]) {
      assert.equal((await call(action, query, 'a', settings))[0], 503)
    }
  }
  assert.equal(calls, 0)
})

test('verified IDs bind parameterised calls, confirmation, replay and withdrawal', async () => {
  let pending
  const saved = new Map()
  const query = async (sql, params) => {
    const [id] = params
    assert.ok([customer, other].includes(id))
    assert.doesNotMatch(sql, /QA|10000000|20000000/)
    if (sql.includes('prepare_preference')) {
      assert.deepEqual(params.slice(1, 6), ['brands', 'v1', undefined, undefined, ['QA']])
      pending = id
      return [{ confirmation: token }]
    }
    if (sql.includes('confirm_preference')) {
      assert.deepEqual(params.slice(1), [token, 'brands', 'v1', true])
      if (pending !== id) throw { code: '22023' }
      pending = null
      saved.set(id, [{ purpose: 'brands', shopping_values: ['QA'] }])
    } else if (sql.includes('withdraw_preference')) {
      saved.delete(id)
      if (pending === id) pending = null
    } else {
      assert.match(sql, /active_preferences\(\$1\)/)
      return saved.get(id) ?? []
    }
    return []
  }
  assert.deepEqual(await call(prepare, query), [200, { confirmation: token }])
  assert.equal((await call(confirm, query, 'b'))[0], 400)
  assert.equal((await call(confirm, query))[0], 200)
  assert.equal((await call(confirm, query))[0], 400)
  assert.deepEqual(await call({ type: 'active' }, query, 'b'), [200, { preferences: [] }])
  assert.equal((await call({ type: 'active' }, query))[1].preferences.length, 1)
  await call(prepare, query)
  assert.equal((await call({ type: 'withdraw', purpose: 'brands' }, query))[0], 200)
  assert.equal((await call(confirm, query))[0], 400)
  assert.deepEqual(await call({ type: 'active' }, query), [200, { preferences: [] }])
})

test('reject forged IDs, duplicate decoded keys and missing consent before SQL', async () => {
  for (const action of [{ ...prepare, customerId: other }, { ...confirm, consent: false },
    '{"preferenceAction":{"type":"prepare","size":{"size":"M","\\u0073ize":"L"}}}']) {
    assert.equal((await call(action, assert.fail))[0], 400)
  }
})

test('permission and connection failures return safe errors', async () => {
  for (const [code, status] of [['42501', 403], ['ECONNREFUSED', 503]]) {
    const result = await call(prepare, () => { throw { code, message: 'private-secret' } })
    assert.equal(result[0], status)
  }
})
