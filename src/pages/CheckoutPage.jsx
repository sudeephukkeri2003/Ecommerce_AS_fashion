import { useState } from 'react'
import { Link } from 'react-router-dom'
import { formatPrice } from '../data/products.js'

function CheckoutPage({ items, setCartItems }) {
  const [orderPlaced, setOrderPlaced] = useState(false)
  const [orderId, setOrderId] = useState('')
  const [fullName, setFullName] = useState('')
  const [phoneNumber, setPhoneNumber] = useState('')
  const [nameError, setNameError] = useState('')
  const [phoneError, setPhoneError] = useState('')

  const subtotal = items.reduce(
    (total, item) => total + item.price * item.quantity,
    0
  )

  function validateFullName(value) {
    const normalized = value.trim()
    if (!normalized) return 'Enter your full name.'
    const words = normalized.split(/\s+/)
    if (words.length > 20) return 'Full name cannot be more than 20 words.'
    if (!/^\p{L}+(?:\s+\p{L}+)*$/u.test(normalized)) {
      return 'Use letters and spaces only. Numbers and special characters are not allowed.'
    }
    return ''
  }

  function validatePhoneNumber(value) {
    if (value.length !== 10) return 'Phone number must contain exactly 10 digits.'
    if (!value.startsWith('6')) return 'Phone number must start with 6.'
    if (!value.endsWith('9')) return 'Phone number must end with 9.'
    return ''
  }

  function updateFullName(event) {
    const value = event.target.value
    if (value && !/^\p{L}[\p{L}\s]*$/u.test(value)) {
      setNameError('Use letters and spaces only. Numbers and special characters are not allowed.')
      return
    }
    if (value.trim() && value.trim().split(/\s+/).length > 20) {
      setNameError('Full name cannot be more than 20 words.')
      return
    }
    setFullName(value)
    setNameError('')
  }

  function updatePhoneNumber(event) {
    const value = event.target.value
    if (value && !/^\d+$/.test(value)) {
      setPhoneError('Numbers only. Do not enter spaces or special characters.')
      return
    }
    if (value.length > 10) {
      setPhoneError('Phone number cannot be more than 10 digits.')
      return
    }
    setPhoneNumber(value)
    if (value && !value.startsWith('6')) {
      setPhoneError('Phone number must start with 6.')
    } else if (value.length === 10 && !value.endsWith('9')) {
      setPhoneError('Phone number must end with 9.')
    } else {
      setPhoneError('')
    }
  }

  if (orderPlaced) {
    return (
      <main className="empty-state">
        <p className="detail-eyebrow">ORDER CONFIRMED</p>

        <h1>Thank You!</h1>

        <p>Your order has been placed successfully.</p>

        <p>
          <strong>Order ID: {orderId}</strong>
        </p>

        <p>
          Total: <strong>{formatPrice(subtotal)}</strong>
        </p>

        <Link className="outline-button" to="/">
          CONTINUE SHOPPING
        </Link>
      </main>
    )
  }

  if (items.length === 0) {
    return (
      <main className="cart-page">
        <div className="empty-state">
          <h1>Your bag is empty</h1>

          <p>Add something to your bag before checkout.</p>

          <Link className="outline-button" to="/category/men">
            START SHOPPING
          </Link>
        </div>
      </main>
    )
  }

  return (
    <main className="checkout-page">
      <div className="catalog-heading">
        <p className="detail-eyebrow">SECURE CHECKOUT</p>

        <h1>Checkout</h1>
      </div>

      <div className="checkout-layout">
        <form
          className="checkout-form"
          onSubmit={(event) => {
            event.preventDefault()

            const nextNameError = validateFullName(fullName)
            const nextPhoneError = validatePhoneNumber(phoneNumber)
            setNameError(nextNameError)
            setPhoneError(nextPhoneError)
            if (nextNameError || nextPhoneError) return

            const newOrderId = `ASF-${Date.now()
              .toString()
              .slice(-6)}`

            setOrderId(newOrderId)
            setCartItems([])
            setOrderPlaced(true)
          }}
        >
          <h2>Delivery Details</h2>

          <label>
            Full Name
            <input
              type="text"
              placeholder="Enter your full name"
              value={fullName}
              onChange={updateFullName}
              onBlur={() => setNameError(validateFullName(fullName))}
              autoComplete="name"
              maxLength={160}
              aria-invalid={Boolean(nameError)}
              aria-describedby={nameError ? 'checkout-name-error' : undefined}
              required
            />
            {nameError && <span className="checkout-field-error" id="checkout-name-error" role="alert">{nameError}</span>}
          </label>

          <label>
            Phone Number
            <input
              type="tel"
              placeholder="Enter your phone number"
              inputMode="numeric"
              value={phoneNumber}
              onChange={updatePhoneNumber}
              onBlur={() => setPhoneError(phoneNumber ? validatePhoneNumber(phoneNumber) : 'Enter your phone number.')}
              autoComplete="tel-national"
              maxLength={10}
              aria-invalid={Boolean(phoneError)}
              aria-describedby={phoneError ? 'checkout-phone-error' : undefined}
              required
            />
            {phoneError && <span className="checkout-field-error" id="checkout-phone-error" role="alert">{phoneError}</span>}
          </label>

          <label>
            Address
            <textarea
              placeholder="House No., Street, Area"
              required
            />
          </label>

          <div className="checkout-row">
            <label>
              City
              <input type="text" placeholder="City" required />
            </label>

            <label>
              PIN Code
              <input type="text" placeholder="PIN Code" required />
            </label>
          </div>

          <button type="submit" className="detail-add-button">
            PLACE ORDER
          </button>
        </form>

        <aside className="checkout-summary">
          <h2>Order Summary</h2>

          {items.map((item) => (
            <div
              className="checkout-item"
              key={`${item.id}-${item.selectedColor}-${item.selectedSize}`}
            >
              <span>
                {item.name} × {item.quantity}
              </span>

              <strong>
                {formatPrice(item.price * item.quantity)}
              </strong>
            </div>
          ))}

          <div className="checkout-total">
            <span>Total</span>

            <strong>{formatPrice(subtotal)}</strong>
          </div>
        </aside>
      </div>
    </main>
  )
}

export default CheckoutPage
