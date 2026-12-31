import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { supabase } from '../supabaseClient.js'
import ChatProductCards from './ChatProductCards.jsx'
import ProductComparison from './ProductComparison.jsx'
import StockRequest from './StockRequest.jsx'
import PreferencePanel from './PreferencePanel.jsx'
import Enquiry from './Enquiry.jsx'
import OrderTracking from './OrderTracking.jsx'
import { CartAddition, CartSummary } from './CartAssistance.jsx'
import { cartIntent } from './cartAssist.js'
import { supportGuide } from './supportGuide.js'
import './ShoppingChat.css'

const chatEnabled = import.meta.env.SHOP_ASSISTANT_ROLLOUT ||
  /^http:\/\/(?:127\.0\.0\.1|localhost):(?:54321|57721)\/?$/.test(import.meta.env.VITE_SUPABASE_URL)

function greeting(firstName) {
  const name = firstName?.trim()
  return (name ? 'Hi ' + name : 'Hi') + '! Welcome to Spy Fashions. Looking for something today?'
}
const suggestions = [
  { text: 'Browse collections', icon: 'hanger' },
  { text: 'Find my size', icon: 'fit' },
  { text: 'Track an order', icon: 'bag' },
]
const clock = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })

function localGuide(text) {
  const support = supportGuide(text, false)
  if (support) return support
  if (/order|track|delivery/i.test(text)) {
    return { text: 'You can check delivery updates in My Orders.', link: '/orders', label: 'My Orders' }
  }
  if (/size|fit|measure/i.test(text)) {
    return { text: 'Try measuring a garment that fits you well while it lies flat. Compare its measurements with the size guide on the product page, if available.' }
  }
  if (/browse|collection|shop/i.test(text)) {
    return { text: 'Explore the collections and filter by category.', link: '/category/all', label: 'Shop all' }
  }
  return { text: 'Live chat is unavailable. You can still browse the store or use a quick suggestion below.', link: '/category/all', label: 'Browse collections' }
}

function StyleIcon({ kind }) {
  return (
    <svg width="26" height="26" viewBox="0 0 28 28" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {kind === 'mic' && <>
        <rect x="10" y="3" width="8" height="15" rx="4" />
        <path d="M6 13a8 8 0 0 0 16 0M14 21v4M10 25h8" />
      </>}
      {kind === 'exit' && <path d="M12 4H5v20h7M11 14h13m-6-6 6 6-6 6" />}
      {kind === 'send' && <path d="m4 13 20-9-9 20-3-8-8-3Zm8 3L24 4" />}
      {kind === 'hanger' && <>
        <path d="M10.8 7a3.2 3.2 0 1 1 4.7 2.8Q14 10.5 14 13M12 13h4l10 7q1.4 2.6-1.6 2.6H3.6Q.6 22.6 2 20Z" />
        <path fill="#d6a952" stroke="none" d="M22 2q.6 4 3.5 4.5Q22.6 7 22 11q-.6-4-3.5-4.5Q21.4 6 22 2" />
      </>}
      {kind === 'fit' && <>
        <ellipse cx="17" cy="9" rx="8" ry="4" />
        <ellipse cx="17" cy="9" rx="3" ry="1.2" fill="currentColor" stroke="none" />
        <path d="M9 9v4m8 0H3v10h14q8 0 8-4V9M7 13v4m4-4v2m4-2v4m4-4v2m4-3v4" />
      </>}
      {kind === 'bag' && <>
        <path d="M5 10h18l2 15H3ZM10 13V7a4 4 0 0 1 8 0v6" />
        <path fill="#dcad56" stroke="none" d="M14 14q.5 3.6 3.8 4.4Q14.5 19 14 23q-.5-4-3.8-4.6Q13.5 17.6 14 14" />
      </>}
      {kind === 'chat' && <>
        <path d="M6 21a11 11 0 1 1 5 3L4 26Z" />
        <path d="M9 14h.1m5 0h.1m5 0h.1" strokeWidth="2.7" />
      </>}
    </svg>
  )
}

