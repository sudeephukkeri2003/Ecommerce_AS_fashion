import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { previewSearch } from './previewSearch.js'
import './preview.css'

function Preview() {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [messages, setMessages] = useState([])
  const timer = useRef(null)
  const log = useRef(null)

  useEffect(() => {
    timer.current = setTimeout(() => setOpen(true), 30000)
    return () => clearTimeout(timer.current)
  }, [])

  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight
  }, [messages, open])

  function toggle() {
    clearTimeout(timer.current)
    setOpen(current => !current)
  }

  function start(event) {
    event.preventDefault()
    setName(event.currentTarget.elements.firstName.value.trim())
  }

  function send(event) {
    event.preventDefault()
    const message = event.currentTarget.elements.message.value.trim()
    if (!message) return
    setMessages(current => [...current, { message, products: previewSearch(message) }])
    event.currentTarget.reset()
  }

  return (
    <main>
      <h1>Spy Fashions</h1>
      <p>Offline preview · Sample products and prices</p>
      {open && (
        <section aria-label="Shopping assistant">
          <header>
            <strong>Shopping assistant</strong>
            <button onClick={toggle} aria-label="Close chat">×</button>
          </header>
          {!name ? (
            <form onSubmit={start}>
              <h2>What should I call you?</h2>
              <label>First name
                <input name="firstName" required pattern=".*\S.*" maxLength={40} placeholder="Use a sample name" />
              </label>
              <button>Start chat</button>
            </form>
          ) : (
            <>
              <div role="log" ref={log}>
                <p>Hi {name}! Try asking about shirts or jackets.</p>
                {messages.map(({ message, products }, index) => (
                  <div key={index}>
                    <p className="customer">{message}</p>
                    {products.length ? products.map(product => (
                      <article key={product.name}>
                        <strong>{product.name}</strong>
                        <span>₹{product.price.toLocaleString('en-IN')} · {product.quantity ? product.quantity + ' available' : 'Out of stock'}</span>
                      </article>
                    )) : <p>Try “cotton shirt” or “denim jacket” from the sample catalog.</p>}
                  </div>
                ))}
              </div>
              <form onSubmit={send} className="composer">
                <input name="message" aria-label="Message" placeholder="Ask about a product" required maxLength={1000} />
                <button>Send</button>
              </form>
            </>
          )}
        </section>
      )}
      <button className="launcher" onClick={toggle} aria-expanded={open}>
        {open ? 'Close chat' : 'Chat with a stylist'}
      </button>
    </main>
  )
}

createRoot(document.getElementById('root')).render(<Preview />)
