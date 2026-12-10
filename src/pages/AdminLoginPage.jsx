import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../supabaseClient.js'

function AdminLoginPage() {
  const navigate = useNavigate()
  const formRef = useRef(null)

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [creatingAccount, setCreatingAccount] = useState(false)
  const [selectedRole, setSelectedRole] = useState(() => (
    sessionStorage.getItem('spy-login-role-after-sign-out') === 'admin'
      ? 'admin'
      : 'customer'
  ))
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  function clearFormState() {
    formRef.current?.reset()
    setEmail('')
    setPassword('')
    setError('')
    setMessage('')
    setLoading(false)
  }

  useEffect(() => {
    function clearAfterSignOut() {
      if (sessionStorage.getItem('spy-clear-login-after-sign-out') !== 'true') return

      sessionStorage.removeItem('spy-clear-login-after-sign-out')
      const roleAfterSignOut = sessionStorage.getItem('spy-login-role-after-sign-out')
      sessionStorage.removeItem('spy-login-role-after-sign-out')
      setSelectedRole(roleAfterSignOut === 'admin' ? 'admin' : 'customer')
      formRef.current?.reset()
      setEmail('')
      setPassword('')
      setError('')
      setMessage('')
      setLoading(false)
    }

    clearAfterSignOut()
    window.addEventListener('spy-auth-signed-out', clearAfterSignOut)
    window.addEventListener('pageshow', clearAfterSignOut)

    return () => {
      window.removeEventListener('spy-auth-signed-out', clearAfterSignOut)
      window.removeEventListener('pageshow', clearAfterSignOut)
    }
  }, [])

  async function handleSubmit(event) {
    event.preventDefault()

    const roleForRequest = selectedRole
    const isCreatingAccount = creatingAccount

    setLoading(true)
    setError('')
    setMessage('')

    try {
      const { data, error: authError } = isCreatingAccount
        ? await supabase.auth.signUp({
          email,
          password,
          options: { data: { account_role: 'customer' } },
        })
        : await supabase.auth.signInWithPassword({
          email,
          password,
        })

      if (authError) {
        const errorMessage = authError.message.toLowerCase()

        if (isCreatingAccount && errorMessage.includes('signups not allowed')) {
          setError('New customer accounts are disabled for this store. Ask the store owner to enable sign-ups in Supabase Authentication settings.')
        } else if (errorMessage.includes('email rate limit exceeded')) {
          setError('Too many confirmation emails were requested. Check your inbox and spam folder, or wait before trying again. The store owner can configure custom SMTP in Supabase for reliable email delivery.')
        } else {
          setError(authError.message)
        }
        return
      }

      if (data.session) {
        if (!isCreatingAccount && roleForRequest === 'admin') {
          const { data: isAdmin, error: adminError } = await supabase.rpc('is_store_admin')

          if (adminError || isAdmin !== true) {
            await supabase.auth.signOut()
            sessionStorage.removeItem('spy-auth-role')
            setError('This account is not authorized as an admin.')
            return
          }
        }

        sessionStorage.setItem('spy-auth-role', roleForRequest)

        if (!isCreatingAccount && roleForRequest === 'admin') {
          navigate('/admin/listings', { replace: true })
        } else {
          navigate('/', { replace: true })
        }
      } else if (isCreatingAccount) {
        sessionStorage.setItem('spy-auth-role', 'customer')
        setMessage('Check your email to confirm your account, then sign in.')
      }
    } catch (requestError) {
      setError(requestError instanceof Error
        ? requestError.message
        : 'Something went wrong. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  function switchRole(role) {
    if (loading || creatingAccount || role === selectedRole) return

    setSelectedRole(role)
    clearFormState()
  }

  function toggleAccountCreation() {
    if (loading) return

    setCreatingAccount((current) => !current)
    setSelectedRole('customer')
    clearFormState()
  }

  return (
    <main className="admin-login-page">
      <div className="admin-login-card">
        <p className="detail-eyebrow">SPY FASHIONS</p>

        <h1>
          {creatingAccount
            ? 'Create your account'
            : selectedRole === 'admin' ? 'Admin sign in' : 'Customer sign in'}
        </h1>

        <p>
          {creatingAccount
            ? 'Create a customer account.'
            : selectedRole === 'admin'
              ? 'Sign in to manage the store.'
              : 'Sign in to shop.'}
        </p>

        <form ref={formRef} autoComplete="off" onSubmit={handleSubmit}>
          {!creatingAccount && (
            <fieldset className="account-role-selector" disabled={loading}>
              <legend>Sign in as</legend>
              <button
                type="button"
                className={selectedRole === 'customer' ? 'is-active' : ''}
                aria-pressed={selectedRole === 'customer'}
                onClick={() => switchRole('customer')}
              >
                Customer
              </button>
              <button
                type="button"
                className={selectedRole === 'admin' ? 'is-active' : ''}
                aria-pressed={selectedRole === 'admin'}
                onClick={() => switchRole('admin')}
              >
                Admin
              </button>
            </fieldset>
          )}

          <label htmlFor="account-email">
            Email
          </label>

          <input
            id="account-email"
            type="email"
            autoComplete="off"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@example.com"
            required
          />

          <label htmlFor="account-password">
            Password
          </label>

          <input
            id="account-password"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="At least 6 characters"
            minLength={6}
            required
          />

          {error && (
            <p className="admin-login-error" role="alert">
              {error}
            </p>
          )}

          {message && (
            <p className="admin-login-message" role="status">
              {message}
            </p>
          )}

          <button
            type="submit"
            className="primary-button"
            disabled={loading}
          >
            {loading
              ? creatingAccount ? 'Creating account...' : 'Signing in...'
              : creatingAccount ? 'Create account' : 'Sign in'}
          </button>
        </form>

        {(creatingAccount || selectedRole === 'customer') && (
          <button
            className="auth-mode-toggle"
            type="button"
            disabled={loading}
            onClick={toggleAccountCreation}
          >
            {creatingAccount
              ? 'Already have an account? Sign in'
              : 'New customer? Create an account'}
          </button>
        )}
      </div>
    </main>
  )
}

export default AdminLoginPage
