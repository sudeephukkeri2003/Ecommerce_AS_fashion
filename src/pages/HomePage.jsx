import { Link } from 'react-router-dom'
import CategorySection from '../components/CategorySection.jsx'
import ProductGrid from '../components/ProductGrid.jsx'
import { categories } from '../data/products.js'

function HomePage({ products, onAddToCart, wishlist, onToggleWishlist, productsLoading }) {
  return (
    <main>
      <section className="hero">
        <div className="hero-content">
          <p className="hero-small">NEW SEASON 2026</p>
          <h1>YOUR STYLE.<br />YOUR STORY.</h1>
          <p className="hero-description">Discover modern fashion made for every moment. Explore the latest styles for men, women and kids.</p>
          <Link className="shop-button" to="/category/women">SHOP NOW <span aria-hidden="true">→</span></Link>
        </div>
      </section>
      <CategorySection products={products} />
      <section className="section products-section">
        <div className="section-heading trending-heading">
          <p><span aria-hidden="true">✦</span> DISCOVER <span aria-hidden="true">✦</span></p>
          <h2>Trending <span>Now</span></h2>
          <div className="trending-heading-rule"><span>THE EDIT</span></div>
        </div>
        {productsLoading ? (
          <p className="catalog-empty">Loading the latest collection…</p>
        ) : (
          <div className="trending-category-list">
            {categories.map((category) => {
              const categoryProducts = products.filter((product) =>
                String(product.category || '').trim().toLowerCase() === category.slug
              ).slice(0, 5)

              return (
                <section className={`trending-category trending-category-${category.slug}`} key={category.slug}>
                  <div className="trending-category-heading">
                    <div>
                      <p className="detail-eyebrow">TRENDING COLLECTION · {category.number}</p>
                      <h3>{category.name}</h3>
                    </div>
                    <Link to={`/category/${category.slug}`}>SHOP {category.name.toUpperCase()} <span aria-hidden="true">→</span></Link>
                  </div>
                  {categoryProducts.length ? (
                    <ProductGrid products={categoryProducts} onAddToCart={onAddToCart} wishlist={wishlist} onToggleWishlist={onToggleWishlist} />
                  ) : (
                    <p className="trending-category-empty">New {category.name.toLowerCase()} styles are coming soon.</p>
                  )}
                </section>
              )
            })}
          </div>
        )}
      </section>
      <section className="promo">
        <div>
          <p>SPY FASHIONS COLLECTION</p>
          <h2>Fashion that feels like you.</h2>
          <Link className="light-button" to="/category/women">EXPLORE NOW <span aria-hidden="true">→</span></Link>
        </div>
      </section>
    </main>
  )
}

export default HomePage
