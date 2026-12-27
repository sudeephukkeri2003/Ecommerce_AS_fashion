import test from 'node:test'
import assert from 'node:assert/strict'
import { supportGuide } from '../src/chat/supportGuide.js'
import { trackOrders } from '../supabase/functions/shop-assistant/orders.mjs'
import { enquiryOffer } from '../supabase/functions/shop-assistant/enquiry.mjs'

test('returns and refunds take priority over tracking without promising outcomes', async () => {
  for (const message of ['I want to return my order', 'Where is my refund?', 'Refund my order']) {
    const result = supportGuide(message, true)
    assert.equal(result.link, '/contact')
    assert.match(result.text, /contact the store directly/i)
    assert.doesNotMatch(result.text, /approved|completed|guaranteed/i)
    assert.equal(await trackOrders(message, [], 'customer', 'http://127.0.0.1:57721', {}, assert.fail), undefined)
  }
})

test('cancellation explains the conditions and separates refunds', () => {
  const result = supportGuide('Can I cancel my order?', true)
  assert.equal(result.cancellation, true)
  assert.match(result.text, /pending or processing/)
  assert.match(result.text, /does not automatically start a refund/)
  assert.equal(supportGuide('Cancel my order', false).cancellation, false)
})

test('contact, delivery and order problems use verified guidance', () => {
  assert.equal(supportGuide('Contact support', true).link, '/contact')
  assert.match(supportGuide('How much is shipping?', true).text, /above ₹999/)
  assert.equal(supportGuide('My order arrived damaged', true).link, '/contact')
  for (const message of ['Where is my order?', 'Track my delivery', 'Show my recent orders',
    'Show similar shirts', 'Compare shirts', 'Notify me when back in stock', 'How do I checkout?',
    'Notify me on WhatsApp when back in stock', 'Show my cart', 'My enquiries', 'What is my order status?']) {
    assert.equal(supportGuide(message, true), null)
  }
})

test('product questions use the existing enquiry offer', async () => {
  const message = 'I have a product question'
  assert.equal(supportGuide(message, true).productHelp, true)
  const result = await enquiryOffer(message, [], { email: 'qa@example.com', email_confirmed_at: 'yes' },
    'http://127.0.0.1:57721', {}, async () => Response.json([{ id: 1, name: 'Shirt', variants: [] }]))
  assert.equal(result.enquiry.products[0].name, 'Shirt')
})
