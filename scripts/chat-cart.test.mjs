import test from 'node:test'
import assert from 'node:assert/strict'
import { cartIntent, prepareAddition } from '../src/chat/cartAssist.js'

const row = { id: 1, name: 'Oxford', status: 'active', available: true, price: 800, stock_quantity: 4,
  variants: [{ size: 'M', color: 'Blue', price: 900, stock: 4, sku: 'M-B' },
    { size: 'L', color: 'Black', stock: 0 }] }
const option = { size: 'm', color: 'blue' }
test('checkout guidance is read-only and leaves other shopping intents alone', () => {
  for (const text of ['How do I checkout?', 'How to check out?', 'How can I place an order?',
    'Can I pay by card?', 'What happens if payment fails?', 'Simulate Success']) {
    const result = cartIntent(text, [row])
    assert.equal(result.checkout, true)
    assert.equal(result.cart, true)
    assert.equal(result.cartChoices, undefined)
  }
  for (const text of ['Track my order', 'What is my payment status?', 'Compare two shirts',
    'Show similar products', 'Notify me when back in stock', 'Enquire about bulk orders',
    'What is your payment refund policy?']) {
    assert.equal(cartIntent(text, [row]), null)
  }
})
test('cart requests use local state and preserve ordinary shopping intents', () => {
  assert.equal(cartIntent('Show my cart', []).cart, true)
  assert.equal(cartIntent('Add 2 Oxford to my cart', [row]).quantity, '2')
  assert.deepEqual(cartIntent('Add this to my bag', [], [row]).cartChoices, [row])
  assert.equal(cartIntent('Show similar shirts', []), null)
})
test('fresh variant price, stock and exact storefront selection', () => {
  const { product } = prepareAddition(row, option, 2, [])
  assert.equal(product.price, 900)
  assert.equal(product.selectedSize, 'M')
  assert.equal(product.selectedColor, 'Blue')
  assert.equal(product.selectedVariantId, 'M-B')
  assert.equal(product.selectedVariantStock, 4)
  const items = [{ ...product, quantity: 2 }]
  assert.equal(prepareAddition(row, option, 2, items).already, 2)
  assert.throws(() => prepareAddition(row, option, 3, items), /Only 4/)
  assert.throws(() => prepareAddition(row, option, 1, [{ ...items[0], price: 750 }]), /existing cart/)
  assert.equal(items[0].quantity, 2)
})
test('unavailable products and invalid quantities or variants fail closed', () => {
  for (const quantity of [0, -1, 1.5, NaN]) assert.throws(() => prepareAddition(row, option, quantity, []))
  for (const product of [null, { ...row, available: false }, { ...row, status: 'draft' }]) {
    assert.throws(() => prepareAddition(product, option, 1, []), /unavailable/)
  }
  assert.throws(() => prepareAddition(row, { size: 'M', color: 'Black' }, 1, []), /unavailable/)
  assert.throws(() => prepareAddition(row, row.variants[1], 1, []), /out of stock/)
  assert.throws(() => prepareAddition(row, option, 5, []), /Only 4/)
})