function ShoppingBag() {
  return (
    <svg className="sf-art" viewBox="0 0 124 134" aria-hidden="true">
      <defs>
        <linearGradient id="sf-satin" x2="1" y2="1">
          <stop stopColor="#314e77" />
          <stop offset=".55" stopColor="#1c3354" />
          <stop offset="1" stopColor="#0c1b32" />
        </linearGradient>
        <path id="sf-glint" d="M0-10Q1-1 8 0Q1 1 0 10Q-1 1-8 0Q-1-1 0-10" />
      </defs>
      <path fill="#f9edd6" d="M12 44C37 10 67 2 96 17c29 14 29 48 13 78-20 38-62 42-89 19C2 99-4 66 12 44" />
      <g fill="none" stroke="#d3a14f" strokeWidth="2.6" strokeLinecap="round" transform="rotate(9 76 29)">
        <path d="M69 13a6 6 0 1 1 9 5q-2 1-2 6M71 25q5-3 10 0l29 19q5 5-1 6H41q-5-1 0-6Z" />
      </g>
      <g className="sf-swing">
        <g stroke="#d2ad6b" strokeWidth="1.1" strokeLinejoin="round">
          <path d="M33 56V41c0-22 21-22 21 0l1 18" fill="none" stroke="#132948" strokeWidth="2.5" />
          <path fill="#101f36" d="m30 51 10-4 44 6 6 54-17 8Z" />
          <path d="m80 54 1 46 9 7m-9-7-8 15" fill="none" />
          <path fill="url(#sf-satin)" d="m30 51 46 5-3 59-51-12Z" />
          <path d="M40 60V43c0-23 22-22 22 0v20" fill="none" stroke="#132948" strokeWidth="2.7" />
          <circle cx="40" cy="60" r="2" fill="#ebcd8d" />
          <circle cx="62" cy="63" r="2" fill="#ebcd8d" />
        </g>
        <use href="#sf-glint" x="50" y="83" fill="#f0cb83" />
      </g>
      <g className="sf-glints" fill="#d6a444">
        <use href="#sf-glint" x="28" y="27" />
        <use href="#sf-glint" x="105" y="79" />
        <use href="#sf-glint" transform="translate(14 56) scale(.43)" />
      </g>
    </svg>
  )
}

function Welcome({ online, start, minimize }) {
  const [fit, setFit] = useState(false)
  return (
    <div className="sf-welcome">
      <ShoppingBag />
      <h2>What’s your style? <span aria-hidden="true">✦</span></h2>
      <p><span>Explore collections, get fit tips or find your orders with our {online ? 'shopping assistant' : 'offline guide'}.</span></p>
      <div className="sf-shortcuts">
        <Link to="/category/all" onClick={minimize}><StyleIcon kind="hanger" />Collections</Link>
        <button aria-expanded={fit} onClick={() => setFit(!fit)}><StyleIcon kind="fit" />Fit tips</button>
        <Link to="/orders" onClick={minimize}><StyleIcon kind="bag" />Orders</Link>
        <button onClick={start}><StyleIcon kind="chat" />Chat</button>
        <div className="sf-note"><strong>Welcome!</strong>Find your perfect look</div>
      </div>
      {fit && <p className="sf-tip">{localGuide('fit').text}</p>}
      <button className="sf-primary" onClick={start}>
        <StyleIcon kind="chat" />Let’s Chat <span aria-hidden="true">→</span>
      </button>
    </div>
  )
}

