import test from 'node:test'
import assert from 'node:assert/strict'
import { handleChat } from '../supabase/functions/shop-assistant/chat.mjs'

const url = 'http://127.0.0.1:57721'
const env = { SUPABASE_URL: url, SHOP_ASSISTANT_LIVE: 'true', SUPABASE_ANON_KEY: 'mock',
  GEMINI_API_KEY: 'mock', GEMINI_MODEL: 'mock' }
const row = { order_id: 'ASF-123456', created_at: '2026-01-01', total: 800, status: 'processing',
  payment_status: 'demo_paid', customer_phone: 'private', customer_address: 'private',
  items: [{ name: 'Shirt', quantity: 2, cost_price: 1, sku: 'private' }] }

function request(message, history = [], token = 'customer') {
  return new Request(url, { method: 'POST', headers: token ? { authorization: 'Bearer ' + token } : {},
    body: JSON.stringify({ message, context: { greeting: 'Hi', history } }) })
}

const mock = (rows, user = { id: 'owner' }, admin = false) => async (target, { headers }) => {
  if (target.endsWith('/user')) return Response.json(user)
  if (target.endsWith('/is_store_admin')) return Response.json(admin)
  const query = new URL(target).searchParams
  assert.equal(headers.authorization, 'Bearer customer')
  assert.equal(query.get('customer_id'), 'eq.owner')
  assert.equal(query.get('select'), 'order_id,created_at,items,total,status,payment_status')
  assert.equal(query.get('order'), 'created_at.desc,id.desc')
  assert.equal(query.get('limit'), query.has('order_id') ? '1' : '5')
  return Response.json(rows.filter(r => !query.has('order_id') || query.get('order_id') === 'eq.' + r.order_id))
}

test('tracking phrases, bounded results and safe fields', async () => {
  for (const message of ['Where is my order?', 'Track my order', 'What is my order status?',
    'Has my order been dispatched?', 'Show my recent orders']) {
    const rows = Array.from({ length: 6 }, (_, i) => ({ ...row, order_id: 'ASF-' + i }))
    const response = await handleChat(request(message), env, assert.fail, mock(rows))
    const data = await response.json()
    assert.equal(data.orders.length, 5)
    assert.deepEqual(data.orders[0].items, [{ name: 'Shirt', quantity: 2 }])
    assert.doesNotMatch(JSON.stringify(data), /private|cost_price|customer_/)
  }
})

test('selection, refreshed status and private history redaction', async () => {
  const message = 'Track order #ASF-123456'
  const first = await (await handleChat(request(message), env, assert.fail, mock([row]))).json()
  const history = [message, first.reply]
  const next = await (await handleChat(request('Has it shipped?', history), env, assert.fail,
    mock([{ ...row, status: 'dispatched' }]))).json()
  assert.match(next.reply, /dispatched/)
  const client = () => ({ models: { generateContent: async args => {
    assert.doesNotMatch(JSON.stringify(args), /ASF-123456|private/)
    return { text: 'Hello' }
  } } })
  const ordinary = await handleChat(request('Hello', history), env, client, mock([]))
  assert.equal((await ordinary.json()).reply, 'Hello')
})

test('empty, invalid and inaccessible references', async () => {
  const empty = await handleChat(request('Track my order'), env, assert.fail, mock([]))
  assert.match((await empty.json()).reply, /no orders/)
  for (const input of ['Track order #ASF-999999', 'Track order #bad!ref', 'Track order invalid', 'Track order #9876543210']) {
    const response = await handleChat(request(input), env, assert.fail, mock([row]))
    assert.match((await response.json()).reply, /couldn’t find/)
  }
})

test('anonymous and admin rejection, disabled mode and sanitized errors', async () => {
  const req = () => request('Track my order')
  assert.equal((await handleChat(request('Track my order', [], ''), env, assert.fail, assert.fail)).status, 401)
  assert.equal((await handleChat(req(), env, assert.fail, mock([], { id: 'owner', is_anonymous: true }))).status, 401)
  assert.equal((await handleChat(req(), env, assert.fail, mock([], { id: 'owner' }, true))).status, 403)
  assert.equal((await handleChat(req(), { ...env, SHOP_ASSISTANT_LIVE: 'false' }, assert.fail)).status, 503)
  const error = await handleChat(req(), env, assert.fail, async target => {
    if (target.endsWith('/user')) return Response.json({ id: 'owner' })
    if (target.endsWith('/is_store_admin')) return Response.json(false)
    return new Response('private', { status: 500 })
  })
  assert.equal(error.status, 502)
  assert.doesNotMatch(await error.text(), /private/)
})
