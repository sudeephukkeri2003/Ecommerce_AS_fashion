import { handleChat } from '../shop-assistant/chat.mjs'
import { preferenceQuery } from '../shop-assistant/preference-db.mjs'

const env = {
  SUPABASE_URL: 'http://supabase_kong_spy-chatbot-catalogue-disposable:8000',
  SUPABASE_ANON_KEY: Deno.env.get('SUPABASE_ANON_KEY'),
  SHOP_ASSISTANT_LIVE: Deno.env.get('SHOP_ASSISTANT_LIVE'),
  PREFERENCES_BACKEND_ENABLED: Deno.env.get('PREFERENCES_BACKEND_ENABLED'),
  GEMINI_API_KEY: 'unused', GEMINI_MODEL: 'unused', preferenceQuery,
}
const deny = () => { throw new Error('Gemini disabled') }

async function probe() {
  const [login] = await preferenceQuery('SELECT current_user AS role, session_user AS login', [])
  if (login.role !== 'spy_preference_backend' || login.login !== login.role) throw new Error('Wrong role')
  for (const sql of [
    'SELECT * FROM public.chatbot_leads LIMIT 0',
    'SELECT * FROM public.chatbot_customer_preferences LIMIT 0',
    'SELECT * FROM chatbot_private.preference_confirmations LIMIT 0',
    'SELECT chatbot_private.actor_lead(NULL,false,false)',
    'SELECT chatbot_private.valid_shopping_values(ARRAY[\'a\'])',
  ]) {
    try {
      await preferenceQuery(sql, [])
      throw new Error('Unexpected access')
    } catch (error) {
      if (error.code !== '42501') throw error
    }
  }
  return Response.json({ role: login.role, denied: 5 })
}

// Test harness only. A fixed tool response exercises real catalogue reads without Gemini.
const shirtSearch = () => ({ models: { generateContent: async () => ({
  functionCalls: [{ name: 'search_products', args: { keyword: 'shirt' } }],
}) } })

Deno.serve(async request => {
  try {
    if (new URL(request.url).pathname === '/probe') return await probe()
    const raw = await request.text()
    const body = JSON.parse(raw)
    if (Object.keys(body).every(key => ['message', 'conversationId', 'context'].includes(key)) &&
        ['Show shirts', 'Similar shirts'].includes(body.message)) {
      return await handleChat(new Request(request.url, { method: 'POST', headers: request.headers, body: raw }), env, shirtSearch)
    }
    if (Object.keys(body).join() !== 'preferenceAction') return new Response(null, { status: 400 })
    return await handleChat(new Request(request.url, { method: 'POST', headers: request.headers, body: raw }), env, deny)
  } catch (error) {
    return Response.json({ failed: true, category: error.code === 'ECONNREFUSED' ? 'connection' :
      error.code === '28P01' ? 'authentication' : 'runtime' }, { status: 503 })
  }
})
