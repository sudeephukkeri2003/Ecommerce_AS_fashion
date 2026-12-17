import { Link } from 'react-router-dom'
import { categories } from '../data/products.js'

const categoryIcons = {
  men: <><circle cx="12" cy="7" r="3.5" /><path d="M5 21v-1.5a7 7 0 0 1 14 0V21" /></>,
  women: <><path d="M12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6 5.6 18.4" /><circle cx="12" cy="12" r="3" /></>,
  kids: <><circle cx="12" cy="12" r="8.5" /><path d="M9 10h.01M15 10h.01M9 15c1.7 1.7 4.3 1.7 6 0" /></>,
  watches: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7v5l3.5 2M9 2.5h6M9 21.5h6" /></>,
  bags: <><path d="M4 8h16l-1 12H5L4 8Z" /><path d="M9 8V6a3 3 0 0 1 6 0v2" /></>,
  footwear: <><path d="M3 15c3.2 0 5.5-1 7-4l2 2c1.4 1.4 3.6 2 6 2 1.7 0 3 .8 3 2v3H4a2 2 0 0 1-2-2v-1c0-1.1.4-2 1-2Z" /><path d="m12 14 2-1M10.5 15.5l2-1" /></>,
}

function Footer() {
  return (
    <>
      <footer className="footer">
        <div className="footer-brand">
          <Link className="footer-logo" to="/" aria-label="SPY FASHIONS home">
            <span>SPY</span> FASHIONS
          </Link>
          <p>Modern essentials, considered details. Find your next favourite at SPY FASHIONS.</p>
        </div>
        <div className="footer-column">
          <h4>SHOP</h4>
          {categories.map((category) => (
            <Link className="footer-category-link" key={category.slug} to={`/category/${category.slug}`}>
              <svg viewBox="0 0 24 24" aria-hidden="true">{categoryIcons[category.slug]}</svg>
              <span>{category.name}</span>
              <b aria-hidden="true">→</b>
            </Link>
          ))}
        </div>
        <div className="footer-column">
          <h4>HELP</h4>
          <Link className="footer-icon-link" to="/contact">
            <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m4 7 8 6 8-6" /></svg>
            Contact Us
          </Link>
          <Link to="/contact">Shipping &amp; Returns</Link>
          <Link to="/contact">FAQs</Link>
        </div>
        <div className="footer-column">
          <h4>FOLLOW</h4>
          <a className="footer-icon-link" href="https://instagram.com">
            <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle className="footer-icon-dot" cx="17.5" cy="6.5" r="1" /></svg>
            Instagram
          </a>
          <a className="footer-icon-link" href="https://pinterest.com">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12.2 3.2c-4.7 0-7.1 3.4-7.1 6.3 0 1.7.6 3.2 2 3.8.2.1.5 0 .6-.3l.2-.9c.1-.3.1-.4-.2-.7-.4-.5-.7-1.1-.7-2.1 0-2.7 2-5.1 5.3-5.1 2.9 0 4.5 1.8 4.5 4.1 0 3.1-1.4 5.7-3.5 5.7-1.2 0-2.1-1-1.8-2.2.3-1.5 1-3.1 1-4.2 0-1-.5-1.8-1.6-1.8-1.3 0-2.3 1.3-2.3 3 0 1.1.4 1.9.4 1.9l-1.5 6.3c-.4 1.8-.1 4 .1 4.2.1.1.2.1.3 0 .1-.2 1.7-2 2.2-3.7l.8-3.1c.4.8 1.6 1.5 2.8 1.5 3.7 0 6.2-3.4 6.2-7.9 0-3.4-2.9-6.6-7.7-6.6Z" /></svg>
            Pinterest
          </a>
        </div>
      </footer>
      <div className="copyright">© 2026 SPY FASHIONS. All rights reserved.</div>
    </>
  )
}

export default Footer
