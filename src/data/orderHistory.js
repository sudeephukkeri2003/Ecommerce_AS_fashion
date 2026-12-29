const legacyKey = 'spy-fashions-orders'
const guestKey = legacyKey + ':guest'

// null is a confirmed guest. undefined means identity is still unknown.
export function observeOrderOwner(auth, onOwner) {
  let revision = 0
  let verifiedToken
  const { data: { subscription } } = auth.onAuthStateChange((event, session) => {
    if (verifiedToken && verifiedToken === session?.access_token) return
    verifiedToken = undefined
    const current = ++revision
    if (session || event === 'SIGNED_OUT') {
      try {
        sessionStorage.removeItem(guestKey)
      } catch {
        // Storage may be disabled.
      }
    }
    if (!session || !session.access_token) {
      onOwner(session ? false : null)
      return
    }
    onOwner(undefined)
    auth.getUser(session.access_token).then(({ data, error }) => {
      if (current !== revision) return
      if (error || !data.user?.id || data.user.id !== session.user?.id) {
        onOwner(false)
      } else {
        verifiedToken = session.access_token
        onOwner(data.user.id)
      }
    }).catch(() => {
      if (current === revision) onOwner(false)
    })
  })
  return () => {
    revision++
    subscription.unsubscribe()
  }
}

function read(storage, key, owner) {
  try {
    const rows = JSON.parse(storage.getItem(key) || '[]')
    return Array.isArray(rows) ? rows.filter(row =>
      row?.customer_id === owner && typeof row.order_id === 'string'
    ) : []
  } catch {
    return []
  }
}

export function mergeOrders(owner, primary, fallback) {
  if (!owner && owner !== null) return []
  const unique = new Map()
  for (const order of [...primary, ...fallback]) {
    if (order?.customer_id === owner && order.order_id && !unique.has(order.order_id)) {
      unique.set(order.order_id, order)
    }
  }
  return [...unique.values()]
}

export function readOrders(owner) {
  if (owner === null) return read(sessionStorage, guestKey, null)
  if (!owner) return []
  return mergeOrders(owner, read(localStorage, legacyKey + ':' + owner, owner),
    read(localStorage, legacyKey, owner))
}

export function saveOrder(owner, order) {
  if ((!owner && owner !== null) || order.customer_id !== owner) return
  const storage = owner === null ? sessionStorage : localStorage
  const key = owner === null ? guestKey : legacyKey + ':' + owner
  const { order_id, customer_id, created_at, items, total, status, payment_status } = order
  const summary = { order_id, customer_id, created_at, items, total, status, payment_status }
  const rows = mergeOrders(owner, [summary], read(storage, key, owner))
  storage.setItem(key, JSON.stringify(rows))
}
