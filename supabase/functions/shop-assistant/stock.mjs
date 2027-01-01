const local = new Set(['http://127.0.0.1:57721', 'http://supabase_kong_spy-chatbot-catalogue-disposable:8000'])
const channels = ['email', 'sms', 'whatsapp']
const text = value => typeof value === 'string' ? value.trim() : ''
const normalize = value => text(value).toLowerCase()
const disabled = 'Notification delivery is not enabled yet.'

async function read(url, headers, send) {
  const response = await send(url, { headers })
  if (!response.ok) throw new Error('Stock request unavailable')
  return response.json()
}

export async function stockAction(action, url, headers, send) {
  if (!local.has(url)) return null
  const { productId, variant, channel, consent, type } = action
  if (!Number.isSafeInteger(productId) || !channels.includes(channel) ||
      !['subscribe', 'cancel'].includes(type) || (type === 'subscribe' && consent !== true) ||
      !variant || typeof variant !== 'object' || Array.isArray(variant) ||
      Object.keys(variant).some(k => !['size', 'color'].includes(k) || typeof variant[k] !== 'string')) return null
  const response = await send(url + '/rest/v1/rpc/chatbot_stock_request', {
    method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_action: type, p_product: productId, p_variant: variant,
      p_channel: channel, p_consent: consent === true }),
  })
  if (!response.ok) throw new Error('Stock request unavailable')
  const status = await response.json()
  const messages = {
    saved: 'Your back-in-stock request is saved. ' + disabled,
    pending_contact: 'Request saved. A verified account contact is required before delivery. ' + disabled,
    already_active: 'You already have an active request for this selection. ' + disabled,
    cancelled: 'Your back-in-stock request was cancelled.',
    no_request: 'No active request found for this selection.',
    unavailable: 'This selection could not be verified. Please check the product again.',
    in_stock: 'This selection is in stock now. No request was created.',
  }
  if (!Object.hasOwn(messages, status)) throw new Error('Unknown request status')
  return { status, reply: messages[status] }
}

export async function stockOffer(message, history, url, headers, send) {
  if (!local.has(url)) return
  const query = normalize(message)
  const cancel = /\b(cancel|withdraw|remove|manage|my)\b.*\b(alerts?|notifications?|requests?)\b/.test(query)
  const interest = /\b(out of stock|sold out|unavailable|back in stock|restock|notify|notification|alert|stock|available|availability|do you have|is there)\b/.test(query)
  const prior = history.at(-1)?.parts[0].text ?? ''
  if (!cancel && !interest && !/\b(size|colour|color)\b/.test(query)) return
  if (/\b(compare|similar|alternatives?|cheaper|versus|vs)\b/.test(query)) return
  const explicit = /\b(out of stock|sold out|unavailable|back in stock|restock|notify|notifications?|alerts?)\b/.test(query)
  if (!cancel && !explicit && /\b(find|show|search|browse|recommend|suggest)\b/.test(query)) return
  const root = url + '/rest/v1/'
  const active = cancel ? await read(root + 'chatbot_stock_requests?select=product_id,variant,channel&status=eq.active', headers, send) : []
  if (cancel && !active.length) return { reply: 'You have no active back-in-stock requests.' }
  const products = await read(root + 'products?select=id,name,stock_quantity,variants&status=eq.active&available=eq.true&order=id.asc', headers, send)
  const named = products.filter(p => normalize(p.name) && query.includes(normalize(p.name)))
  const priorName = prior.split(' · ')[0]
  const selected = named.length ? named : /\b(it|that|this|one|same)\b/.test(query)
    ? products.filter(p => p.name === priorName) : []
  const choices = []
  if (cancel) {
    for (const row of active) {
      const product = products.find(p => p.id === row.product_id)
      choices.push({ productId: row.product_id, name: product?.name ?? 'Unavailable product',
        variant: row.variant, channel: row.channel })
    }
    return { reply: 'Choose a back-in-stock request to cancel.', stock: { choices, cancel: true } }
  }
  const size = query.match(/\bsize\s+([\w-]+)/)?.[1] ?? query.match(/\b(xs|s|m|l|xl|xxl|xxxl)\b/)?.[1]
  const color = query.match(/\b(?:color|colour)\s+([a-z]+)/)?.[1] ??
    query.match(/\b(blue|black|red|green|white|pink|grey|gray|navy|brown|yellow|purple|orange|beige|olive)\b/)?.[1]
  if (!selected.length && !explicit) return
  if (!selected.length && !/\b(products?|items?|list|all)\b/.test(query)) {
    return { reply: 'Please give the full product name so I can check availability.' }
  }
  const candidates = selected.length ? selected : products
  for (const p of candidates) {
    if (!Array.isArray(p.variants) || !Number.isSafeInteger(p.stock_quantity) || p.stock_quantity < 0) continue
    for (const v of p.variants.length ? p.variants : [{ stock: p.stock_quantity }]) {
      if (!Number.isSafeInteger(v.stock) || v.stock < 0 || (v.stock && p.stock_quantity)) continue
      if ((size && normalize(v.size) !== size) || (color && normalize(v.color) !== color)) continue
      const variant = p.variants.length ? { size: v.size ?? '', color: v.color ?? '' } : {}
      choices.push({ productId: p.id, name: p.name, variant })
    }
  }
  if (!choices.length) {
    if (!explicit) return
    return { reply: 'I couldn’t verify an out-of-stock match. Please check the product name, size and colour.' }
  }
  return { reply: 'These selections are currently out of stock. Choose one to request a back-in-stock alert. ' + disabled,
    stock: { choices, cancel: false } }
}
