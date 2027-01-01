import { formatPrice } from '../data/products.js'
import './OrderTracking.css'

export default function OrderTracking({ orders, disabled, onSelect }) {
  return (
    <div className="sf-orders">
      {orders.map(order => (
        <article key={order.reference}>
          <strong>#{order.reference}</strong>
          <span>{Number.isFinite(Date.parse(order.date))
            ? new Date(order.date).toLocaleDateString('en-IN', { dateStyle: 'medium' }) : 'Date unavailable'}</span>
          {order.items.length ? <ul>{order.items.map((item, index) => (
            <li key={index}>{item.name || 'Product unavailable'} × {item.quantity ?? 'Unavailable'}</li>
          ))}</ul> : <span>Items unavailable</span>}
          <strong>Total {Number.isFinite(order.total) ? formatPrice(order.total) : 'Unavailable'}</strong>
          <span>Order status: {order.status ?? 'Unavailable'}</span>
          <span>Payment: {order.payment}</span>
          {orders.length > 1 && <button disabled={disabled} onClick={() => onSelect(order.reference)}
            aria-label={`Check status for order ${order.reference}`}>Check status →</button>}
        </article>
      ))}
    </div>
  )
}
