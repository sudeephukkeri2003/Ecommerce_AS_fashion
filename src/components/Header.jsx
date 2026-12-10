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
    <header className="header">
      <Link className="logo" to="/" aria-label="SPY FASHIONS home">
        SPY<span>FASHIONS</span>
      </Link>

      <button
        className={`menu-toggle${menuOpen ? ' is-open' : ''}`}
        type="button"
        onClick={() => setMenuOpen((open) => !open)}
        aria-label={menuOpen ? 'Close menu' : 'Open menu'}
        aria-expanded={menuOpen}
      >
        <span />
        <span />
        <span />
      </button>

      <nav
        className={`nav${menuOpen ? ' is-open' : ''}`}
        aria-label="Main navigation"
      >
        {categories.map((category) => (
          <Link
            key={category.slug}
            to={`/category/${category.slug}`}
            onClick={closeMenu}
          >
            {category.name}
          </Link>
        ))}
        {isSignedIn === false && (
          <Link className="header-account-link" to="/login" onClick={closeMenu}>
            Sign in / Sign up
          </Link>
        )}
      </nav>
      <Link to="/contact" onClick={closeMenu}>
  Contact
</Link>
<Link to="/about" onClick={closeMenu}>
  About
</Link>

      <div className="header-icons">
        <form className="search-form" onSubmit={handleSearch}>
          <input
            type="search"
            placeholder="Search products..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            aria-label="Search products"
          />

          <button type="submit" aria-label="Search">
            🔍
          </button>
        </form>

        <Link
          className="header-wishlist"
          to="/wishlist"
          aria-label={`${wishlistCount} wishlist items`}
        >
          ♡ <small>{wishlistCount}</small>
        </Link>

        <Link
          className="cart-link"
          to="/cart"
          aria-label={`Shopping bag with ${cartCount} items`}
        >
          <span aria-hidden="true">♧</span>
          <small>{cartCount}</small>
        </Link>

        {isAdmin && (
          <Link
            className="header-listings-link"
            to="/admin/listings"
            onClick={closeMenu}
          >
            Admin / Listings
          </Link>
        )}

        {isSignedIn && (
          <button className="header-sign-out" type="button" onClick={handleSignOut}>
            Sign out
          </button>
        )}
      </div>
    </header>
  )
}

export default Header
