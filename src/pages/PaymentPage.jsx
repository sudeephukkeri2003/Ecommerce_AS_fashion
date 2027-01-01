import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { formatPrice } from '../data/products.js'
import { supabase } from '../supabaseClient.js'
import { saveOrder } from '../data/orderHistory.js'

function readDeliveryDetails() {
  try {
    return JSON.parse(sessionStorage.getItem('spy-checkout-draft') || 'null')
  } catch {
    return null
  }
}

function PaymentPage({ owner, items, setCartItems }) {
  const delivery = useMemo(() => readDeliveryDetails(), [])
  const active = useRef(false)
  useLayoutEffect(() => {
    active.current = true
    return () => { active.current = false }
  }, [])
  const [paymentState, setPaymentState] = useState('ready')
  const [error, setError] = useState('')
  const [orderId, setOrderId] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const total = items.reduce((sum, item) => sum + Number(item.price) * Number(item.quantity), 0)

  async function simulatePayment(success) {
    if (!success) {
      setPaymentState('failed')
      setError('Demo payment was not completed. No order was placed.')
      return
    }
    if (submitting || !delivery || !items.length) return

    setSubmitting(true)
    setError('')
    const { data: { session }, error: sessionError } = await supabase.auth.getSession()
    if (!active.current) return
    if (sessionError || (session?.user?.id ?? null) !== owner) {
      setSubmitting(false)
      setError('Your session changed. Please verify your account before continuing.')
      return
    }
    const newOrderId = `ASF-${Date.now().toString().slice(-6)}`
    const order = {
      order_id: newOrderId,
      ...delivery,
      customer_id: owner,
      items: items.map((item) => ({
        id: item.id,
        name: item.name,
        image: item.image,
        price: item.price,
        quantity: item.quantity,
        size: item.selectedSize || null,
        color: item.selectedColor || null,
      })),
      total,
      status: 'processing',
      payment_status: 'demo_paid',
      payment_method: 'demo',
    }

    const { error: saveError } = await supabase.from('orders').insert(order)
    // A guest response arriving after sign-in must not repopulate the guest cache.
    if (!active.current && (owner === null || saveError)) return
    setSubmitting(false)
    if (saveError) {
      setPaymentState('failed')
      setError(`Demo payment was simulated, but the order could not be saved: ${saveError.message}`)
      return
    }

    const savedOrder = { ...order, created_at: new Date().toISOString() }
    try {
      saveOrder(owner, savedOrder)
    } catch {
      // The Supabase order is saved even if local order history is unavailable.
    }
    if (!active.current) return
    sessionStorage.removeItem('spy-checkout-draft')
    setCartItems([])
    setOrderId(newOrderId)
    setPaymentState('paid')
  }

  if (paymentState === 'paid') {
    return (
      <main className="payment-page">
        <section className="payment-confirmation">
          <span className="payment-confirmation-icon" aria-hidden="true">✓</span>
          <p className="detail-eyebrow">DEMO PAYMENT COMPLETE</p>
          <h1>Thank you for your order</h1>
          <p>Simulation successful. No money was collected. Your demo order was saved.</p>
          <strong className="payment-confirmation-order">Order #{orderId} · {formatPrice(total)}</strong>
          <Link className="orders-shop-link" to="/orders">VIEW MY ORDERS <span aria-hidden="true">→</span></Link>
        </section>
      </main>
    )
  }

  if (!delivery || !items.length) {
    return (
      <main className="payment-page">
        <section className="payment-confirmation">
          <p className="detail-eyebrow">CHECKOUT DETAILS NEEDED</p>
          <h1>Continue from checkout</h1>
          <p>Enter your delivery details before choosing a payment option.</p>
          <Link className="orders-shop-link" to="/checkout">BACK TO CHECKOUT</Link>
        </section>
      </main>
    )
  }

  return (
    <main className="payment-page">
      <header className="payment-page-heading">
        <p className="detail-eyebrow">STEP 2 OF 2 · PAYMENT</p>
        <h1>Complete your order</h1>
        <p>Review your order and choose a demo payment outcome.</p>
      </header>
      <div className="payment-layout">
        <section className="payment-method-card">
          <p className="detail-eyebrow">DEMO MODE</p>
          <h2>Choose payment outcome</h2>
          <div className="demo-payment-disclaimer">
            <strong>Payment simulation only</strong>
            <p>No money will be collected. This demo lets you preview the checkout experience before a real payment provider is connected.</p>
          </div>
          {error && <p className="checkout-submit-error" role="alert">{error}</p>}
          <div className="demo-payment-actions payment-page-actions">
            <button type="button" className="demo-pay-success" onClick={() => simulatePayment(true)} disabled={submitting || owner === undefined || owner === false}>
              {submitting ? 'PROCESSING…' : `SIMULATE SUCCESS · ${formatPrice(total)}`}
            </button>
            <button type="button" className="demo-pay-failure" onClick={() => simulatePayment(false)} disabled={submitting}>SIMULATE FAILURE</button>
          </div>
          <Link className="payment-back-link" to="/checkout">← Edit delivery details</Link>
        </section>
        <aside className="payment-summary-card">
          <p className="detail-eyebrow">ORDER SUMMARY</p>
          <h2>{items.length} {items.length === 1 ? 'item' : 'items'}</h2>
          <div className="payment-items">
            {items.map((item) => (
              <div className="payment-item" key={`${item.id}-${item.selectedColor}-${item.selectedSize}`}>
                {item.image && <img src={item.image} alt="" />}
                <span><strong>{item.name}</strong><small>Qty {item.quantity}{item.selectedSize ? ` · ${item.selectedSize}` : ''}</small></span>
                <b>{formatPrice(Number(item.price) * Number(item.quantity))}</b>
              </div>
            ))}
          </div>
          <div className="payment-total"><span>Demo total</span><strong>{formatPrice(total)}</strong></div>
          <div className="payment-delivery-note"><span>Delivering to</span><strong>{delivery.customer_name}</strong><small>{delivery.customer_address}, {delivery.customer_city} {delivery.customer_pincode}</small></div>
        </aside>
      </div>
    </main>
  )
}

export default PaymentPage
