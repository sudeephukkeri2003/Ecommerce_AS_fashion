import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../supabaseClient.js'
import { formatPrice } from '../data/products.js'

function AdminPage() {
  const [orders, setOrders] = useState([])
  const [products, setProducts] = useState([])
  const [loading, setLoading] = useState(true)
  const [productsLoading, setProductsLoading] = useState(true)
  const [error, setError] = useState('')
  const [productsError, setProductsError] = useState('')
  const [statusSaving, setStatusSaving] = useState('')

  async function updateOrderStatus(orderId, status) {
    setStatusSaving(orderId)
    setError('')
    const { error: updateError } = await supabase
      .from('orders')
      .update({ status })
      .eq('order_id', orderId)

    if (updateError) {
      setError(`Could not update ${orderId}: ${updateError.message}`)
    } else {
      setOrders((current) => current.map((order) =>
        order.order_id === orderId ? { ...order, status } : order
      ))
      window.dispatchEvent(new CustomEvent('spy-order-status-updated', { detail: { orderId, status } }))
    }
    setStatusSaving('')
  }

  useEffect(() => {
    async function loadOrders() {
      const { data, error } = await supabase
        .from('orders')
        .select('*')
        .order('created_at', { ascending: false })

      if (error) {
        setError(error.message)
      } else {
        setOrders(data || [])
      }

      setLoading(false)
    }

    loadOrders()

    async function loadProducts() {
      const { data, error: loadError } = await supabase
        .from('products')
        .select('id,status,stock_quantity,low_stock_threshold')

      if (loadError) {
        setProductsError(loadError.message)
      } else {
        setProducts(data || [])
      }

      setProductsLoading(false)
    }

    loadProducts()
  }, [])

  const totalRevenue = orders.reduce(
    (sum, order) => sum + Number(order.total || 0),
    0
  )

  const totalItems = orders.reduce(
    (sum, order) =>
      sum +
      (Array.isArray(order.items)
        ? order.items.reduce(
            (itemSum, item) => itemSum + Number(item.quantity || 0),
            0
          )
        : 0),
    0
  )
  const productStats = [
    { label: 'Total Products', value: products.length },
    { label: 'Active Products', value: products.filter((product) => product.status === 'active').length },
    { label: 'Draft Products', value: products.filter((product) => product.status === 'draft').length },
    { label: 'Out of Stock', value: products.filter((product) => product.status === 'out_of_stock').length },
    {
      label: 'Low Stock',
      value: products.filter((product) =>
        Number(product.stock_quantity) <= Number(product.low_stock_threshold ?? 5)
      ).length,
    },
  ]

  return (
    <main className="admin-page">
      <div className="admin-heading">
        <p className="detail-eyebrow">SPY FASHIONS</p>
        <h1>Admin Dashboard</h1>
        <p>Manage your store and keep track of your orders.</p>
      </div>

      <section className="admin-stats">
        <article className="admin-stat-card">
          <span>Total Orders</span>
          <strong>{loading ? '...' : orders.length}</strong>
        </article>

        <article className="admin-stat-card">
          <span>Total Revenue</span>
          <strong>{loading ? '...' : formatPrice(totalRevenue)}</strong>
        </article>

        <article className="admin-stat-card">
          <span>Items Ordered</span>
          <strong>{loading ? '...' : totalItems}</strong>
        </article>
      </section>

      <section className="admin-products-summary">
        <div className="admin-products-heading">
          <div>
            <p className="detail-eyebrow">CATALOG</p>
            <h2>Product inventory</h2>
          </div>
          <Link className="primary-button" to="/admin/listings">Manage products</Link>
        </div>
        {productsError && <p className="listing-message is-error" role="alert">{productsError}</p>}
        <div className="admin-stats">
          {productStats.map((stat) => (
            <article className="admin-stat-card" key={stat.label}>
              <span>{stat.label}</span>
              <strong>{productsLoading ? '…' : stat.value}</strong>
            </article>
          ))}
        </div>
      </section>

      <section className="admin-orders">
        <h2>Recent Orders</h2>

        {loading && <p>Loading orders...</p>}

        {error && <p>{error}</p>}

        {!loading && !error && orders.length === 0 && (
          <p>No orders yet.</p>
        )}

        {!loading && !error && orders.map((order) => (
          <article className="admin-order-card" key={order.order_id}>
            <div>
              <strong>{order.order_id}</strong>
              <p>{order.customer_name}</p>
              <p>{order.customer_phone}</p>
              <p>
                {order.customer_address}, {order.customer_city} - {order.customer_pincode}
              </p>
              <p>{new Date(order.created_at).toLocaleString('en-IN')}</p>
            </div>

            <div className="admin-order-total">
              <strong>{formatPrice(Number(order.total || 0))}</strong>
              <span className={`order-status order-status-${String(order.status || 'pending').toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}>
                {order.status || 'pending'}
              </span>
              <label className="admin-order-status-control">
                <span>Update status</span>
                <select
                  value={String(order.status || 'pending').toLowerCase()}
                  disabled={statusSaving === order.order_id}
                  onChange={(event) => updateOrderStatus(order.order_id, event.target.value)}
                  aria-label={`Update status for order ${order.order_id}`}
                >
                  {['pending', 'processing', 'dispatched', 'delivered', 'cancelled'].map((status) => (
                    <option key={status} value={status}>{status}</option>
                  ))}
                </select>
                {statusSaving === order.order_id && <small>Saving…</small>}
              </label>
            </div>
          </article>
        ))}
      </section>
    </main>
  )
}

export default AdminPage
