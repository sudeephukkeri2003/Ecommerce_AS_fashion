const targets = new Set(['http://127.0.0.1:57721', 'http://supabase_kong_spy-chatbot-catalogue-disposable:8000'])
const explanations = {
  pending: 'Your order is waiting to be processed.',
  processing: 'Your order is being prepared.',
  dispatched: 'Your order has been dispatched. Courier tracking details are unavailable.',
  delivered: 'Your order is marked as delivered.',
  cancelled: 'Your order has been cancelled.',
}
const payments = {
  unpaid: 'Unpaid', demo_paid: 'Demo paid (no charge)', paid: 'Paid', failed: 'Failed', refunded: 'Refunded',
}
const tracking = /\b(?:orders?|dispatch(?:ed)?|shipped|delivered|delivery|tracking|shipment|parcel)\b/i
const followUp = /\b(?:status|when|where|paid|payment|arrive|arriving|cancelled|shipped|dispatch(?:ed)?|delivered|delivery|tracking|shipment|parcel|update)\b/i
const refPattern = /^[a-z0-9][a-z0-9_-]{0,127}$/i

function summarize(row) {
  return {
    reference: row.order_id, date: row.created_at, total: row.total,
    status: Object.hasOwn(explanations, row.status) ? row.status : null,
    payment: Object.hasOwn(payments, row.payment_status) ? payments[row.payment_status] : 'Unavailable',
    items: Array.isArray(row.items) ? row.items.map(item => ({
      name: typeof item?.name === 'string' ? item.name : null,
      quantity: Number.isSafeInteger(item?.quantity) && item.quantity > 0 ? item.quantity : null,
    })) : [],
  }
}

export async function trackOrders(message, history, customerId, url, headers, send) {
  if (/\b(?:returns?|refunds?|refunded|cancel|cancellation|exchange|money back)\b/i.test(message)) return
  const previous = history.at(-1)?.parts[0].text ?? ''
  const selected = previous.match(/^Order update #([a-z0-9_-]+) — /i)?.[1]
  const recent = /\b(?:recent|latest|all|my orders|last order)\b/i.test(message)
  const explicit = /\b(?:track|where|status|dispatch(?:ed)?|deliver(?:ed|y)?|shipped|show|recent|latest|my orders?|order update|order history|order details)\b/i.test(message)
  if (!((tracking.test(message) && explicit) || (selected && followUp.test(message)))) return
  if (/\b(?:compare|similar|recommend|enquir(?:e|y|ies)|inquir(?:e|y|ies)|bulk|restock|back in stock|notify|alerts?|place an order)\b/i.test(message)) return
  if (!targets.has(url)) return { reply: 'Order tracking is unavailable here.' }
  const token = message.match(/#([^\s]+)/)?.[1]?.replace(/[?.!,]+$/, '')
    ?? message.match(/\b(?:order|reference|ref)\s+(?:id\s+)?([a-z0-9_-]*\d[a-z0-9_-]*)/i)?.[1]
    ?? message.match(/\b(?:track|check)\s+(?:my\s+)?order\s+(?!status\b|please\b|now\b|for\b|details\b)(\S+)/i)?.[1]?.replace(/[?.!,]+$/, '')
    ?? message.match(/\bASF-[a-z0-9_-]+/i)?.[0]
  const reference = token ?? (recent ? null : selected)
  const missing = { reply: 'I couldn’t find that order in your account. Please check the reference.' }
  if (reference && (!refPattern.test(reference) || /^\d{10,}$/.test(reference))) return missing
  if (!reference && /#|\b(?:order id|reference|ref)\b/i.test(message)) return missing
  if (!customerId || !headers.authorization) throw new Error('Customer required')
  const query = new URLSearchParams({
    select: 'order_id,created_at,items,total,status,payment_status',
    customer_id: 'eq.' + customerId, order: 'created_at.desc,id.desc', limit: reference ? '1' : '5',
  })
  if (reference) query.set('order_id', 'eq.' + reference)
  const response = await send(url + '/rest/v1/orders?' + query, { headers })
  if (!response.ok) throw new Error('Order lookup failed')
  const rows = await response.json()
  if (!Array.isArray(rows)) throw new Error('Invalid order response')
  const orders = rows.slice(0, 5).map(summarize)
  if (!orders.length) return reference ? missing : { reply: 'There are no orders linked to your account yet.' }
  if (reference || orders.length === 1) {
    const order = orders[0]
    return { orders, reply: 'Order update #' + order.reference + ' — ' +
      (explanations[order.status] ?? 'The current status is unavailable.') }
  }
  return { orders, reply: 'Here are your recent orders. Select one for a status update.' }
}
