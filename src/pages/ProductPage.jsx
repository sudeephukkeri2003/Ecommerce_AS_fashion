import { Link, useParams } from 'react-router-dom'
import ProductDetails from '../components/ProductDetails.jsx'

function ProductPage({ products, onAddToCart, wishlist, onToggleWishlist, productsLoading }) {
  const { productId } = useParams()
  const product = products.find((item) => String(item.id) === productId)

  if (!product && productsLoading) return <main className="empty-state"><p>Loading product…</p></main>
  if (!product) return <main className="empty-state"><h1>Product not found</h1><Link to="/">Back to home</Link></main>

  return <ProductDetails key={product.id} product={product} onAddToCart={onAddToCart} isWishlisted={wishlist.includes(product.id)} onToggleWishlist={onToggleWishlist} />
}

export default ProductPage
