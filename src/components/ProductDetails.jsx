import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { categories, formatPrice } from '../data/products.js'

function ProductDetails({ product, onAddToCart, isWishlisted, onToggleWishlist }) {
  const [size, setSize] = useState(product.sizes[0] || '')
  const [color, setColor] = useState(product.colors[0] || '')
  const [selectedImage, setSelectedImage] = useState(product.image)
  const [quantity, setQuantity] = useState(1)
  const [added, setAdded] = useState(false)
  const navigate = useNavigate()
  const category = categories.find((item) => item.slug === product.category)
  const images = useMemo(() => {
    const gallery = Array.isArray(product.images)
      ? product.images.map((image) => image.url).filter(Boolean)
      : []
    return [...new Set([product.image, ...gallery].filter(Boolean))]
  }, [product.image, product.images])
  const activeImageIndex = Math.max(0, images.indexOf(selectedImage))

  function moveImage(direction) {
    if (images.length < 2) return
    const nextIndex = (activeImageIndex + direction + images.length) % images.length
    setSelectedImage(images[nextIndex])
  }

  const selectedVariant = product.variants?.find((variant) =>
    (!variant.size || variant.size === size) &&
    (!variant.color || variant.color === color)
  )
  const price = Number(selectedVariant?.price ?? product.price)
  const stock = Number(selectedVariant?.stock ?? product.stockQuantity)
  const canPurchase =
    product.status === 'active' &&
    product.available !== false &&
    stock > 0
  const discount = product.originalPrice > price
    ? Math.round((1 - price / product.originalPrice) * 100)
    : 0

  function addItem() {
    if (!canPurchase) return
    onAddToCart({
      ...product,
      price,
      selectedSize: size,
      selectedColor: color,
      selectedVariantId: selectedVariant?.sku || `${size}-${color}`,
      selectedVariantStock: stock,
    }, Math.min(quantity, stock))
    setAdded(true)
  }

  return (
    <main className="product-detail-page">
      <div className="breadcrumbs">
        <Link to="/">Home</Link><span>/</span>
        <Link to={`/category/${product.category}`}>{category?.name || product.category}</Link>
        <span>/</span><span>{product.name}</span>
      </div>
      <section className="product-detail">
        <div className="product-detail-gallery">
          <div className="detail-image-main">
            <img src={selectedImage || product.image} alt={product.name} />
            {images.length > 1 && (
              <>
                <button className="detail-image-slide detail-image-previous" type="button" onClick={() => moveImage(-1)} aria-label="Previous product image">‹</button>
                <button className="detail-image-slide detail-image-next" type="button" onClick={() => moveImage(1)} aria-label="Next product image">›</button>
                <span className="detail-image-count">{activeImageIndex + 1} / {images.length}</span>
              </>
            )}
          </div>
          {images.length > 1 && (
            <div className="detail-image-thumbnails" aria-label="Product images">
              {images.map((image, index) => (
                <button
                  type="button"
                  key={image}
                  className={selectedImage === image ? 'is-selected' : ''}
                  onClick={() => setSelectedImage(image)}
                  aria-label={`Show product image ${index + 1}`}
                >
                  <img src={image} alt="" />
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="detail-copy">
          <p className="detail-eyebrow">SPY FASHIONS / {(category?.name || product.category).toUpperCase()}</p>
          <h1>{product.name}</h1>
          {product.brand && <p className="product-brand">{product.brand}</p>}
          {Number.isFinite(product.rating) && (
            <p className="detail-rating">★ {product.rating.toFixed(1)}</p>
          )}
          <div className="detail-price">
            <strong>{formatPrice(price)}</strong>
            {discount > 0 && <del>{formatPrice(product.originalPrice)}</del>}
            {discount > 0 && <span>{discount}% off</span>}
          </div>
          {product.description && <p className="detail-description">{product.description}</p>}

          {product.sizes.length > 0 && (
            <fieldset className="option-group">
              <legend>Size <span>{size ? `· ${size}` : ''}</span></legend>
              <div className="size-options">
                {product.sizes.map((item) => (
                  <button
                    className={size === item ? 'selected' : ''}
                    key={item}
                    type="button"
                    disabled={product.variants?.length > 0 && !product.variants.some((variant) =>
                      (!variant.size || variant.size === item) &&
                      (!variant.color || variant.color === color)
                    )}
                    onClick={() => setSize(item)}
                  >
                    {item}
                  </button>
                ))}
              </div>
            </fieldset>
          )}
          {product.colors.length > 0 && (
            <fieldset className="option-group">
              <legend>Color <span>{color ? `· ${color}` : ''}</span></legend>
              <div className="color-options">
                {product.colors.map((item) => (
                  <button
                    className={color === item ? 'selected' : ''}
                    key={item}
                    type="button"
                    disabled={product.variants?.length > 0 && !product.variants.some((variant) =>
                      (!variant.color || variant.color === item) &&
                      (!variant.size || variant.size === size)
                    )}
                    style={{ '--swatch': item }}
                    onClick={() => setColor(item)}
                    aria-label={`Select color ${item}`}
                  />
                ))}
              </div>
            </fieldset>
          )}

          <div className="product-stock-message">
            {canPurchase ? `${stock} available` : 'Currently unavailable'}
          </div>
          {canPurchase && (
            <div className="quantity-row">
              <span>Quantity</span>
              <div className="quantity-stepper">
                <button type="button" aria-label="Decrease quantity" onClick={() => setQuantity((value) => Math.max(1, value - 1))}>−</button>
                <span>{quantity}</span>
                <button type="button" aria-label="Increase quantity" onClick={() => setQuantity((value) => Math.min(stock, value + 1))} disabled={quantity >= stock}>+</button>
              </div>
            </div>
          )}
          <div className="detail-actions">
            <button className="detail-add-button" type="button" onClick={addItem} disabled={!canPurchase}>
              {!canPurchase ? 'Out of Stock' : added ? 'Added to Bag' : 'Add to Cart'}
            </button>
            <button className="buy-button" type="button" onClick={() => { addItem(); if (canPurchase) navigate('/cart') }} disabled={!canPurchase}>
              Buy Now
            </button>
            <button className={`detail-wishlist${isWishlisted ? ' is-active' : ''}`} type="button" onClick={() => onToggleWishlist(product)} aria-label={isWishlisted ? 'Remove from wishlist' : 'Add to wishlist'}>
              {isWishlisted ? '♥' : '♡'}
            </button>
          </div>
          <p className="delivery-note">Complimentary shipping on orders above ₹999</p>

          {Object.keys(product.attributes || {}).length > 0 && (
            <dl className="product-attributes">
              {Object.entries(product.attributes).map(([name, value]) => (
                <div key={name}><dt>{name.replaceAll('_', ' ')}</dt><dd>{value}</dd></div>
              ))}
            </dl>
          )}
        </div>
      </section>
    </main>
  )
}

export default ProductDetails
