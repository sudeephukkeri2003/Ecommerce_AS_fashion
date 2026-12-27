import { useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../supabaseClient.js'
import { formatPrice } from '../data/products.js'
import { prepareAddition } from './cartAssist.js'
import './CartAssistance.css'

const label = option => [option.size, option.color].filter(Boolean).join(' · ')

export function CartSummary({ items, onClose, checkout }) {
  const total = items.reduce((sum, item) => sum + item.price * item.quantity, 0)
  return (
    <div className="sf-cart-assist">
      {items.length ? items.map((item, index) => (
        <div key={index}>
          <strong>{item.name}</strong>
          <div>{[item.selectedSize, item.selectedColor, 'Qty ' + item.quantity].filter(Boolean).join(' · ')}</div>
          {formatPrice(item.price * item.quantity)}
        </div>
      )) : <span>Your cart is empty.</span>}
      <strong>Cart total {formatPrice(total)}</strong>
      <Link to="/cart" onClick={onClose}>View cart to change quantities or remove items →</Link>
      {checkout && <>
        <strong>1. Enter delivery details</strong>
        <span>At checkout, enter your full name, 10-digit Indian mobile number, address, city and PIN code. Choose Continue to Payment.</span>
        <strong>2. Review the demo payment</strong>
        <span>Payment is simulation-only. No money is collected. Choose Simulate Success to submit the order. It’s created only after Supabase accepts the order insert. The cart clears after that succeeds.</span>
        <span>Simulate Failure or a failed order insert leaves your cart intact.</span>
        <Link to="/checkout" onClick={onClose}>Go to checkout →</Link>
      </>}
    </div>
  )
}

export function CartAddition({ products, cart, onClose, initialQuantity = '1' }) {
  const [index, setIndex] = useState(products.length === 1 ? '0' : '')
  const [choice, setChoice] = useState('')
  const [quantity, setQuantity] = useState(initialQuantity)
  const [review, setReview] = useState(null)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [added, setAdded] = useState(false)
  const latest = useRef(cart)
  useLayoutEffect(() => { latest.current = cart }, [cart])
  const product = products[index]
  const variants = product?.variants ?? []
  const option = variants.length === 1 ? variants[0] : variants[choice]

  async function check(event) {
    event.preventDefault()
    if (busy || !product || (variants.length && !option)) return
    setBusy(true)
    setNotice('')
    try {
      const { data, error } = await supabase.from('products')
        .select('id,name,image,image_url,images,category,price,sale_price,regular_price,original_price,stock_quantity,stock_status,status,available,variants,sizes,colors')
        .eq('id', product.id).eq('status', 'active').eq('available', true).maybeSingle()
      if (error) throw new Error('Could not refresh the catalogue. Please try again.')
      const current = latest.current
      const next = prepareAddition(data, option ?? {}, Number(quantity), current.items)
      if (!review) {
        setReview(next)
      } else if (review.product.name !== next.product.name || review.product.price !== next.product.price ||
          review.product.selectedVariantId !== next.product.selectedVariantId ||
          review.product.selectedVariantStock !== next.product.selectedVariantStock ||
          review.product.selectedSize !== next.product.selectedSize || review.product.selectedColor !== next.product.selectedColor ||
          review.already !== next.already) {
        setReview(null)
        setNotice('The catalogue or cart changed. Review the current details again.')
      } else {
        current.addToCart(next.product, next.quantity)
        setAdded(true)
      }
    } catch (error) {
      setReview(null)
      setNotice(error.message)
    } finally {
      setBusy(false)
    }
  }

  if (added) return <div className="sf-cart-assist" role="status">
    Added {review.quantity} × {review.product.name} to this browser’s cart.
    <Link to="/cart" onClick={onClose}>View cart →</Link>
  </div>

  return (
    <form className="sf-cart-assist" onSubmit={check}>
      {review ? <>
        <strong>Confirm addition to this browser’s shared cart</strong>
        <span>{review.product.name}</span>
        <span>{label({ size: review.product.selectedSize, color: review.product.selectedColor }) || 'No variant'}</span>
        <span>Quantity {review.quantity} · {formatPrice(review.product.price)} each</span>
        <strong>Item total {formatPrice(review.product.price * review.quantity)}</strong>
        <span>Already in cart: {review.already} · In stock: {review.product.selectedVariantStock}</span>
        <button type="button" disabled={busy} onClick={() => setReview(null)}>Edit selection</button>
      </> : <>
        {products.length > 1 && <label>Product
          <select required value={index} disabled={busy} onChange={event => {
            setIndex(event.target.value)
            setChoice('')
          }}>
            <option value="">Select a product</option>
            {products.map((p, i) => <option key={p.id} value={i}>{p.name}</option>)}
          </select>
        </label>}
        {variants.length > 1 ? <label>Size and colour
          <select required value={choice} disabled={busy} onChange={event => setChoice(event.target.value)}>
            <option value="">Choose a variant</option>
            {variants.map((v, i) => <option key={i} value={i}>{label(v)}</option>)}
          </select>
        </label> : option && <span>{label(option)}</span>}
        <label>Quantity
          <input type="number" required min="1" step="1" disabled={busy} value={quantity}
            onChange={event => setQuantity(event.target.value)} />
        </label>
      </>}
      {notice && <span role="alert">{notice}</span>}
      <button disabled={busy}>{busy ? 'Checking…' : review ? 'Confirm add to cart' : 'Review addition'}</button>
    </form>
  )
}
