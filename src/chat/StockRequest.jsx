import { useState } from 'react'
import { supabase } from '../supabaseClient.js'
import './StockRequest.css'

const channels = { email: 'Email', sms: 'SMS', whatsapp: 'WhatsApp' }

export default function StockRequest({ offer }) {
  const [index, setIndex] = useState(0)
  const [channel, setChannel] = useState('')
  const [consent, setConsent] = useState(false)
  const [pending, setPending] = useState(false)
  const [status, setStatus] = useState('')
  const [reply, setReply] = useState('')
  const choice = offer.choices[index]
  const active = ['saved', 'pending_contact', 'already_active'].includes(status)
  const cancel = offer.cancel || active
  const destination = choice.channel || channel

  async function submit(event) {
    event.preventDefault()
    if (pending || !destination || (!cancel && !consent)) return
    setPending(true)
    try {
      const { data, error } = await supabase.functions.invoke('shop-assistant', {
        body: { stockAction: { type: cancel ? 'cancel' : 'subscribe', productId: choice.productId,
          variant: choice.variant, channel: destination, consent: !cancel && consent } },
      })
      if (error || !data?.reply || !data.status) throw new Error('Unavailable')
      setStatus(data.status)
      setReply(data.reply)
      setConsent(false)
    } catch {
      setReply('Could not confirm the request. Please try again.')
    } finally {
      setPending(false)
    }
  }

  return (
    <form className="sf-stock" onSubmit={submit}>
      <label>Product and variant
        <select value={index} disabled={pending || active} onChange={event => {
          setIndex(Number(event.target.value)); setConsent(false); setReply(''); setStatus('')
        }}>
          {offer.choices.map((item, i) => <option key={i} value={i}>
            {[item.name, item.variant.size, item.variant.color, channels[item.channel]].filter(Boolean).join(' · ')}
          </option>)}
        </select>
      </label>
      {!offer.cancel && <label>Notification channel
        <select value={channel} required disabled={pending || active} onChange={event => {
          setChannel(event.target.value); setConsent(false); setReply(''); setStatus('')
        }}>
          <option value="">Choose a channel</option>
          {Object.entries(channels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>}
      {!cancel && <label className="sf-stock-consent">
        <input type="checkbox" checked={consent} required disabled={pending} onChange={event => setConsent(event.target.checked)} />
        I agree to receive a back-in-stock alert for this selection via my verified account contact.
      </label>}
      {reply && <p role="status">{reply}</p>}
      {!(offer.cancel && ['cancelled', 'no_request'].includes(status)) &&
        <button disabled={pending || !destination || (!cancel && !consent)}>
          {pending ? 'Saving…' : cancel ? 'Cancel request' : 'Save request'}
        </button>}
    </form>
  )
}
