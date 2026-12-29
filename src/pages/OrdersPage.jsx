import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { formatPrice } from '../data/products.js'
import { supabase } from '../supabaseClient.js'
import { mergeOrders, readOrders, saveOrder } from '../data/orderHistory.js'

function OrdersPage({ owner }) {
  const [orders] = useState(() => readOrders(owner))
  const [currentOrders, setCurrentOrders] = useState(orders)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [cancellingOrderId, setCancellingOrderId] = useState('')
  const [cancelError, setCancelError] = useState('')

  async function cancelOrder(orderId) {
    setCancellingOrderId(orderId)
    setCancelError('')
    if (!owner) return
    const { data, error } = await supabase
      .from('orders')
      .update({ status: 'cancelled' })
      .eq('order_id', orderId)
      .eq('customer_id', owner)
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
        saveOrder(owner, updated.find(order => order.order_id === orderId))
      } catch {
        // Keep the updated order visible for this session if browser storage is unavailable.
      }
    }
    setCancellingOrderId('')
  }

  useEffect(() => {
    let active = true
    async function loadCustomerOrders() {
      if (owner === false) setLoadError('Your account could not be verified. Please sign in again.')
      if (owner) {
        const { data, error } = await supabase
          .from('orders')
          .select('order_id,customer_id,created_at,items,total,status,payment_status')
          .eq('customer_id', owner)
          .order('created_at', { ascending: false })
        if (!active) return
        if (error) setLoadError('Live order updates are unavailable. Showing orders saved on this device.')
        else setCurrentOrders(mergeOrders(owner, data || [], orders))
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
  }, [orders, owner])

  return (
    <main className="orders-page">
      <div className="page-heading">
        <p className="detail-eyebrow">{owner === null ? 'GUEST ORDERS IN THIS TAB' : 'YOUR SPY FASHIONS ACCOUNT'}</p>
        <h1>My Orders</h1>
        <p>Follow your recent purchases and order details.</p>
      </div>

      {loading || owner === undefined ? <div className="orders-empty-state"><p>Loading your orders…</p></div> : loadError && <p className="orders-load-note" role="status">{loadError}</p>}
      {cancelError && <p className="orders-load-note" role="alert">{cancelError}</p>}
      {!loading && owner !== undefined && owner !== false && currentOrders.length === 0 ? (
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
                {owner && ['pending', 'processing'].includes(String(order.status || 'pending').toLowerCase()) && (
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
