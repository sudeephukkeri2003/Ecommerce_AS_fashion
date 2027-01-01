import test from 'node:test'
import assert from 'node:assert/strict'
import { stockOffer, stockAction } from '../supabase/functions/shop-assistant/stock.mjs'

const url = 'http://127.0.0.1:57721'
const row = { id: 1, name: 'Oxford', stock_quantity: 4, variants: [
  { size: 'M', color: 'Blue', stock: 4 }, { size: 'L', color: 'Black', stock: 0 },
] }
const offer = message => stockOffer(message, [], url, {}, async () => Response.json([row]))
test('only unavailable variants are offered and unrelated searches pass through', async () => {
  const result = await offer('Is Oxford available in size L black?')
  assert.deepEqual(result.stock.choices, [{ productId: 1, name: 'Oxford', variant: { size: 'L', color: 'Black' } }])
  assert.equal(await offer('Show Oxford in size M'), undefined)
  assert.equal(await offer('Is Oxford available in size M?'), undefined)
  assert.equal((await offer('Notify me about an unknown coat')).stock, undefined)
})
test('explicit consent and allowlisted channel required, no delivery claims', async () => {
  const action = { productId: 1, variant: { size: 'L', color: 'Black' }, type: 'subscribe', channel: 'email' }
  assert.equal(await stockAction(action, url, {}, assert.fail), null)
  assert.equal(await stockAction({ ...action, consent: true, channel: 'other' }, url, {}, assert.fail), null)
  for (const status of ['saved', 'pending_contact', 'already_active']) {
    const result = await stockAction({ ...action, consent: true }, url, {}, async () => Response.json(status))
    assert.match(result.reply, /not enabled/)
  }
})
