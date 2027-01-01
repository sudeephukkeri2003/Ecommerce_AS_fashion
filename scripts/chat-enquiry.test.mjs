import test from 'node:test'
import assert from 'node:assert/strict'
import { enquiryOffer, submitEnquiry } from '../supabase/functions/shop-assistant/enquiry.mjs'

const url = 'http://127.0.0.1:57721'
const user = { email: 'test@example.com', email_confirmed_at: 'confirmed', user_metadata: { first_name: 'QA' } }
const send = async () => Response.json([{ id: 1, name: 'Oxford', variants: [{ size: 'M', color: 'Blue', sku: 'private' }] }])
test('reuse context and confirmed account channels without returning destinations', async () => {
  const history = [{ parts: [{ text: 'Oxford · m · blue · ₹800' }] }]
  const result = await enquiryOffer('Enquire for 10 units', history, user, url, {}, send)
  assert.equal(result.enquiry.quantity, '10')
  assert.deepEqual(result.enquiry.channels, ['email'])
  assert.doesNotMatch(JSON.stringify(result), /example.com|private/)
  assert.deepEqual((await enquiryOffer('Enquire', [], {}, url, {}, send)).enquiry.channels, [])
  for (const message of ['Show shirts', 'Compare Oxford and Polo', 'Notify me when back in stock', 'Show similar products']) {
    assert.equal(await enquiryOffer(message, [], user, url, {}, assert.fail), undefined)
  }
})
test('confirmation and quantity are validated before RPC', async () => {
  const input = { confirmed: true, productId: 1, quantity: 10, channel: 'email', name: 'QA',
    message: '', variant: {}, submissionId: crypto.randomUUID() }
  for (const patch of [{ confirmed: false }, { quantity: 0 }, { quantity: 10000001 }, { quantity: 1.5 }]) {
    assert.equal(await submitEnquiry({ ...input, ...patch }, url, {}, assert.fail), null)
  }
  const reference = crypto.randomUUID()
  const result = await submitEnquiry(input, url, {}, async (target, options) => {
    assert.equal(target, url + '/rest/v1/rpc/chatbot_submit_enquiry')
    assert.equal(JSON.parse(options.body).p_confirmed, true)
    return Response.json(reference)
  })
  assert.equal(result.reference, reference)
})
