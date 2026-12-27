import test from 'node:test'
import assert from 'node:assert/strict'
import { recommend } from '../supabase/functions/shop-assistant/recommend.mjs'

const url = 'http://127.0.0.1:57721'
const rows = Array.from({ length: 8 }, (_, i) => ({
  id: i + 1, name: 'Shirt ' + (i + 1), category: 'men', product_type: 'shirt', brand: 'QA',
  attributes: { fit: 'regular', cost_price: 42 }, price: 800 + i * 100, stock_quantity: 5,
  status: i === 6 ? 'draft' : 'active', available: i !== 7,
  variants: [{ size: 'M', color: 'Blue', price: 800 + i * 100, stock: 3, sku: 'private' },
    { size: 'L', color: 'Black', price: 900 + i * 100, stock: i ? 2 : 0 }],
}))
const run = (message, history = []) => recommend(message, history, url, {}, async target =>
  Response.json(new URL(target).searchParams.has('id') ? [] : [rows[0], ...rows]))

test('ranked recommendations exclude the source, duplicates and hidden listings', async () => {
  const result = await run('Show similar products to Shirt 1')
  assert.equal(result.products.length, 4)
  assert.equal(new Set(result.products.map(p => p.id)).size, 4)
  assert(result.products.every(p => p.id > 1 && p.id < 7))
  assert.doesNotMatch(JSON.stringify(result), /private|cost_price/)
  assert.match(result.reply, /Exact match/)
  const history = [{ parts: [{ text: result.reply }] }]
  const next = await run('What sizes are available for the second one?', history)
  assert.equal(next.products[0].id, result.products[1].id)
  assert.equal((await run('What else do you recommend?', history)).products.some(p => p.id === 1), false)
})

test('variant constraints and budget apply to every displayed option', async () => {
  const result = await run('Show cheaper alternatives to Shirt 4')
  assert(result.products.length)
  assert(result.products.every(p => p.variants.every(v => v.price < 1100)))
  const fit = await run('Suggest similar shirts size L under ₹1,100')
  assert.deepEqual(fit.products.map(p => p.price), [1000])
  const other = await run('Something similar in another colour to Shirt 1')
  assert(other.products.every(p => p.color === 'black' && p.quantity > 0))
  assert.match((await run('Similar shirts size XL')).reply, /No suitable/)
  assert.match((await run('Cheaper alternatives to Shirt 1')).reply, /No suitable/)
})

test('ordinary search and non-local requests stay outside recommendations', async () => {
  assert.equal(await run('Show me shirts'), undefined)
  assert.equal(await recommend('Show similar shirts', [], 'https://example.invalid', {}, assert.fail), undefined)
})
