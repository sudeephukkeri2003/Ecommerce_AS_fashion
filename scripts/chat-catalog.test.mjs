import test from 'node:test'
import assert from 'node:assert/strict'
import { search } from '../supabase/functions/shop-assistant/catalog.mjs'
import { handleChat } from '../supabase/functions/shop-assistant/chat.mjs'

const url = 'http://127.0.0.1:57721'
const row = {
  id: 1, name: 'Oxford shirt', description: 'Cotton', category: 'men', subcategory: 'formal',
  product_type: 'shirt', brand: 'QA', status: 'active', available: true,
  price: 900, sale_price: 800, regular_price: 1000, stock_quantity: 4, variants: [], cost_price: 1,
}
const run = (filters, rows = [row]) => search(url, {}, filters, async request =>
  Response.json(rows.filter(item => item.id > Number(new URL(request).searchParams.get('id')?.slice(3) ?? -1))))

test('combined filters and sale price', async () => {
  const filters = { name: 'OXFORD', keyword: 'cotton', category: 'men', subcategory: 'formal',
    productType: 'shirt', brand: 'qa', minPrice: 800, maxPrice: 800 }
  assert.equal((await run(filters))[0].price, 800)
  for (const key of Object.keys(filters)) {
    assert.deepEqual(await run({ ...filters, minPrice: 0, maxPrice: 1000, [key]: key === 'minPrice' ? 801 : key === 'maxPrice' ? 799 : 'wrong' })
      , [])
  }
  assert.equal((await run({}, [{ ...row, sale_price: null }]))[0].price, 900)
})

test('same variant, price override, stock and private data', async () => {
  const rows = [{ ...row, variants: [
    { size: 'M', color: 'Blue', price: 1200, stock: 4, sku: 'private', cost_price: 1 },
    { size: 'L', color: 'Red', stock: 0 },
  ] }]
  const result = await run({ size: 'm', color: 'blue', minPrice: 1200 }, rows)
  assert.equal(result[0].quantity, 4)
  assert.equal(result[0].price, 1200)
  assert.doesNotMatch(JSON.stringify(result), /cost_price|private/)
  assert.deepEqual(await run({ size: 'M', color: 'Red' }, rows), [])
  assert.deepEqual(await run({ size: 'L' }, rows), [])
  assert.equal((await run({ size: 'L', inStockOnly: false }, rows))[0].price, 800)
})

test('visibility, empty results, duplicates and limit', async () => {
  for (const field of [{ status: 'draft' }, { available: false }, { stock_quantity: 0 },
    { price: null, sale_price: null, regular_price: null }]) {
    assert.deepEqual(await run({}, [{ ...row, ...field }]), [])
  }
  assert.deepEqual(await run({}, []), [])
  assert.deepEqual((await run({}, [row, row, ...[2, 3, 4, 5].map(id => ({ ...row, id }))])).map(p => p.id), [1, 2, 3, 4])
})

test('card fields use public image URLs and a valid higher reference price', async () => {
  const [card] = await run({}, [{ ...row, images: [{ url: '/photo.png', path: 'private' }] }])
  assert.equal(card.image, '/photo.png')
  assert.equal(card.brand, row.brand)
  assert.equal(card.originalPrice, 1000)
  assert.doesNotMatch(JSON.stringify(card), /private|cost_price/)
  const [plain] = await run({}, [{ ...row, brand: null, regular_price: 800, original_price: -1 }])
  assert.equal(plain.image, null)
  assert.equal(plain.originalPrice, null)
  assert.equal(plain.brand, null)
})

test('invalid filters and database failure', async () => {
  for (const filters of [{ cost_price: 1 }, { minPrice: 10, maxPrice: 5 }, { inStockOnly: 'false' }]) {
    await assert.rejects(run(filters), /Invalid search/)
  }
  await assert.rejects(search(url, {}, {}, async () => new Response(null, { status: 500 })), /unavailable/)
})

const env = { SHOP_ASSISTANT_LIVE: 'true', SUPABASE_URL: url, GEMINI_MODEL: 'mock',
  GEMINI_API_KEY: 'mock', SUPABASE_ANON_KEY: 'mock' }
const request = () => new Request(url, { method: 'POST', headers: { authorization: 'Bearer customer',
  origin: 'http://localhost:5174' }, body: JSON.stringify({ message: 'shirts', conversationId: 'test',
  context: { greeting: 'Hello', history: ['blue', 'OK'] } }) })

test('customer tool call preserves context and returns UI text and structured results', async () => {
  let payload
  const client = () => ({ models: { generateContent: async args => {
    payload = args
    return { functionCalls: [{ name: 'search_products', args: { keyword: 'shirt' } }] }
  } } })
  const response = await handleChat(request(), env, client, async (target, { headers }) => {
    assert.equal(headers.authorization, 'Bearer customer')
    if (target.endsWith('/user')) return Response.json({ id: 'customer' })
    if (target.endsWith('/is_store_admin')) return Response.json(false)
    assert.doesNotMatch(target, /cost_price|admin_details/)
    return Response.json(new URL(target).searchParams.has("id") ? [] : [
      { ...row, variants: [{ color: 'blue', stock: 4 }] },
    ])
  })
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('access-control-allow-origin'), 'http://localhost:5174')
  assert.deepEqual(payload.contents.map(c => c.parts[0].text), ['Hello', 'blue', 'OK', 'shirts'])
  assert.equal(payload.config.tools[0].functionDeclarations[0].name, 'search_products')
  const body = await response.json()
  assert.equal(body.conversationId, 'test')
  assert.match(body.reply, /Oxford shirt/)
  assert.equal(body.products.length, 1)
  assert.equal(body.products[0].color, 'blue')
  assert.doesNotMatch(JSON.stringify(body), /cost_price/)
})

test('disabled, anonymous and admin sessions fail closed', async () => {
  const blocked = () => { throw new Error('Unexpected call') }
  assert.equal((await handleChat(request(), { ...env, SHOP_ASSISTANT_LIVE: 'false' }, blocked, blocked)).status, 503)
  for (const anonymous of [true, false]) {
    const result = await handleChat(request(), env, blocked, async target =>
      Response.json(target.endsWith('/user') ? { id: 'test', is_anonymous: anonymous } : true))
    assert.equal(result.status, anonymous ? 401 : 403)
  }
})
