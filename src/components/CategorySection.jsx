import { Link } from 'react-router-dom'
import { categories } from '../data/products.js'

const categoryFallbackImages = {
  men: '/images/men-category.png',
  women: 'https://images.unsplash.com/photo-1483985988355-763728e1935b?auto=format&fit=crop&w=1200&q=85',
  kids: 'https://images.unsplash.com/photo-1503919005314-30d93d07d823?auto=format&fit=crop&w=1200&q=85',
  watches: 'https://images.unsplash.com/photo-1524805444758-089113d48a6d?auto=format&fit=crop&w=1200&q=85',
  bags: 'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?auto=format&fit=crop&w=1200&q=85',
  footwear: 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=1200&q=85',
}

function CategorySection() {
  return (
    <section className="section category-section">
      <div className="section-heading category-section-heading">
        <p><span aria-hidden="true">✦</span> EXPLORE <span aria-hidden="true">✦</span></p>
        <h2>Shop By <em>Category</em></h2>
        <div className="category-heading-rule"><span>FIND YOUR STYLE</span></div>
      </div>
      <div className="category-grid">
        {categories.map((category) => {
          const image = categoryFallbackImages[category.slug]
          return (
            <Link className={`category-card category-${category.slug}`} key={category.slug} to={`/category/${category.slug}`} style={{ '--category-image': `url("${image}")` }}>
              <div>
                <p>{category.number}</p>
                <h3>{category.name}</h3>
                <span>Explore Collection <b aria-hidden="true">→</b></span>
              </div>
            </Link>
          )
        })}
      </div>
    </section>
  )
}

export default CategorySection
