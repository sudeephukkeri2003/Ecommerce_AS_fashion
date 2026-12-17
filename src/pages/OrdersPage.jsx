import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { formatPrice } from '../data/products.js'
import { supabase } from '../supabaseClient.js'

function OrdersPage() {
  const [orders] = useState(() => {
    const savedOrders = localStorage.getItem('spy-fashions-orders')
    try {
      const parsed = JSON.parse(savedOrders || '[]')
      return Array.isArray(parsed) ? parsed : []
    } catch {
      return []
    }
  })
  const [currentOrders, setCurrentOrders] = useState(orders)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [cancellingOrderId, setCancellingOrderId] = useState('')
  const [cancelError, setCancelError] = useState('')

  async function cancelOrder(orderId) {
    setCancellingOrderId(orderId)
    setCancelError('')
    const { data: { user } } = await supabase.auth.getUser()
    const { data, error } = await supabase
      .from('orders')
      .update({ status: 'cancelled' })
      .eq('order_id', orderId)
      .eq('customer_id', user?.id || '00000000-0000-0000-0000-000000000000')
      .in('status', ['pending', 'processing'])
      .select('order_id,status')

    if (error) {
      setCancelError(`Could not cancel this order: ${error.message}`)
    } else if (!data?.length) {
      setCancelError('This order could not be cancelled. It may already be moving to dispatch.')
    } else {
      const updated = currentOrders.map((order) =>
        order.order_id === orderId ? { ...order, status: 'cancelled' } : order
      )
      setCurrentOrders(updated)
      try {
        localStorage.setItem('spy-fashions-orders', JSON.stringify(updated))
      } catch {
        // Keep the updated order visible for this session if browser storage is unavailable.
      }
    }
    setCancellingOrderId('')
  }

  useEffect(() => {
    let active = true
    async function loadCustomerOrders() {
      const { data: { user } } = await supabase.auth.getUser()
      if (user) {
        const { data, error } = await supabase
          .from('orders')
          .select('*')
          .eq('customer_id', user.id)
          .order('created_at', { ascending: false })
        if (!active) return
        if (error) setLoadError('Live order updates are unavailable. Showing orders saved on this device.')
        else {
          const localById = new Map(orders.map((order) => [order.order_id, order]))
          const remoteOrders = (data || []).map((order) => ({ ...localById.get(order.order_id), ...order }))
          const remoteIds = new Set(remoteOrders.map((order) => order.order_id))
          setCurrentOrders([...remoteOrders, ...orders.filter((order) => !remoteIds.has(order.order_id))])
        }
      }
      if (active) setLoading(false)
    }
    loadCustomerOrders()
    const onStatusUpdate = (event) => {
      const { orderId, status } = event.detail || {}
      if (!orderId || !status) return
      setCurrentOrders((current) => current.map((order) =>
        order.order_id === orderId ? { ...order, status } : order
      ))
    }
    window.addEventListener('spy-order-status-updated', onStatusUpdate)
    return () => {
      active = false
      window.removeEventListener('spy-order-status-updated', onStatusUpdate)
    }
  }, [orders])

  return (
    <main className="orders-page">
      <div className="page-heading">
        <p className="detail-eyebrow">YOUR SPY FASHIONS ACCOUNT</p>
        <h1>My Orders</h1>
        <p>Follow your recent purchases and order details.</p>
      </div>

      {loading ? <div className="orders-empty-state"><p>Loading your orders…</p></div> : loadError && <p className="orders-load-note" role="status">{loadError}</p>}
      {cancelError && <p className="orders-load-note" role="alert">{cancelError}</p>}
      {!loading && currentOrders.length === 0 ? (
        <div className="orders-empty-state">
          <span className="orders-empty-icon" aria-hidden="true">✦</span>
          <p className="detail-eyebrow">A NEW LOOK IS WAITING</p>
          <h2>No orders yet</h2>
          <p>Your purchases will appear here after you place an order.</p>
          <Link className="orders-shop-link" to="/category/all">EXPLORE THE COLLECTION <span aria-hidden="true">→</span></Link>
        </div>
      ) : !loading && (
        <div className="orders-list">
          {currentOrders.map((order) => (
            <article key={order.order_id} className="order-card">
              <div className="order-card-heading">
                <div><p className="detail-eyebrow">ORDER REFERENCE</p><h2>#{order.order_id}</h2></div>
                <span className={`order-status-pill order-status-${String(order.status || 'pending').toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}>{String(order.status || 'pending').replaceAll('_', ' ')}</span>
              </div>
              {order.created_at && <p className="order-date">Placed {new Date(order.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}</p>}
              <div className="order-line-items">
                {(Array.isArray(order.items) ? order.items : []).map((item, index) => (
                  <div className="order-line-item" key={`${item.id || item.name}-${index}`}>
                    {item.image && <img src={item.image} alt="" />}
                    <span><strong>{item.name}</strong><small>Qty {item.quantity}{item.size ? ` · Size ${item.size}` : ''}{item.color ? ` · ${item.color}` : ''}</small></span>
                    <b>{formatPrice(Number(item.price || 0) * Number(item.quantity || 1))}</b>
                  </div>
                ))}
              </div>
              <div className="order-card-total"><span>Order total</span><strong>{formatPrice(Number(order.total || 0))}</strong></div>
              <p className={`order-payment-badge ${order.payment_status === 'demo_paid' ? 'is-demo-paid' : ''}`}>
                Payment: {order.payment_status === 'demo_paid' ? 'Demo paid (no charge)' : String(order.payment_status || 'unpaid').replaceAll('_', ' ')}
              </p>
              <div className="order-card-actions">
                <Link className="order-continue-link" to="/category/all">CONTINUE SHOPPING <span aria-hidden="true">→</span></Link>
                {['pending', 'processing'].includes(String(order.status || 'pending').toLowerCase()) && (
                  <button
                    className="order-cancel-button"
                    type="button"
                    onClick={() => cancelOrder(order.order_id)}
                    disabled={cancellingOrderId === order.order_id}
                  >
                    {cancellingOrderId === order.order_id ? 'CANCELLING…' : 'CANCEL ORDER'}
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </main>
  )
}

export default OrdersPage
