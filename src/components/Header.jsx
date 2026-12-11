import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { categories } from '../data/products.js'
import { supabase } from '../supabaseClient.js'

function Header({ cartCount, wishlistCount }) {
  const [search, setSearch] = useState('')
  const [menuOpen, setMenuOpen] = useState(false)
  const [isSignedIn, setIsSignedIn] = useState(null)
  const [isAdmin, setIsAdmin] = useState(false)
  const navigate = useNavigate()

  useEffect(() => {
    let active = true

    async function checkAdmin(session) {
      if (!session) {
        if (active) {
          setIsSignedIn(false)
          setIsAdmin(false)
        }
        return
      }

      if (active) setIsSignedIn(true)

      const { data, error } = await supabase.rpc('is_store_admin')
      const selectedRole = sessionStorage.getItem('spy-auth-role')
      if (active) {
        setIsAdmin(
          !error &&
          data === true &&
          (selectedRole === null || selectedRole === 'admin')
        )
      }
    }

    supabase.auth.getSession().then(({ data }) => checkAdmin(data.session))

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      checkAdmin(session)
    })

    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [])

  function handleSearch(event) {
    event.preventDefault()

    const query = search.trim()

    if (!query) return

    setMenuOpen(false)
    navigate(`/category/all?search=${encodeURIComponent(query)}`)
  }

  function closeMenu() {
    setMenuOpen(false)
  }

  async function handleSignOut() {
    const loginRoleAfterSignOut = sessionStorage.getItem('spy-auth-role') === 'admin'
      ? 'admin'
      : 'customer'

    await supabase.auth.signOut()
    sessionStorage.removeItem('spy-auth-role')
    sessionStorage.setItem('spy-login-role-after-sign-out', loginRoleAfterSignOut)
    sessionStorage.setItem('spy-clear-login-after-sign-out', 'true')
    window.dispatchEvent(new Event('spy-auth-signed-out'))
    navigate('/login', { replace: true })
  }

  return (
    <header className="store-header">
      <div className="store-header-main">
        <Link className="brand-lockup" to="/" aria-label="SPY FASHIONS home">
          <span className="brand-monogram" aria-hidden="true">S</span>
          <span className="brand-wordmark"><strong>SPY</strong><span>FASHIONS</span></span>
        </Link>

        <form className="store-search" onSubmit={handleSearch} role="search">
          <input
            type="search"
            placeholder="Search for styles, brands and more"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            aria-label="Search products"
          />
          <button type="submit" aria-label="Search products">
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 4.5 4.5" /></svg>
          </button>
        </form>

        <div className="store-header-actions">
          {isSignedIn ? (
            <Link className="store-action account-action" to="/orders" onClick={closeMenu}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="3.4" /><path d="M5 20c.8-3.3 3.2-5 7-5s6.2 1.7 7 5" /></svg>
              <span className="store-action-copy"><small>Welcome back</small><strong>My orders</strong></span>
            </Link>
          ) : (
            <Link className="store-action account-action" to="/login" onClick={closeMenu}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="3.4" /><path d="M5 20c.8-3.3 3.2-5 7-5s6.2 1.7 7 5" /></svg>
              <span className="store-action-copy"><small>Hello, sign in</small><strong>Account</strong></span>
            </Link>
          )}

          <Link className="store-action compact-action" to="/wishlist" onClick={closeMenu} aria-label={`Wishlist, ${wishlistCount} items`}>
            <span className="store-action-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.4 8.7c0 4.2-8.4 10-8.4 10s-8.4-5.8-8.4-10a4.4 4.4 0 0 1 8.4-1.8 4.4 4.4 0 0 1 8.4 1.8Z" /></svg><small className="action-badge">{wishlistCount}</small></span>
            <span className="compact-action-label">Wishlist</span>
          </Link>

          <Link className="store-action compact-action" to="/cart" onClick={closeMenu} aria-label={`Shopping bag, ${cartCount} items`}>
            <span className="store-action-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h16l-1.3 12H5.3L4 8Z" /><path d="M9 9V6a3 3 0 0 1 6 0v3" /></svg><small className="action-badge">{cartCount}</small></span>
            <span className="compact-action-label">Bag</span>
          </Link>

          {isAdmin && (
            <Link className="seller-desk-button" to="/admin/listings" onClick={closeMenu}>
              Seller desk
            </Link>
          )}

          {isSignedIn && (
            <button className="store-sign-out" type="button" onClick={handleSignOut}>
              Sign out
            </button>
          )}

          <button
            className={`store-menu-button${menuOpen ? ' is-open' : ''}`}
            type="button"
            onClick={() => setMenuOpen((open) => !open)}
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={menuOpen}
          >
            <span /><span /><span />
          </button>
        </div>
      </div>

      <nav className={`store-category-nav${menuOpen ? ' is-open' : ''}`} aria-label="Shop categories">
        <div className="store-category-nav-inner">
          <Link className="shop-all-link" to="/category/all" onClick={closeMenu}>Shop all</Link>
          {categories.map((category) => (
            <Link key={category.slug} to={`/category/${category.slug}`} onClick={closeMenu}>
              {category.name}
            </Link>
          ))}
          <span className="category-nav-spacer" />
          <Link to="/about" onClick={closeMenu}>Our story</Link>
          <Link to="/contact" onClick={closeMenu}>Contact</Link>
          {isSignedIn && <Link className="nav-mobile-account" to="/orders" onClick={closeMenu}>My orders</Link>}
          {isAdmin && <Link className="nav-mobile-account" to="/admin/listings" onClick={closeMenu}>Seller desk</Link>}
          {isSignedIn && <button className="nav-mobile-account nav-mobile-sign-out" type="button" onClick={handleSignOut}>Sign out</button>}
        </div>
      </nav>
    </header>
  )
}

export default Header
