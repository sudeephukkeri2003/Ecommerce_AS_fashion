import test from 'node:test'
import assert from 'node:assert/strict'
import { handleChat } from '../supabase/functions/shop-assistant/chat.mjs'
import { preferences } from '../supabase/functions/shop-assistant/preferences.mjs'
import { choice, suggestion } from '../src/chat/preferenceChoices.js'

const url = 'http://127.0.0.1:57721'
const env = { SHOP_ASSISTANT_LIVE: 'true', SUPABASE_URL: url, GEMINI_MODEL: 'mock',
  GEMINI_API_KEY: 'mock', SUPABASE_ANON_KEY: 'mock' }
const rows = ['QA', 'QA', 'Other', 'QA'].map((brand, i) => ({
  id: i + 1, name: 'Shirt ' + (i + 1), category: i === 3 ? 'women' : 'men', brand,
  product_type: 'shirt', status: 'active', available: true, stock_quantity: 4,
  variants: [{ size: 'M', color: 'blue', price: 800, stock: 2 },
    { size: 'L', color: 'red', price: 1100, stock: 2 }],
}))

async function ask(message, conversationId = 'one', customer = 'a', settings = {}) {
  const request = new Request(url, { method: 'POST', headers: { authorization: 'Bearer mock' },
    body: JSON.stringify({ message, conversationId, context: { greeting: 'Hello', history: [] } }) })
  const client = () => ({ models: { generateContent: async () => ({
    functionCalls: [{ name: 'search_products', args: { keyword: 'shirt' } }],
  }) } })
  const response = await handleChat(request, { ...env, ...settings }, client, async target => {
    if (target.endsWith('/user')) return Response.json({ id: customer })
    if (target.endsWith('/is_store_admin')) return Response.json(false)
    return Response.json(new URL(target).searchParams.has('id') ? [] : rows)
  })
  assert.equal(response.status, 200)
  return response.json()
}

test('search and similar products remember filters and accept corrections', async () => {
  await ask('Show men’s shirts by QA in size M, blue, under ₹1,000')
  const search = await ask('Show shirts')
  assert.deepEqual(search.products.map(p => p.id), [1, 2])
  assert.equal(search.products[0].color, 'blue')
  const similar = await ask('Show similar products to Shirt 1')
  assert.deepEqual(similar.products.map(p => p.id), [2])
  assert.equal(similar.products[0].size, 'm')
  const changed = await ask('Actually size L, red instead, budget ₹1,200')
  assert.equal(changed.products[0].price, 1100)
  assert.equal(changed.products[0].color, 'red')
  const empty = await ask('Make it size XL')
  assert.deepEqual(empty.products, [])
  assert.match(empty.reply, /No matching products/)
  assert.equal((await ask('Show shirts', 'two')).products.length, 4)
  assert.equal((await ask('Show shirts', 'one', 'b')).products.length, 4)
})

test('saved filters apply on new visits and disappear after withdrawal without caching the profile', async () => {
  let profile = [{ purpose: 'brands', shopping_values: ['QA'] },
    { purpose: 'colours', shopping_values: ['blue'] }, { purpose: 'size_and_fit', size_preferences: { size: 'M' } },
    { purpose: 'budget', budget_min_inr: '750', budget_max_inr: '900' }]
  const settings = { PREFERENCES_BACKEND_ENABLED: 'true', preferenceQuery: async (sql, args) => {
    assert.match(sql, /active_preferences/)
    return args[0] === 'a' ? profile : []
  } }
  for (const visit of ['visit-1', 'visit-2']) {
    const result = await ask('Show shirts', visit, 'a', settings)
    assert.deepEqual(result.products.map(p => p.id), [1, 2, 4])
    assert.ok(result.products.every(p => p.color === 'blue' && p.size === 'm'))
    assert.deepEqual((await ask('Show similar products to Shirt 1', visit, 'a', settings)).products.map(p => p.id), [2, 4])
  }
  assert.equal((await ask('Show shirts', 'visit-1', 'b', settings)).products.length, 4)
  profile = []
  assert.equal((await ask('Show shirts', 'visit-2', 'a', settings)).products.length, 4)
})

test('conversation prompts cover eight purposes and avoid repeating a saved choice', () => {
  const examples = [
    ['Speak in Hindi', 'language'], ['I wear size M', 'size_and_fit'], ['My interests are travel', 'interests'],
    ['My category is men', 'categories'], ['My brand is QA', 'brands'], ['I like blue', 'colours'],
    ['My style is casual', 'styles'], ['My budget is ₹1,500', 'budget'],
  ]
  for (const [message, purpose] of examples) assert.equal(suggestion(message, []).purpose, purpose)
  assert.equal(suggestion('I like blue', [{ purpose: 'colours', shopping_values: ['blue'] }]), null)
  assert.deepEqual(choice('size_and_fit', 'M, relaxed fit'), { size: { size: 'M', fit: 'relaxed' } })
  assert.equal(choice('budget', '1000 – 500'), null)
  assert.equal(choice('brands', 'QA, '), null)
})

test('possessives never introduce size S or replace a customer size', () => {
  for (const category of ['men', 'women']) {
    for (const apostrophe of ["'", '’']) {
      const message = 'Show me ' + category + apostrophe + 's shirts under ₹1,000.'
      assert.deepEqual(preferences([], message), { category, maxPrice: 999.99 })
      assert.equal(preferences([], message, { size: 'xl' }).size, 'xl')
      assert.equal(preferences([], message + ' M').size, 'm')
      assert.equal(preferences([], message + ' size S').size, 's')
    }
  }
  for (const size of ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL']) {
    assert.equal(preferences([], 'I wear ' + size).size, size.toLowerCase())
  }
})

test('quoted and conversational sizes override saved sizes without treating possessives as sizes', () => {
  const saved = { size: 'l' }
  for (const [message, size] of [
    ["I wear 'M'", 'm'], ["size 'S'", 's'], ['size is XL', 'xl'], ['size is “XS”', 'xs'],
    ["men's shirts", 'l'], ["women's shirts M", 'm'], ['women’s shirts', 'l'],
    ['I’m looking for men’s shirts', 'l'], ["men's shirts size 'M'", 'm'],
    ['what size is available?', 'l'], ['show the size chart', 'l'], ['size 4-5Y', '4-5y'],
    ['my size is unchanged', 'l'], ['size 2XL', '2xl'],
  ]) {
    assert.equal(preferences([], message, saved).size, size, message)
  }
})

test('only customer turns set preferences and clearing removes them', () => {
  const history = [{ role: 'model', parts: [{ text: 'Try red in size L' }] }]
  assert.deepEqual(preferences(history, 'Show shirts'), {})
  assert.deepEqual(preferences([], 'Any brand, any colour', { brand: 'qa', color: 'red', size: 'm' }), { size: 'm' })
  assert.deepEqual(preferences([], 'Clear my preferences', { size: 'm' }), {})
})

test('alternatives label the relaxed colour and retain size, budget and brand', async () => {
  const result = await ask('Show men’s shirts by QA in size M, green, under ₹900', 'alternatives')
  assert.match(result.reply, /No exact matches.*different colour/)
  assert.deepEqual(result.products.map(p => p.id), [1, 2])
  assert.ok(result.products.every(p => p.color === 'blue' && p.size === 'm' && p.price === 800))
})
