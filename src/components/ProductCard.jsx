import { Link, useNavigate } from 'react-router-dom'
import { formatPrice } from '../data/products.js'

function ProductCard({ product, onAddToCart, isWishlisted, onToggleWishlist }) {
  const navigate = useNavigate()
  const discount = product.originalPrice > product.price
    ? Math.round((1 - product.price / product.originalPrice) * 100)
    : 0
  const defaultSize = product.sizes[0] || ''
  const defaultColor = product.colors[0] || ''
  const defaultVariant = product.variants?.find((variant) =>
    (!variant.size || variant.size === defaultSize) &&
    (!variant.color || variant.color === defaultColor)
  )
  const variantStock = Number(defaultVariant?.stock ?? product.stockQuantity)
  const unavailable =
    product.status !== 'active' ||
    product.available === false ||
    variantStock <= 0

  function addToCart() {
    if (unavailable) return
    onAddToCart({
      ...product,
      price: Number(defaultVariant?.price ?? product.price),
      selectedSize: defaultSize || undefined,
      selectedColor: defaultColor || undefined,
      selectedVariantId: defaultVariant?.sku || `${defaultSize}-${defaultColor}`,
      selectedVariantStock: variantStock,
    })
  }

  function placeOrder() {
    if (unavailable) return
    addToCart()
    navigate('/checkout')
  }

  return (
    <article className="product-card">
      <div className="product-image-wrap">
        <Link className="product-image-link" to={`/product/${product.id}`} aria-label={`View ${product.name}`}>
          <img className="product-image" src={product.image} alt={product.name} loading="lazy" />
        </Link>
        {discount > 0 && <span className="discount-label">-{discount}%</span>}
        {unavailable && <span className="product-unavailable-label">Out of stock</span>}
        <button className={`wishlist-button${isWishlisted ? ' is-active' : ''}`} type="button" onClick={() => onToggleWishlist(product)} aria-label={isWishlisted ? `Remove ${product.name} from wishlist` : `Add ${product.name} to wishlist`}>
          {isWishlisted ? '♥' : '♡'}
        </button>
      </div>
      <div className="product-info">
        <div className="product-name-row">
          <h3>{product.name}</h3>
          {Number.isFinite(product.rating) && (
            <span className="product-rating">★ {product.rating.toFixed(1)}</span>
          )}
        </div>
        <p className="product-prices"><strong>{formatPrice(product.price)}</strong>{discount > 0 && <del>{formatPrice(product.originalPrice)}</del>}</p>
        <div className="product-actions">
          <button className="small-add-button" type="button" onClick={addToCart} disabled={unavailable}>
            {unavailable ? 'Out of Stock' : 'Add to Cart'}
          </button>
          <Link className="view-product-link" to={`/product/${product.id}`}>View Details</Link>
        </div>
        <button className="product-place-order" type="button" onClick={placeOrder} disabled={unavailable}>
          Place Order
          <span aria-hidden="true">→</span>
        </button>
      </div>
    </article>
  )
}

export default ProductCard
