import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { formatPrice } from '../data/products.js'

function CheckoutPage({ items }) {
  const navigate = useNavigate()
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
    if (!/^[6-9]\d{9}$/.test(value)) return 'Enter a valid Indian mobile number starting with 6, 7, 8, or 9.'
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
    if (value && !/^[6-9]/.test(value)) {
      setPhoneError('Indian mobile numbers must start with 6, 7, 8, or 9.')
    } else if (value.length === 10 && !/^[6-9]\d{9}$/.test(value)) {
      setPhoneError('Enter a valid 10-digit Indian mobile number.')
    } else {
      setPhoneError('')
    }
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

            const nextNameError = validateFullName(fullName) || nameError
            const nextPhoneError = validatePhoneNumber(phoneNumber) || phoneError
            setNameError(nextNameError)
            setPhoneError(nextPhoneError)
            if (nextNameError || nextPhoneError) return

            const formData = new FormData(event.currentTarget)
            const deliveryDetails = {
              customer_name: fullName.trim(),
              customer_phone: phoneNumber,
              customer_address: String(formData.get('address') || '').trim(),
              customer_city: String(formData.get('city') || '').trim(),
              customer_pincode: String(formData.get('pincode') || '').trim(),
            }
            try {
              sessionStorage.setItem('spy-checkout-draft', JSON.stringify(deliveryDetails))
              navigate('/payment')
            } catch {
              setNameError('We could not continue to payment. Please try again.')
            }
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
              aria-invalid={Boolean(phoneError)}
              aria-describedby={phoneError ? 'checkout-phone-error' : undefined}
              required
            />
            {phoneError && <span className="checkout-field-error" id="checkout-phone-error" role="alert">{phoneError}</span>}
          </label>

          <label>
            Address
            <textarea
              name="address"
              placeholder="House No., Street, Area"
              required
            />
          </label>

          <div className="checkout-row">
            <label>
              City
              <input name="city" type="text" placeholder="City" required />
            </label>

            <label>
              PIN Code
              <input name="pincode" type="text" inputMode="numeric" placeholder="PIN Code" required />
            </label>
          </div>

          <button type="submit" className="detail-add-button">
            CONTINUE TO PAYMENT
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
