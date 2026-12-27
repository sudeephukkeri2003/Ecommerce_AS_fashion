import { useState } from 'react'
import { supabase } from '../supabaseClient.js'
import './Enquiry.css'

const variantLabel = v => [v.size, v.color].filter(Boolean).join(' · ')

export default function Enquiry({ offer, firstName }) {
  const [index, setIndex] = useState(offer.products.length === 1 ? '0' : '')
  const [variant, setVariant] = useState('')
  const [quantity, setQuantity] = useState(offer.quantity)
  const [name, setName] = useState(offer.name || firstName || '')
  const [channel, setChannel] = useState(offer.channels.length === 1 ? offer.channels[0] : '')
  const [message, setMessage] = useState('')
  const [summary, setSummary] = useState(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [receipt, setReceipt] = useState('')
  const product = offer.products[index]
  const options = product?.variants ?? []
  const selection = options.length === 1 ? options[0] : options[variant]
  const bulk = Number(quantity) >= 10

  if (receipt) return <div className="sf-enquiry" role="status">{receipt}</div>
  if (!offer.channels.length) return null

  function review(event) {
    event.preventDefault()
    if (!product || !name.trim() || (options.length && !selection)) return
    setError('')
    setSummary({ productId: product.id, variant: selection ?? {}, quantity: Number(quantity),
      name: name.trim(), channel, message: message.trim(), submissionId: crypto.randomUUID() })
  }

  async function confirm() {
    if (pending) return
    setPending(true)
    setError('')
    try {
      const { data, error: failure } = await supabase.functions.invoke('shop-assistant', {
        body: { enquiryAction: { ...summary, confirmed: true } },
      })
      if (failure || !data?.reference) throw new Error('Enquiry failed')
      setReceipt(data.reply)
    } catch {
      setError('Unable to confirm submission. Please retry or check “My enquiries”.')
    } finally {
      setPending(false)
    }
  }

  if (summary) return (
    <div className="sf-enquiry">
      <strong>Review {bulk ? 'bulk' : 'normal'} enquiry</strong>
      <div>{product.name}</div>
      {selection && <div>{variantLabel(selection)}</div>}
      <div>Quantity: {summary.quantity.toLocaleString('en-IN')}</div>
      <div>Name: {summary.name}</div>
      <div>Contact: verified account {summary.channel}</div>
      <div>Question: {summary.message || 'None'}</div>
      {error && <p role="alert">{error}</p>}
      <button disabled={pending} onClick={confirm}>{pending ? 'Submitting…' : 'Confirm and submit'}</button>
      <button disabled={pending} onClick={() => setSummary(null)}>Edit details</button>
    </div>
  )

  return (
    <form className="sf-enquiry" onSubmit={review}>
      {offer.products.length > 1 ? <label>Product
        <select required value={index} onChange={event => { setIndex(event.target.value); setVariant('') }}>
          <option value="">Select a product</option>
          {offer.products.map((p, i) => <option key={p.id} value={i}>{p.name}</option>)}
        </select>
      </label> : <strong>{product.name}</strong>}
      {options.length > 1 ? <label>Size and colour
        <select required value={variant} onChange={event => setVariant(event.target.value)}>
          <option value="">Select a variant</option>
          {options.map((v, i) => <option key={i} value={i}>{variantLabel(v)}</option>)}
        </select>
      </label> : selection && <div>{variantLabel(selection)}</div>}
      <label>Quantity
        <input required type="number" min="1" max="10000000" step="1" value={quantity}
          onChange={event => setQuantity(event.target.value)} />
      </label>
      {bulk && <p>For 10 or more units, you can submit a bulk enquiry.</p>}
      {!offer.name && !firstName && <label>Name
        <input required maxLength={100} pattern=".*\S.*" value={name} onChange={event => setName(event.target.value)} />
      </label>}
      {offer.channels.length > 1 && <label>Preferred contact
        <select required value={channel} onChange={event => setChannel(event.target.value)}>
          <option value="">Choose a contact</option>
          {offer.channels.map(item => <option key={item} value={item}>Verified {item}</option>)}
        </select>
      </label>}
      <label>Questions or requirements (optional)
        <textarea maxLength={1000} value={message} onChange={event => setMessage(event.target.value)} />
      </label>
      <button>Review enquiry</button>
    </form>
  )
}