function FashionIcons() {
  return (
    <svg className="sf-fashion" viewBox="0 0 144 108" aria-hidden="true" strokeLinejoin="round" strokeLinecap="round">
      <circle cx="74" cy="54" r="48" fill="#f7e6c4" />
      <g stroke="#c89c51" strokeWidth="2" fill="#192f50">
        <g transform="rotate(-12 54 43)">
          <g className="sf-swing">
            <path d="M43 16q11 7 22 0l19 10-8 16-7-4v33H39V38l-7 4-8-16Z" />
            <path d="M43 16q11 21 22 0M40 65h28M56 35h8v7l-4 2-4-2Z" fill="none" />
          </g>
        </g>
        <g transform="rotate(12 103 63)">
          <g className="sf-swing">
            <path d="M93 54V42a10 10 0 0 1 20 0v12" fill="none" stroke="#192f50" strokeWidth="4" />
            <path d="M83 49h40l5 38H78Z" fill="#fffaf0" />
            <path d="M103 56q1 10 10 12-9 2-10 12-1-10-10-12 9-2 10-12" stroke="none" />
          </g>
        </g>
      </g>
      <g className="sf-glints" fill="#d4a451">
        <defs><path id="sf-form-star" d="M0-11Q1-1 9 0 1 1 0 11-1 1-9 0-1-1 0-11" /></defs>
        <use href="#sf-form-star" x="16" y="55" />
        <use href="#sf-form-star" x="110" y="15" />
        <use href="#sf-form-star" x="62" y="90" />
      </g>
    </svg>
  )
}

