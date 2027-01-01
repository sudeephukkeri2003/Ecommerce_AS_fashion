import { useState } from 'react'
import { Link } from 'react-router-dom'
import { formatPrice } from '../data/products.js'
import { CartAddition } from './CartAssistance.jsx'

function ProductImage({ image, name }) {
  const [failed, setFailed] = useState(false)
  let src
  if (typeof image === 'string' && image.trim()) {
    try {
      const url = new URL(image, window.location.href)
      if (['https:', 'http:'].includes(url.protocol) && !url.username && !url.password) src = url.href
    } catch {
      // Invalid catalogue URL
    }
  }
  return src && !failed
    ? <img src={src} alt={name} loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(true)} />
    : <span className="sf-product-placeholder">No image</span>
}

function ProductCard({ product, onClose, cart }) {
  const [adding, setAdding] = useState(false)
  const { id, name, brand, price, originalPrice, image, variants } = product
  const options = Array.isArray(variants) && variants.length ? variants : [product]
  return (
    <article className="sf-product">
      <ProductImage image={image} name={name} />
      <div>
        {typeof brand === 'string' && brand.trim() && <small>{brand}</small>}
        <strong>{name}</strong>
        <div className="sf-product-price">
          {formatPrice(price)}
          {Number.isFinite(originalPrice) && originalPrice > price && <del>{formatPrice(originalPrice)}</del>}
        </div>
        {options.map((option, index) => {
          const stock = Number.isSafeInteger(option.quantity) && option.quantity >= 0
            ? option.quantity ? option.quantity + ' in stock' : 'Out of stock'
            : null
          const details = [option.size, option.color, stock].filter(Boolean)
          if (Number.isFinite(option.price) && option.price > 0 && option.price !== price) {
            details.push(formatPrice(option.price))
          }
          return details.length > 0 && <small key={index}>{details.join(' · ')}</small>
        })}
        <Link to={`/product/${id}`} onClick={onClose} aria-label={`View Details for ${name}`}>View Details →</Link>
        {cart && (adding ? <CartAddition products={[product]} cart={cart} onClose={onClose} />
          : <button className="sf-cart-start" onClick={() => setAdding(true)}>Add to cart</button>)}
      </div>
    </article>
  )
}

export default function ChatProductCards({ products, onClose, cart }) {
  if (!Array.isArray(products)) return null
  const distinct = new Map()
  for (const product of products) {
    if (!Number.isSafeInteger(product?.id) || typeof product.name !== 'string' || !product.name.trim() ||
        !Number.isFinite(product.price) || product.price <= 0) continue
    if (!distinct.has(product.id)) distinct.set(product.id, product)
    if (distinct.size === 4) break
  }
  if (!distinct.size) return null
  return (
    <div className="sf-products">
      {[...distinct.values()].map(product => <ProductCard key={product.id} product={product} onClose={onClose} cart={cart} />)}
    </div>
  )
}
