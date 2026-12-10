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
                    {item.selectedSize && <p>Size: {item.selectedSize}</p>}
                    {item.selectedColor && <p>Color: {item.selectedColor}</p>}
                    <div className="cart-quantity">
                      <button type="button" aria-label={`Decrease ${item.name} quantity`} onClick={() => changeQuantity(item, -1)}>−</button>
                      <span>{item.quantity}</span>
                      <button type="button" aria-label={`Increase ${item.name} quantity`} onClick={() => changeQuantity(item, 1)} disabled={item.quantity >= stock}>+</button>
                    </div>
                    <strong>{formatPrice(item.price * item.quantity)}</strong>
                  </div>
                  <button type="button" onClick={() => removeItem(item)}>Remove</button>
                </article>
              )
            })}
          </div>
          <aside className="cart-summary">
            <p>Subtotal <strong>{formatPrice(subtotal)}</strong></p>
            <small>Shipping and taxes calculated at checkout.</small>
            <Link to="/checkout" className="detail-add-button">Continue to Checkout</Link>
            <Link to="/category/men">Continue shopping</Link>
          </aside>
        </div>
      )}
    </main>
  )
}

export default CartPage
