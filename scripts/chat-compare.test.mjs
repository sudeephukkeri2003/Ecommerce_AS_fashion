import test from 'node:test'
import assert from 'node:assert/strict'
import { compare } from '../supabase/functions/shop-assistant/compare.mjs'

const url = 'http://127.0.0.1:57721'
const rows = ['Oxford', 'Polo', 'Blazer'].map((name, i) => ({
  name, id: i + 1, price: 900 + i * 100, regular_price: 1200, stock_quantity: 3,
  available: true, status: 'active', cost_price: 50, attributes: { cost_price: 50 },
  variants: [{ size: 'M', color: 'Blue', stock: 3, price: 950, sku: 'private' }],
}))
const send = async target => Response.json(new URL(target).searchParams.has('id') ? [] : rows)
test('comparison and follow-up use current public fields', async () => {
  const result = await compare('Compare Oxford and Polo', [], url, {}, send)
  assert.equal(result.comparison.length, 2)
  assert.equal(result.comparison[0].attributes.fabric, null)
  assert.equal(result.comparison[0].variants[0].price, 950)
  assert.doesNotMatch(JSON.stringify(result), /private|cost_price/)
  const history = [{ parts: [{ text: result.reply }] }]
  const next = await compare('Which is cheaper?', history, url, {}, send)
  assert.match(next.reply, /Oxford at ₹900/)
  assert.equal(await compare('Hello', history, url, {}, send), undefined)
  assert.equal(await compare('Show shirts in stock', history, url, {}, send), undefined)
})
test('three names, ambiguous names and non-local targets', async () => {
  assert.equal((await compare('Oxford vs Polo vs Blazer', [], url, {}, send)).comparison.length, 3)
  assert.equal((await compare('Compare Oxford and missing', [], url, {}, send)).comparison, undefined)
  assert.equal((await compare('Compare Oxford and Polo', [], 'https://example.invalid', {}, assert.fail)).comparison, undefined)
})
