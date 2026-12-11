import { Link } from 'react-router-dom'
import { categories } from '../data/products.js'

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
          {categories.map((category) => <Link key={category.slug} to={`/category/${category.slug}`}>{category.name}</Link>)}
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
