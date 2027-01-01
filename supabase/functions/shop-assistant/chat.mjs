import { generateReply } from './generate.mjs'
import { search, validate } from './catalog.mjs'
import { preferences } from './preferences.mjs'
import { compare } from './compare.mjs'
import { recommend } from './recommend.mjs'
import { stockAction, stockOffer } from './stock.mjs'
import { enquiryOffer, submitEnquiry } from './enquiry.mjs'
import { trackOrders } from './orders.mjs'
import { activePreferences, shoppingDefaults, preferenceAction, localPreferenceApi, uniqueKeys } from './persistent-preferences.mjs'

const demoUrl = 'https://cuykkaxdcwovjcrvjlna.supabase.co'
const localUrls = new Set([
  'http://kong:8000', 'http://supabase_kong_spy-chatbot:8000',
  'http://127.0.0.1:54321', 'http://localhost:54321',
  'http://127.0.0.1:57721', 'http://supabase_kong_spy-chatbot-catalogue-disposable:8000',
])
const conversations = new Map()

// Log only fixed categories. SDK errors can contain request data and credentials.
function failureCategory(stage, error, status) {
  const message = error?.message
  if (stage === 'gemini.generate') {
    if (message === 'Empty response') return 'empty_reply'
    if (message === 'Unsupported tool') return 'unsupported_tool'
    if (message === 'Missing search filters') return 'missing_filters'
    if (typeof message === 'string') {
      for (const reason of ['API_KEY_INVALID', 'API_KEY_SERVICE_BLOCKED', 'API_KEY_HTTP_REFERRER_BLOCKED',
        'SERVICE_DISABLED', 'RESOURCE_EXHAUSTED', 'PERMISSION_DENIED', 'INVALID_ARGUMENT', 'NOT_FOUND']) {
        if (message.includes('"' + reason + '"')) return reason
      }
    }
  }
  if (message === 'Invalid search') return 'invalid_filters'
  if (message === 'Catalogue unavailable') return 'catalogue_request_failed'
  if (message === 'Invalid catalogue') return 'invalid_catalogue'
  if (status) return 'upstream_http'
  if (error?.name === 'SyntaxError') return 'invalid_json'
  if (error?.name === 'TypeError') return 'type_or_network_error'
  return 'unexpected_error'
}

export async function handleChat(request, env, createClient, send = fetch) {
  const origin = request.headers.get('origin')
  const cors = {
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin',
  }
  if (env.SUPABASE_URL === demoUrl) {
    const approved = env.SHOP_ASSISTANT_DEMO_ORIGIN
    if (!origin || origin !== approved || !/^https:\/\/[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.vercel\.app$/.test(approved)) {
      return new Response(null, { status: 403 })
    }
    cors['Access-Control-Allow-Origin'] = origin
  } else if (!localUrls.has(env.SUPABASE_URL) || env.SHOP_ASSISTANT_DEMO_ORIGIN) {
    return Response.json({ error: 'Shopping assistant configuration pending' }, { status: 503 })
  } else if (origin) {
    if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?$/.test(origin)) {
      return new Response(null, { status: 403 })
    }
    cors['Access-Control-Allow-Origin'] = origin
  }
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })
  const response = await respond(request, env, createClient, send)
  for (const [key, value] of Object.entries(cors)) response.headers.set(key, value)
  return response
}

