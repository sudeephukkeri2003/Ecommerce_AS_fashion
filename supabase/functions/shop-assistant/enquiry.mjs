const targets = new Set(['http://127.0.0.1:57721', 'http://supabase_kong_spy-chatbot-catalogue-disposable:8000'])
const clean = value => typeof value === 'string' ? value.trim() : ''

async function read(url, headers, send) {
  const response = await send(url, { headers })
  if (!response.ok) throw new Error('Enquiry unavailable')
  return response.json()
}

export async function enquiryOffer(message, history, user, url, headers, send) {
  if (!targets.has(url)) return
  const list = /\b(my|list|view|track|check)\s+(?:my\s+)?(?:enquir(?:y|ies)|inquir(?:y|ies))\b/i.test(message)
  const intent = /\b(enquire|inquire|enquiry|inquiry|bulk|wholesale|more (?:info|information|details)|ask about|questions? about|product questions?|product details|product information)\b/i.test(message)
  if (!list && (!intent || /\b(compare|similar|alternatives?|back in stock|notify|restock|alerts?)\b/i.test(message))) return
  const root = url + '/rest/v1/'
  if (list) {
    const enquiries = await read(root + 'chatbot_enquiries?select=reference,product_id,quantity,variant,enquiry_type,status,created_at,products(name)&order=created_at.desc', headers, send)
    return { reply: enquiries.length ? 'Your enquiries' : 'You have no saved enquiries.', enquiries }
  }
  const rows = await read(root + 'products?select=id,name,variants&status=eq.active&available=eq.true&order=id.asc', headers, send)
  const prior = history.at(-1)?.parts[0].text ?? ''
  const named = rows.filter(row => clean(row.name) && message.toLowerCase().includes(row.name.toLowerCase()))
  const matches = named.length ? named : rows.filter(row => prior.includes(row.name))
  const products = (matches.length ? matches : rows).map(row => ({
    id: row.id, name: row.name,
    variants: row.variants.map(v => ({ size: clean(v.size), color: clean(v.color) })),
  }))
  if (!products.length) return { reply: 'I couldn’t find a product to enquire about.' }
  const channels = []
  if (user.email_confirmed_at && user.email) channels.push('email')
  if (user.phone_confirmed_at && user.phone) channels.push('phone')
  const quantity = message.match(/\b([0-9]+)\s*(?:units?|pieces?|pcs)\b/i)?.[1] ?? ''
  return {
    reply: channels.length ? 'I can help you create an enquiry. Review the details before confirming.'
      : 'Please verify an email address or phone number on your account before submitting an enquiry.',
    enquiry: { products, channels, name: clean(user.user_metadata?.first_name), quantity },
  }
}

export async function submitEnquiry(input, url, headers, send) {
  if (!targets.has(url) || input?.confirmed !== true || !Number.isInteger(input.quantity) ||
      input.quantity < 1 || input.quantity > 10000000 || !Number.isSafeInteger(input.productId) ||
      !['email', 'phone'].includes(input.channel) || typeof input.name !== 'string' ||
      typeof input.message !== 'string' || input.message.length > 1000 ||
      !input.variant || typeof input.variant !== 'object' || Array.isArray(input.variant) ||
      Object.keys(input.variant).some(k => !['size', 'color'].includes(k) || typeof input.variant[k] !== 'string') ||
      !/^[0-9a-f-]{36}$/i.test(input.submissionId)) return null
  const response = await send(url + '/rest/v1/rpc/chatbot_submit_enquiry', {
    method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_submission: input.submissionId, p_product: input.productId,
      p_variant: input.variant, p_quantity: input.quantity, p_channel: input.channel,
      p_name: input.name, p_message: input.message, p_confirmed: true }),
  })
  if (!response.ok) return null
  const reference = await response.json()
  if (!/^[0-9a-f-]{36}$/i.test(reference)) return null
  return { reference, reply: 'Enquiry submitted. Reference: ' + reference }
}
