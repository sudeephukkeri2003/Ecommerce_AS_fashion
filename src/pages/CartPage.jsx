import { Link } from 'react-router-dom'
import { formatPrice } from '../data/products.js'

function sameCartLine(first, second) {
  return first.id === second.id &&
    first.selectedSize === second.selectedSize &&
    first.selectedColor === second.selectedColor &&
    first.selectedVariantId === second.selectedVariantId
}

function CartPage({ items, setCartItems }) {
  const subtotal = items.reduce((total, item) => total + item.price * item.quantity, 0)

  function changeQuantity(item, amount) {
    const rawStock = Number(item.selectedVariantStock ?? item.stockQuantity)
    const stock = Number.isFinite(rawStock) ? rawStock : item.quantity
    setCartItems((currentItems) =>
      currentItems
        .map((cartItem) => sameCartLine(cartItem, item)
          ? {
              ...cartItem,
              quantity: Math.min(stock, cartItem.quantity + amount),
            }
          : cartItem
        )
        .filter((cartItem) => cartItem.quantity > 0)
    )
  }

  function removeItem(item) {
    setCartItems((currentItems) =>
      currentItems.filter((cartItem) => !sameCartLine(cartItem, item))
    )
  }

  return (
    <main className="cart-page">
      <div className="catalog-heading cart-heading">
        <p className="detail-eyebrow">YOUR SELECTION</p>
        <h1>Shopping Bag</h1>
      </div>
      {items.length === 0 ? (
        <div className="empty-state">
          <p>Your bag is waiting for something special.</p>
          <Link className="outline-button" to="/category/women">EXPLORE THE COLLECTION</Link>
        </div>
      ) : (
        <div className="cart-layout">
          <div className="cart-items">
            {items.map((item) => {
              const rawStock = Number(item.selectedVariantStock ?? item.stockQuantity)
              const stock = Number.isFinite(rawStock) ? rawStock : item.quantity
              return (
                <article className="cart-item" key={`${item.id}-${item.selectedVariantId}-${item.selectedColor}-${item.selectedSize}`}>
                  <img src={item.image} alt={item.name} />
                  <div className="cart-item-copy">
                    <h2>{item.name}</h2>
                    <div className="cart-item-options">
                      {item.selectedSize && <span>Size <strong>{item.selectedSize}</strong></span>}
                      {item.selectedColor && <span>Color <strong>{item.selectedColor}</strong></span>}
                    </div>
                    <div className="cart-item-bottom">
                    <div className="cart-quantity">
                      <button type="button" aria-label={`Decrease ${item.name} quantity`} onClick={() => changeQuantity(item, -1)}>−</button>
                      <span>{item.quantity}</span>
                      <button type="button" aria-label={`Increase ${item.name} quantity`} onClick={() => changeQuantity(item, 1)} disabled={item.quantity >= stock}>+</button>
                    </div>
                      <div className="cart-item-line-total">
                        <small>Item total</small>
                        <strong>{formatPrice(item.price * item.quantity)}</strong>
                      </div>
                    </div>
                  </div>
                  <button className="cart-item-remove" type="button" onClick={() => removeItem(item)}>Remove</button>
                </article>
              )
            })}
          </div>
          <aside className="cart-summary">
            <div className="cart-summary-heading">
              <span>YOUR ORDER</span>
              <h2>Order summary</h2>
            </div>
            <p className="cart-summary-line"><span>Items ({items.reduce((count, item) => count + item.quantity, 0)})</span><strong>{formatPrice(subtotal)}</strong></p>
            <div className="cart-summary-shipping"><span>Shipping &amp; taxes</span><strong>Calculated at checkout</strong></div>
            <p className="cart-summary-subtotal"><span>Subtotal</span><strong>{formatPrice(subtotal)}</strong></p>
            <small>Complimentary shipping on orders above ₹999.</small>
            <Link to="/checkout" className="detail-add-button">Continue to Checkout</Link>
            <Link className="cart-continue-shopping" to="/category/men">Continue shopping <span aria-hidden="true">→</span></Link>
          </aside>
        </div>
      )}
    </main>
  )
}

export default CartPage