async function respond(request, env, createClient, send) {
  const fail = (status, error) => Response.json({ error }, { status })
  if (request.method !== 'POST') return fail(405, 'POST required')
  if (env.SHOP_ASSISTANT_LIVE !== 'true') return fail(503, 'Live shopping is disabled')
  const url = env.SUPABASE_URL
  if (env.PREFERENCES_BACKEND_ENABLED === 'true' && !localPreferenceApi.has(url)) {
    return fail(503, 'Preferences unavailable')
  }
  if (!env.SUPABASE_ANON_KEY || !env.GEMINI_API_KEY?.trim() || !env.GEMINI_MODEL?.trim()) {
    return fail(503, 'Shopping assistant configuration pending')
  }
  const authorization = request.headers.get('Authorization')
  if (!authorization?.startsWith('Bearer ')) return fail(401, 'Sign in required')
  const headers = { authorization, apikey: env.SUPABASE_ANON_KEY }
  const started = Date.now()
  let stage = 'auth.user'
  try {
    const auth = await send(url + '/auth/v1/user', { headers })
    if (!auth.ok) return fail(401, 'Sign in required')
    const user = await auth.json()
    if (!user.id || user.is_anonymous) return fail(401, 'Sign in required')
    stage = 'auth.admin_check'
    const role = await send(url + '/rest/v1/rpc/is_store_admin', { method: 'POST', headers })
    if (!role.ok || await role.json() !== false) return fail(403, 'Customer access required')
    stage = 'request'
    const raw = await request.text()
    const duplicateKeys = env.PREFERENCES_BACKEND_ENABLED === 'true' && !uniqueKeys(raw)
    let body
    try {
      body = JSON.parse(raw)
    } catch {
      return fail(400, 'Invalid request')
    }
    if (body?.preferenceAction !== undefined) {
      if (env.PREFERENCES_BACKEND_ENABLED !== 'true') return fail(503, 'Preferences unavailable')
      if (duplicateKeys || raw.length > 8192 || Object.keys(body).length !== 1) return fail(400, 'Invalid preference request')
      stage = 'preferences'
      const response = await preferenceAction(body.preferenceAction, user.id, env.preferenceQuery)
      if (response.ok && ['withdraw', 'confirm'].includes(body.preferenceAction.type)) {
        // Invalidate conversational overrides on all open chats for this customer.
        for (const [key, conversation] of conversations) {
          if (key.startsWith(user.id + ':')) conversation.preferences = {}
        }
      }
      return response
    }
    if (body?.enquiryAction !== undefined) {
      stage = 'enquiry'
      const result = await submitEnquiry(body.enquiryAction, url, headers, send)
      return result ? Response.json(result) : fail(400, 'Enquiry could not be verified')
    }
    if (body?.stockAction !== undefined) {
      const action = body.stockAction
      if (!action || typeof action !== 'object') return fail(400, 'Invalid stock request')
      stage = 'stock'
      const result = await stockAction(action, url, headers, send)
      return result ? Response.json(result) : fail(400, 'Invalid stock request')
    }
    const message = body?.message
    if (typeof message !== 'string' || !message.trim() || message.length > 1000) {
      return fail(400, 'Enter a message up to 1000 characters')
    }
    const conversationId = body.conversationId ?? crypto.randomUUID()
    if (typeof conversationId !== 'string' || !/^[a-zA-Z0-9-]{1,64}$/.test(conversationId)) {
      return fail(400, 'Invalid conversation ID')
    }
    const key = user.id + ':' + conversationId
    const previous = conversations.get(key)
    let history = previous?.expires > Date.now() ? previous.history : []
    let greeting
    if (body.context !== undefined) {
      const context = body.context ?? {}
      greeting = context.greeting
      if (typeof greeting !== 'string' || greeting.length > 200 || !Array.isArray(context.history) ||
          context.history.length > 12 || context.history.length % 2 ||
          context.history.some(text => typeof text !== 'string' || text.length > 4000)) {
        return fail(400, 'Invalid conversation context')
      }
      history = context.history.map((text, index) => ({
        role: index % 2 ? 'model' : 'user', parts: [{ text }],
      }))
    }
    stage = 'orders'
    const tracking = await trackOrders(message, history, user.id, url, headers, send)
    stage = 'comparison'
    const comparison = tracking ? null : await compare(message, history, url, headers, send)
    stage = 'filters'
    const saved = previous?.expires > Date.now() ? previous.preferences : undefined
    const sessionFilters = tracking || comparison ? saved ?? {} : preferences(saved ? [] : history, message, saved)
    let defaults = { filters: {}, hints: {} }
    if (env.PREFERENCES_BACKEND_ENABLED === 'true' && !tracking && !comparison) {
      try {
        defaults = shoppingDefaults(await activePreferences(env.preferenceQuery, user.id))
      } catch {
        // Shopping remains available when the optional preference store is offline.
      }
    }
    const preferred = { ...defaults.filters, ...sessionFilters }
    if (sessionFilters.maxPrice < preferred.minPrice) delete preferred.minPrice
    if (/\bany (?:size|brand|category|colou?r|price)\b|\bno (?:budget|price limit)\b/i.test(message)) {
      const explicit = preferences([], message, preferred)
      for (const field of Object.keys(preferred)) if (!(field in explicit)) delete preferred[field]
      if (!('maxPrice' in preferred)) delete preferred.minPrice
    }
    stage = 'recommendations'
    const recommendation = tracking || comparison ? null : await recommend(message, history, url, headers, send, preferred)
    stage = 'stock'
    const offer = tracking || comparison || recommendation ? null : await stockOffer(message, history, url, headers, send)
    stage = 'enquiry'
    const enquiry = tracking || comparison || recommendation || offer ? null : await enquiryOffer(message, history, user, url, headers, send)
    stage = 'history'
    const safeHistory = history.map((turn, index) => {
      const reply = history[index + (turn.role === 'user' ? 1 : 0)]?.parts[0].text
      return /^(Order update #|Here are your recent orders|There are no orders linked|I couldn’t find that order|Order tracking is unavailable)/.test(reply)
        ? { role: turn.role, parts: [{ text: '[Private order tracking]' }] } : turn
    })
    let result = tracking ?? comparison ?? recommendation ?? offer ?? enquiry
    if (result == null) {
      stage = 'gemini.client'
      const client = createClient(env.GEMINI_API_KEY)
      stage = 'gemini.generate'
      result = await generateReply(client, env.GEMINI_MODEL, message, safeHistory, undefined, greeting, preferred, defaults.hints)
    }
    stage = 'response'
    const output = { reply: result.reply, conversationId }
    if (tracking?.orders) output.orders = tracking.orders
    if (enquiry?.enquiry) output.enquiry = enquiry.enquiry
    if (enquiry?.enquiries) output.enquiries = enquiry.enquiries
    if (offer?.stock) output.stock = offer.stock
    if (comparison?.comparison) output.comparison = comparison.comparison
    if (recommendation?.products) output.products = recommendation.products
    if (result.search) {
      stage = 'catalogue.filters'
      const filters = { ...validate(result.search), ...preferred }
      stage = 'catalogue.search'
      let products = await search(url, headers, filters, send)
      let alternative = ''
      if (!products.length && filters.inStockOnly !== false) {
        for (const field of ['color', 'brand']) {
          if (!preferred[field]) continue
          const relaxed = { ...filters }
          delete relaxed[field]
          products = await search(url, headers, relaxed, send)
          if (products.length) {
            alternative = 'No exact matches. Here are alternatives with a different ' +
              (field === 'color' ? 'colour' : 'brand') + ':\n'
            break
          }
        }
      }
      output.products = products
      output.reply = products.length
        ? alternative + products.map(p => [p.name, p.size, p.color, '₹' + p.price,
          p.quantity ? 'In stock' : 'Out of stock'].filter(Boolean).join(' · ')).join('\n')
        : 'No matching products found. Try another colour or brand, or adjust your budget.'
    }
    stage = 'response'
    if (body.context === undefined || Object.keys(sessionFilters).length || saved) {
      conversations.delete(key)
      if (conversations.size >= 100) conversations.delete(conversations.keys().next().value)
      const turns = result.history ?? [...history, { role: 'user', parts: [{ text: message }] },
        { role: 'model', parts: [{ text: output.reply }] }].slice(-12)
      conversations.set(key, { history: body.context === undefined ? turns : [], preferences: sessionFilters,
        expires: Date.now() + 30 * 60 * 1000 })
    }
    return Response.json(output)
  } catch (error) {
    if (error?.status === 504 || error?.name === 'AbortError') return fail(504, 'Shopping assistant timed out')
    const status = Number.isInteger(error?.status) && error.status >= 400 && error.status <= 599 ? error.status : null
    console.error('shop-assistant 502', {
      stage, category: failureCategory(stage, error, status), upstreamStatus: status,
      elapsedMs: Date.now() - started,
    })
    return fail(502, 'Shopping assistant unavailable')
  }
}