function Details({ user, onStart }) {
  const [errors, setErrors] = useState({})
  const [values, setValues] = useState(() => ({
    firstName: user?.user_metadata?.first_name ?? '',
    phone: (user?.phone ?? '').replace(/^91(?=[6-9]\d{9}$)/, '+91'),
    email: user?.email ?? '',
  }))

  function validate(input) {
    const value = input.value.trim()
    if (input.name === 'firstName') {
      if (!value) return 'Enter your first name.'
      if (!/^\p{L}[\p{L}\p{M}]*(?:(?: +|['\u2019-])\p{L}[\p{L}\p{M}]*)*$/u.test(value)) {
        return 'Use letters and spaces, with hyphens or apostrophes between names.'
      }
    }
    if (input.name === 'phone') {
      if (!value) return 'Enter your mobile number.'
      if (!/^(?:\+91)?[6-9]\d{9}$/.test(input.value)) {
        return 'Enter 10 digits starting with 6, 7, 8 or 9. You can add +91 without spaces.'
      }
    }
    if (input.name === 'email' && value) {
      const [local, domain] = value.split('@')
      if (!input.validity.valid || !domain?.includes('.') || local.length > 64 ||
          local.startsWith('.') || local.endsWith('.') || value.includes('..') ||
          !/\.[a-z]{2,}$/i.test(domain)) {
        return 'Enter a complete email address, such as user@example.com.'
      }
    }
  }

  function edit(event) {
    const input = event.target
    const { name, value } = input
    let warning
    if (name === 'firstName' && /[^\p{L}\p{M} '\u2019-]/u.test(value)) {
      warning = 'Use letters, spaces, hyphens or apostrophes only.'
    }
    if (name === 'phone' && !/^(?:\d{0,10}|\+(?:9(?:1\d{0,10})?)?)$/.test(value)) {
      warning = 'Use digits only, with an optional +91 prefix and no spaces.'
    }
    if (!warning) setValues(current => ({ ...current, [name]: value }))
    const error = warning || (errors[name] && validate(input))
    setErrors(current => ({ ...current, [name]: error }))
  }

  function checkField(event) {
    const input = event.target
    if (!input.name) return
    const error = validate(input)
    setErrors(current => ({ ...current, [input.name]: error }))
  }

  function submit(event) {
    event.preventDefault()
    const form = event.currentTarget
    const invalid = {}
    for (const name of Object.keys(values)) {
      const error = validate(form.elements[name])
      if (error) invalid[name] = error
    }
    setErrors(invalid)
    const firstInvalid = Object.keys(invalid)[0]
    if (firstInvalid) {
      form.elements[firstInvalid].focus()
      return
    }
    const fields = new FormData(form)
    onStart({
      firstName: fields.get('firstName').trim(),
      phone: fields.get('phone'),
      email: fields.get('email').trim(),
    })
  }

  return (
    <form className="sf-details" noValidate onSubmit={submit} onBlur={checkField}>
      <div className="sf-details-intro">
        <div>
          <h2>Before we chat</h2>
          <p>These details stay in this tab until you end the chat or refresh.</p>
        </div>
        <FashionIcons />
      </div>
      <label>First name
        <input required name="firstName" autoComplete="given-name" maxLength={100}
          value={values.firstName} onChange={edit}
          aria-invalid={Boolean(errors.firstName)} aria-describedby={errors.firstName ? 'sf-name-error' : undefined} />
      </label>
      {errors.firstName && <p id="sf-name-error" role="alert">{errors.firstName}</p>}
      <label>Phone number
        <input required name="phone" type="tel" autoComplete="tel" maxLength={25}
          inputMode="tel" value={values.phone} onChange={edit}
          aria-invalid={Boolean(errors.phone)} aria-describedby={errors.phone ? 'sf-phone-error' : undefined} />
      </label>
      {errors.phone && <p id="sf-phone-error" role="alert">{errors.phone}</p>}
      <label>Email <span>(optional)</span>
        <input name="email" type="email" autoComplete="email" maxLength={254}
          value={values.email} onChange={edit}
          aria-invalid={Boolean(errors.email)} aria-describedby={errors.email ? 'sf-email-error' : undefined} />
      </label>
      {errors.email && <p id="sf-email-error" role="alert">{errors.email}</p>}
      <button className="sf-primary"><StyleIcon kind="chat" />Start chat <span aria-hidden="true">→</span></button>
    </form>
  )
}

async function requestReply(messages, conversationId, customerId, signal) {
  const { data: { session }, error: sessionError } = await supabase.auth.getSession()
  if (signal.aborted) return
  if (sessionError || !session?.access_token || session.user?.id !== customerId || session.user.is_anonymous) {
    console.warn('[shop-assistant] Missing or changed customer session; message not sent')
    return
  }
  const last = messages.at(-1)
  const history = messages.slice(1, -1).slice(-12).map(message =>
    message.preferenceEdited ? '[Earlier shopping context cleared]' : message.text.slice(0, 4000))
  // Pin this turn to the session checked above. The shared client supplies apikey.
  const { data, error, response } = await supabase.functions.invoke('shop-assistant', {
    headers: { Authorization: `Bearer ${session.access_token}` },
    body: { message: last.text, conversationId, context: { greeting: messages[0].text, history } },
    signal,
  })
  if (error || data?.conversationId !== conversationId || typeof data.reply !== 'string' || !data.reply.trim()) {
    if (!signal.aborted) {
      const status = response?.status ?? error?.context?.status
      const issue = !error ? 'Invalid reply' : status ? 'Request failed' : 'No response; check network and CORS'
      console.warn('[shop-assistant]', issue, status ?? '', new URL(import.meta.env.VITE_SUPABASE_URL).hostname)
    }
    return
  }
  return { text: data.reply, products: data.products, comparison: data.comparison, stock: data.stock,
    enquiry: data.enquiry, enquiries: data.enquiries, orders: data.orders }
}

function Conversation({ firstName, customerId, visible, onClose, onEnd, cart, canPersonalise }) {
  const signedIn = Boolean(customerId)
  const [conversationId] = useState(() => crypto.randomUUID())
  const [messages, setMessages] = useState(() => [{ text: greeting(firstName), time: new Date() }])
  const [draft, setDraft] = useState('')
  const [voice, setVoice] = useState(false)
  const log = useRef(null)
  const last = messages.at(-1)
  const typing = last.customer
  const speechSupported = Boolean(window.SpeechRecognition || window.webkitSpeechRecognition)

  useEffect(() => {
    if (visible) log.current.scrollTop = log.current.scrollHeight
  }, [last, visible, voice])

  useEffect(() => {
    if (!last.customer) return
    const controller = new AbortController()
    const { signal } = controller
    const timer = setTimeout(async () => {
      const support = supportGuide(last.text, signedIn)
      let reply = support?.productHelp ? null : support ?? last.cartReply
      if (!reply && chatEnabled && signedIn && (!last.suggestion || last.text === 'Track an order')) {
        try {
          reply = await requestReply(messages, conversationId, customerId, signal)
        } catch {
          if (signal.aborted) return
          console.warn('[shop-assistant] Unexpected session or request failure')
        }
      }
      if (!signal.aborted) {
        const response = reply ?? support ?? localGuide(last.text)
        setMessages(current => [...current, { ...response, time: new Date() }])
      }
    }, 650)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [last, messages, conversationId, signedIn, customerId])

  function send(value, suggestion = false) {
    const text = value.trim()
    if (typing || !text) return
    const previous = messages.findLast(message => message.products?.length)?.products
    const cartReply = cartIntent(text, cart.products, previous)
    setMessages(current => [...current, { text, customer: true, suggestion, cartReply, time: new Date() }])
    if (value === draft) setDraft('')
  }

  return (
    <>
      <div className="sf-controls">
        <div role="group" aria-label="Chat mode">
          <button aria-pressed={!voice} onClick={() => setVoice(false)}><StyleIcon kind="chat" />Text</button>
          <button aria-pressed={voice} onClick={() => setVoice(true)}><StyleIcon kind="mic" />Voice</button>
        </div>
        <button aria-label="End chat" title="End chat" onClick={onEnd}><StyleIcon kind="exit" /></button>
      </div>
      <div className="sf-log" ref={log} role="log" aria-label="Chat messages" aria-live="polite">
        {messages.length === 1 && <FashionIcons />}
        {messages.map((message, index) => (
          <div key={index} className={message.customer ? 'sf-sent' : 'sf-received'}>
            <div className="sf-bubble">
              {message.text}
              {message.link && <Link to={message.link} onClick={onClose}>{message.label} →</Link>}
              {message.support && <>
                {message.cancellation && <Link to="/orders" onClick={onClose}>My Orders →</Link>}
                <a href="mailto:sudee032@gmail.com">sudee032@gmail.com</a>
                <a href="https://wa.me/919380830383" target="_blank" rel="noreferrer">WhatsApp +91 93808 30383</a>
              </>}
            </div>
            {message.products?.length > 0 && <ChatProductCards products={message.products} onClose={onClose} cart={cart} />}
            {message.cart && <CartSummary items={cart.items} onClose={onClose} checkout={message.checkout} />}
            {message.cartChoices && <CartAddition products={message.cartChoices} cart={cart}
              initialQuantity={message.quantity} onClose={onClose} />}
            {message.comparison?.length > 0 && <ProductComparison products={message.comparison} onClose={onClose} />}
            {message.stock && <StockRequest offer={message.stock} />}
            {message.orders?.length > 0 && <OrderTracking orders={message.orders} disabled={typing}
              onSelect={reference => send('Track order #' + reference)} />}
            {message.enquiry && <Enquiry offer={message.enquiry} firstName={firstName} />}
            {message.enquiries?.map(item => (
              <div className="sf-bubble" key={item.reference}>
                <strong>{item.products?.name} · {item.quantity} units</strong>
                <div>{item.enquiry_type} · {item.status}</div>
                <div>Reference: {item.reference}</div>
              </div>
            ))}
            <time dateTime={message.time.toISOString()}>{clock.format(message.time)}</time>
          </div>
        ))}
        {typing && <div className="sf-typing" role="status" aria-label="Preparing reply"><i /><i /><i /></div>}
        {canPersonalise && <PreferencePanel visible={visible} message={messages.at(-2)?.preferenceEdited ? '' : messages.at(-2)?.text ?? ''}
          onChange={() => setMessages(current => current.map(item => ({ ...item, preferenceEdited: true })))} />}
      </div>
      {voice ? (
        <div className="sf-voice">
          <p role="status">{speechSupported ? 'Voice chat isn’t connected yet.' : 'This browser doesn’t support voice input.'}</p>
          <button onClick={() => setVoice(false)}>Continue with text</button>
        </div>
      ) : (
        <>
          <div className="sf-suggestions">
            {suggestions.map(({ text, icon }) => <button key={text} disabled={typing} onClick={() => send(text, true)}><StyleIcon kind={icon} />{text}</button>)}
          </div>
          <form className="sf-composer" onSubmit={event => { event.preventDefault(); send(draft) }}>
            <button className="sf-mic" type="button" aria-label="Voice mode" title="Voice mode" onClick={() => setVoice(true)}>
              <StyleIcon kind="mic" />
            </button>
            <input value={draft} onChange={event => setDraft(event.target.value)} maxLength={1000} placeholder="Type a message…" aria-label="Message" />
            <button className="sf-send" disabled={typing || !draft.trim()} aria-label="Send message"><StyleIcon kind="send" /></button>
          </form>
        </>
      )}
    </>
  )
}

function Widget({ user, hidden, cart }) {
  const online = Boolean(chatEnabled && user && !user.is_anonymous)
  const [open, setOpen] = useState(false)
  const [stage, setStage] = useState('welcome')
  const [details, setDetails] = useState(null)
  const interacted = useRef(false)
  const closeButton = useRef(null)
  const launcher = useRef(null)

  useEffect(() => {
    if (hidden || interacted.current) return
    const timer = setTimeout(() => {
      if (!interacted.current) setOpen(true)
    }, 30000)
    return () => clearTimeout(timer)
  }, [hidden])

  function toggle(next) {
    interacted.current = true
    setOpen(next)
    requestAnimationFrame(() => (next ? closeButton : launcher).current?.focus({ preventScroll: true }))
  }

  return (
    <aside className="sf-chat" aria-label="Spy Fashions shopping assistant" hidden={hidden}
      onKeyDown={event => { if (event.key === 'Escape' && open) toggle(false) }}>
      <button ref={launcher} className="sf-launcher" aria-expanded={open} aria-controls="sf-panel" hidden={open} onClick={() => toggle(true)}>
        <StyleIcon kind="bag" /> Let’s Chat
      </button>
      <section id="sf-panel" aria-label="Shopping assistant" hidden={!open} className="sf-panel sf-intro">
        <div className="sf-heading">
          <span className="sf-mark"><StyleIcon kind="hanger" /></span>
          <div><strong>Spy Fashions</strong><small>{online ? 'Signed in · Shopping assistant' : 'Offline shopping guide'}</small></div>
          {stage === 'welcome' && !online && <span className="sf-status">Offline</span>}
          <button ref={closeButton} aria-label="Minimize chat" onClick={() => toggle(false)}>×</button>
        </div>
        {stage === 'welcome' && (
          <Welcome online={online} start={() => setStage('details')} minimize={() => toggle(false)} />
        )}
        {stage === 'details' && <Details user={user} onStart={data => { setDetails(data); setStage('chat') }} />}
        {stage === 'chat' && details && (
          <Conversation cart={cart} customerId={user?.id} canPersonalise={online}
            firstName={details.firstName} visible={open && !hidden} onClose={() => toggle(false)}
            onEnd={() => { setDetails(null); setStage('welcome') }} />
        )}
      </section>
    </aside>
  )
}

export default function ShoppingChat({ cart }) {
  const { pathname } = useLocation()
  const [user, setUser] = useState(undefined)

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null)
    })
    return () => subscription.unsubscribe()
  }, [])

  if (user === undefined) return null
  const hidden = /^\/(admin(?:-login)?|login|checkout|payment)(?:\/|$)/i.test(pathname)
  if (!user) return <Widget user={null} hidden={hidden} cart={cart} />
  return <CustomerWidget key={user.id} user={user} hidden={hidden} cart={cart} />
}

function CustomerWidget({ user, hidden, cart }) {
  const [allowed, setAllowed] = useState(false)

  useEffect(() => {
    let active = true
    async function checkRole() {
      const { data, error } = await supabase.rpc('is_store_admin')
      if (active) setAllowed(!error && data === false)
    }
    checkRole().catch(() => {
      if (active) setAllowed(false)
    })
    return () => { active = false }
  }, [user])

  return allowed ? <Widget user={user} hidden={hidden} cart={cart} /> : null
}
