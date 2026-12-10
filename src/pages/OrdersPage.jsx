import { useState } from 'react'

function OrdersPage() {
  const [orders] = useState(() => {
    const savedOrders = localStorage.getItem('spy-fashions-orders')
    return savedOrders ? JSON.parse(savedOrders) : []
  })

  return (
    <main className="orders-page">
      <div className="page-heading">
        <h1>My Orders</h1>
        <p>Track your recent purchases.</p>
      </div>

      {orders.length === 0 ? (
        <div className="empty-state">
          <h2>No orders found</h2>
          <p>Your orders will appear here after checkout.</p>
        </div>
      ) : (
        <div className="orders-list">
          {orders.map((order) => (
            <article key={order.order_id} className="order-card">
              <h3>Order #{order.order_id}</h3>
              <p>Status: {order.status || 'Confirmed'}</p>
              <p>Total: ₹{Number(order.total).toLocaleString('en-IN')}</p>
            </article>
          ))}
        </div>
      )}
    </main>
  )
}

export default OrdersPage