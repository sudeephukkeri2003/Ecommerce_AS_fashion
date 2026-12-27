import { useEffect, useRef, useState } from 'react'
import { supabase } from '../supabaseClient.js'
import { choice, describe, labels, suggestion } from './preferenceChoices.js'
import './PreferencePanel.css'

const version = 'shopping-preferences-v1'
const examples = {
  size_and_fit: 'M, relaxed fit', budget: '₹500 – ₹2,000', language: 'Hindi',
  interests: 'Workwear, travel', brands: 'Brand names', colours: 'Blue, black',
  categories: 'Men, women', styles: 'Casual, formal',
}
async function request(action, signal) {
  const { data, error } = await supabase.functions.invoke('shop-assistant', {
    body: { preferenceAction: action }, signal,
  })
  if (error || !data) throw new Error('Unavailable')
  return data
}

export default function PreferencePanel({ visible, message, onChange }) {
  const [saved, setSaved] = useState(null)
  const [open, setOpen] = useState(false)
  const [edit, setEdit] = useState(null)
  const [pending, setPending] = useState(null)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const [dismissed, setDismissed] = useState('')
  const panel = useRef(null)
  useEffect(() => {
    if (!visible || !/^http:\/\/127\.0\.0\.1:57721\/?$/.test(import.meta.env.VITE_SUPABASE_URL)) return
    const controller = new AbortController()
    request({ type: 'active' }, controller.signal).then(data => {
      if (!controller.signal.aborted && Array.isArray(data.preferences)) setSaved(data.preferences)
    }).catch(() => {
      if (!controller.signal.aborted) setSaved(null)
    })
    return () => controller.abort()
  }, [visible])
  useEffect(() => {
    if (open && visible) panel.current?.scrollIntoView({ block: 'nearest' })
  }, [open, visible, edit, pending, status])
  if (!saved) return null
  const offer = message !== dismissed && suggestion(message, saved)
  function start(row) {
    setEdit(row)
    setPending(null)
    setStatus('')
    setOpen(true)
  }
  async function submit(action) {
    if (busy) return
    setBusy(true)
    setStatus('')
    try {
      const result = await request(action)
      if (action.type === 'prepare') {
        if (!result.confirmation) throw new Error('Missing confirmation')
        setPending(result.confirmation)
      } else {
        if (!result.ok) throw new Error('Unconfirmed change')
        setPending(null)
        setEdit(null)
        onChange()
        setStatus(action.type === 'withdraw' ? 'Preference withdrawn. I’ll stop using it.' : 'Saved for future chats.')
        setSaved(current => current.filter(row => row.purpose !== action.purpose))
        const profile = await request({ type: 'active' }).catch(() => null)
        if (Array.isArray(profile?.preferences)) setSaved(profile.preferences)
      }
    } catch {
      setPending(null)
      setStatus(action.type === 'confirm' ? 'That confirmation may have expired. Review your preferences before trying again.' :
        'Couldn’t verify this change. Please reopen your preferences to check.')
    } finally {
      setBusy(false)
    }
  }
  const payload = edit && choice(edit.purpose, edit.value)
  return <section ref={panel} className="sf-preferences" aria-label="Shopping preferences">
    <button type="button" aria-expanded={open} disabled={busy} onClick={() => {
      start(null)
      setOpen(!open)
    }}>My preferences</button>
    {!open && offer && <button type="button" onClick={() => start(offer)}>Remember {labels[offer.purpose].toLowerCase()}?</button>}
    {open && <div className="sf-bubble">
      {status && <p role="status">{status}</p>}
      {pending ? <>
        <strong>{labels[edit.purpose]} · {edit.value}</strong>
        <p>May I save this to your account for future shopping chats? You can withdraw it anytime.</p>
        <button disabled={busy} onClick={() => submit({ type: 'confirm', purpose: edit.purpose, version, confirmation: pending, consent: true })}>Yes, save</button>
        <button disabled={busy} onClick={() => { setDismissed(message); start(null); setOpen(false) }}>No, thanks</button>
      </> : edit ? <form onSubmit={event => {
        event.preventDefault()
        if (payload) submit({ type: 'prepare', purpose: edit.purpose, version, ...payload })
      }}>
        <label>{labels[edit.purpose]}
          <input autoFocus disabled={busy} value={edit.value} placeholder={examples[edit.purpose]}
            onChange={event => setEdit({ ...edit, value: event.target.value })} />
        </label>
        <small>{edit.purpose === 'size_and_fit' ? 'Try M, relaxed fit or shoe size 8.5.' :
          edit.purpose === 'budget' ? 'Enter a maximum or a range in rupees.' :
            edit.purpose === 'language' ? 'Enter your preferred language.' : 'Separate choices with commas.'}</small>
        <button disabled={!payload || busy}>Review</button>
        <button type="button" disabled={busy} onClick={() => start(null)}>Cancel</button>
      </form> : <>
        {saved.length === 0 && <p>What would you like me to remember?</p>}
        {saved.map(row => <div key={row.purpose}>
          <strong>{labels[row.purpose]} · {describe(row)}</strong>
          <button disabled={busy} onClick={() => start({ purpose: row.purpose, value: describe(row) })}>Update</button>
          <button disabled={busy} onClick={() => submit({ type: 'withdraw', purpose: row.purpose })}>Withdraw</button>
        </div>)}
        <select aria-label="Add preference" disabled={busy} value="" onChange={event => start({ purpose: event.target.value, value: '' })}>
          <option value="" disabled>Add a preference</option>
          {Object.entries(labels).filter(([key]) => !saved.some(row => row.purpose === key))
            .map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
      </>}
    </div>}
  </section>
}
