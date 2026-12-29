import { useEffect, useLayoutEffect, useState } from 'react'
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import './App.css'

import ShoppingChat from './chat/ShoppingChat.jsx'
import Footer from './components/Footer.jsx'
import Header from './components/Header.jsx'

import CartPage from './pages/CartPage.jsx'
import CheckoutPage from './pages/CheckoutPage.jsx'
import PaymentPage from './pages/PaymentPage.jsx'
import CategoryPage from './pages/CategoryPage.jsx'
import HomePage from './pages/HomePage.jsx'
import ProductPage from './pages/ProductPage.jsx'
import WishlistPage from './pages/WishlistPage.jsx'
import ContactPage from './pages/ContactPage.jsx'
import AboutPage from './pages/AboutPage.jsx'
import OrdersPage from './pages/OrdersPage.jsx'
import AdminPage from './pages/AdminPage.jsx'
import AdminLoginPage from './pages/AdminLoginPage.jsx'
import AdminListingsPage from './pages/AdminListingsPage.jsx'

import { supabase } from './supabaseClient.js'
import { toCatalogProduct } from './data/productCatalog.js'
import { observeOrderOwner } from './data/orderHistory.js'

// 🔐 ADMIN SECURITY CHECK
function AdminGuard({ children }) {
  const [access, setAccess] = useState('checking')

  useEffect(() => {
    let active = true

    async function checkAdmin(session) {
      if (!session) {
        if (active) setAccess('signed-out')
        return
      }

      const { data, error } = await supabase.rpc('is_store_admin')

      if (!active) return

      if (error) {
        console.error('Admin verification failed:', error)
        setAccess('denied')
        return
      }

      if (data === true) {
        setAccess('authorized')
      } else {
        setAccess('denied')
      }
    }

    supabase.auth.getSession().then(({ data }) => {
      checkAdmin(data.session)
    })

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

  if (access === 'checking') {
    return (
      <div className="admin-access-message">
        Checking admin access...
      </div>
    )
  }

  if (access === 'signed-out') {
    return <Navigate to="/login" replace />
  }

  if (access === 'denied') {
    return (
      <main className="admin-access-page">
        <section className="admin-access-card">
          <p className="detail-eyebrow">SPY FASHIONS</p>
          <h1>Admin access required</h1>
          <p>This account is signed in but is not authorized for product management.</p>
          <Link className="primary-button" to="/">Return to store</Link>
        </section>
      </main>
    )
  }

  return children
}

// MAIN WEBSITE
function AppContent() {
  const [orderOwner, setOrderOwner] = useState()
  useEffect(() => observeOrderOwner(supabase.auth, setOrderOwner), [])
  const { pathname } = useLocation()
  const [products, setProducts] = useState([])
  const [productsLoading, setProductsLoading] = useState(true)
  const [productsError, setProductsError] = useState('')
  const [cartItems, setCartItems] = useState(() => {
    const savedCart = localStorage.getItem('as-fashion-cart')
    return savedCart ? JSON.parse(savedCart) : []
  })

  const [wishlist, setWishlist] = useState(() => {
    const savedWishlist = localStorage.getItem('as-fashion-wishlist')
    return savedWishlist ? JSON.parse(savedWishlist) : []
  })

  useLayoutEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
  }, [pathname])

  useEffect(() => {
    localStorage.setItem('as-fashion-cart', JSON.stringify(cartItems))
  }, [cartItems])

  useEffect(() => {
    localStorage.setItem('as-fashion-wishlist', JSON.stringify(wishlist))
  }, [wishlist])

  useEffect(() => {
    let active = true

    async function loadListings() {
      const { data, error } = await supabase
        .from('products')
        .select('*')
        .eq('status', 'active')
        .eq('available', true)
        .order('created_at', { ascending: false })

      if (!active) return

      if (error) {
        console.error('Could not load storefront products:', error)
        setProductsError('Products could not be loaded. Please try again later.')
      } else {
        setProducts((data || []).map(toCatalogProduct))
      }

      setProductsLoading(false)
    }

    loadListings()

    return () => {
      active = false
    }
  }, [])

  function updateCatalogProduct(product) {
    setProducts((current) => {
      if (product.status !== 'active' || !product.available) {
        return current.filter((item) => item.id !== product.id)
      }

      const exists = current.some((item) => item.id === product.id)
      const updated = toCatalogProduct(product)
      return exists
        ? current.map((item) => item.id === product.id ? updated : item)
        : [updated, ...current]
    })
  }

  function removeCatalogProduct(productId) {
    setProducts((current) => current.filter((product) => product.id !== productId))
  }

  function addToCart(product, quantity = 1) {
    const stock = Number(product.selectedVariantStock ?? product.stockQuantity)
    if (
      product.status !== 'active' ||
      product.available === false ||
      stock <= 0
    ) return

    setCartItems((items) => {
      const existing = items.find(
        (item) =>
          item.id === product.id &&
          item.selectedSize === product.selectedSize &&
          item.selectedColor === product.selectedColor &&
          item.selectedVariantId === product.selectedVariantId
      )

      if (existing) {
        return items.map((item) =>
          item.id === product.id &&
          item.selectedSize === product.selectedSize &&
          item.selectedColor === product.selectedColor &&
          item.selectedVariantId === product.selectedVariantId
            ? {
                ...item,
                quantity: Math.min(
                  Number(product.selectedVariantStock ?? product.stockQuantity),
                  item.quantity + quantity
                ),
              }
            : item
        )
      }

      return [...items, { ...product, quantity: Math.min(stock, quantity) }]
    })
  }

  function toggleWishlist(product) {
    setWishlist((items) =>
      items.includes(product.id)
        ? items.filter((id) => id !== product.id)
        : [...items, product.id]
    )
  }

  return (
    <div className="app">
      <div className="announcement">
        <span className="announcement-copy">
          <strong>THE SPY STYLE EDIT</strong>
          <span>Complimentary shipping on orders above ₹999</span>
        </span>
        <Link className="announcement-cta" to="/category/all">
          Explore new arrivals <span aria-hidden="true">→</span>
        </Link>
      </div>

      <Header
        cartCount={cartItems.reduce(
          (count, item) => count + item.quantity,
          0
        )}
        wishlistCount={wishlist.length}
      />

      {productsError && (
        <p className="storefront-error" role="alert">{productsError}</p>
      )}

      <Routes>
        <Route
          path="/"
          element={
            <HomePage
              products={products}
              onAddToCart={addToCart}
              wishlist={wishlist}
              onToggleWishlist={toggleWishlist}
              productsLoading={productsLoading}
            />
          }
        />

        <Route
          path="/category/:category"
          element={
            <CategoryPage
              products={products}
              onAddToCart={addToCart}
              wishlist={wishlist}
              onToggleWishlist={toggleWishlist}
              productsLoading={productsLoading}
            />
          }
        />

        <Route
          path="/product/:productId"
          element={
            <ProductPage
              products={products}
              onAddToCart={addToCart}
              wishlist={wishlist}
              onToggleWishlist={toggleWishlist}
              productsLoading={productsLoading}
            />
          }
        />

        <Route
          path="/cart"
          element={
            <CartPage
              items={cartItems}
              setCartItems={setCartItems}
            />
          }
        />

        <Route
          path="/wishlist"
          element={
            <WishlistPage
              products={products}
              wishlist={wishlist}
              onToggleWishlist={toggleWishlist}
              onAddToCart={addToCart}
            />
          }
        />

        <Route path="/contact" element={<ContactPage />} />

        <Route path="/about" element={<AboutPage />} />

        <Route path="/orders" element={<OrdersPage key={String(orderOwner)} owner={orderOwner} />} />

        {/* 🔐 ADMIN ROUTE */}
        <Route
          path="/admin"
          element={
            <AdminGuard>
              <AdminPage />
            </AdminGuard>
          }
        />

        <Route
          path="/admin/listings"
          element={
            <AdminGuard>
              <AdminListingsPage
                onProductChanged={updateCatalogProduct}
                onProductDeleted={removeCatalogProduct}
              />
            </AdminGuard>
          }
        />

        <Route path="/login" element={<AdminLoginPage />} />

        <Route path="/admin-login" element={<Navigate to="/login" replace />} />

        <Route
          path="/checkout"
          element={
            <CheckoutPage
              items={cartItems}
            />
          }
        />

        <Route
          path="/payment"
          element={<PaymentPage key={String(orderOwner)} owner={orderOwner} items={cartItems} setCartItems={setCartItems} />}
        />

        <Route
          path="*"
          element={
            <HomePage
              products={products}
              onAddToCart={addToCart}
              wishlist={wishlist}
              onToggleWishlist={toggleWishlist}
              productsLoading={productsLoading}
            />
          }
        />
      </Routes>

      <Footer />
      <ShoppingChat cart={{ items: cartItems, addToCart, products }} />
    </div>
  )
}

// APP
function App() {
  return (
    <BrowserRouter>
      <AppContent />
    </BrowserRouter>
  )
}

export default App
