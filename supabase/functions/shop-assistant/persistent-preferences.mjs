export const localPreferenceApi = new Set([
  'http://127.0.0.1:57721', 'http://supabase_kong_spy-chatbot-catalogue-disposable:8000',
])

const fields = {
  prepare: ['purpose', 'version', 'language', 'size', 'values', 'min', 'max'],
  confirm: ['purpose', 'version', 'confirmation', 'consent'],
  withdraw: ['purpose'],
  active: [],
}
const purposes = ['language', 'size_and_fit', 'interests', 'categories', 'brands', 'colours', 'styles', 'budget']
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i

export function activePreferences(query, customer) {
  return query(
    'SELECT purpose,language,size_preferences,shopping_values,budget_min_inr,budget_max_inr FROM chatbot_private.active_preferences($1)',
    [customer])
}

// Only catalogue-supported filters become hard constraints. Multi-value choices
// and style/fit information remain hints for the assistant.
export function shoppingDefaults(rows) {
  const filters = {}
  const hints = {}
  const keys = { brands: 'brand', colours: 'color', categories: 'category' }
  for (const row of rows) {
    const { purpose, shopping_values: values, size_preferences: size } = row
    if (purpose === 'budget') {
      filters.minPrice = Number(row.budget_min_inr)
      filters.maxPrice = Number(row.budget_max_inr)
    } else if (purpose === 'size_and_fit') {
      if (size.size) filters.size = size.size.toLowerCase()
      hints.size_and_fit = size
    } else if (purpose === 'language') {
      hints.language = row.language
    } else if (keys[purpose] && values.length === 1 && values[0].length <= 80) {
      filters[keys[purpose]] = values[0].trim().toLowerCase()
    } else {
      hints[purpose] = values
    }
  }
  return { filters, hints }
}

// The accepted envelope has no repeated keys at any depth. Decode escaped keys
// from the original text before passing any parsed values to PostgreSQL.
export function uniqueKeys(raw) {
  const seen = new Set()
  for (const match of raw.matchAll(/"(?:\\.|[^"\\])*"\s*:?/g)) {
    if (!match[0].endsWith(':')) continue
    const key = JSON.parse(match[0].slice(0, -1))
    if (seen.has(key)) return false
    seen.add(key)
  }
  return true
}

export async function preferenceAction(action, customer, query) {
  const invalid = () => Response.json({ error: 'Invalid preference request' }, { status: 400 })
  if (!action || typeof action.type !== 'string' || !Object.hasOwn(fields, action.type) ||
      !uuid.test(customer) || Object.keys(action).some(k => k !== 'type' && !fields[action.type].includes(k))) {
    return invalid()
  }
  const { type, purpose, version, language, size, values, min, max, confirmation, consent } = action
  if (type !== 'active' && !purposes.includes(purpose)) return invalid()
  if (['prepare', 'confirm'].includes(type) && (typeof version !== 'string' || !version.trim() || version.length > 80)) return invalid()
  try {
    if (type === 'prepare') {
      if (language != null && typeof language !== 'string' ||
          size != null && (typeof size !== 'object' || Array.isArray(size) || Object.values(size).some(v => typeof v !== 'string')) ||
          values != null && (!Array.isArray(values) || values.some(v => typeof v !== 'string')) ||
          [min, max].some(v => v != null && !Number.isFinite(v))) return invalid()
      const [row] = await query(
        'SELECT chatbot_private.prepare_preference($1,$2,$3,$4,$5,$6,$7,$8) AS confirmation',
        [customer, purpose, version, language, size, values, min, max])
      return Response.json({ confirmation: row.confirmation })
    }
    if (type === 'confirm') {
      if (consent !== true || typeof confirmation !== 'string' || !uuid.test(confirmation)) return invalid()
      await query('SELECT chatbot_private.confirm_preference($1,$2,$3,$4,$5)',
        [customer, confirmation, purpose, version, true])
    } else if (type === 'withdraw') {
      await query('SELECT chatbot_private.withdraw_preference($1,$2)', [customer, purpose])
    } else {
      const rows = await activePreferences(query, customer)
      return Response.json({ preferences: rows })
    }
    return Response.json({ ok: true })
  } catch (error) {
    if (error.code === '42501') return Response.json({ error: 'Customer access required' }, { status: 403 })
    if (['22023', '23514', '22003', '22P02'].includes(error.code)) return invalid()
    return Response.json({ error: 'Preferences unavailable' }, { status: 503 })
  }
}
