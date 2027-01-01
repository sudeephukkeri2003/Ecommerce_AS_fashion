import { GoogleGenAI } from "npm:@google/genai@3.12.0"
import { handleChat } from './chat.mjs'
import { preferenceQuery } from './preference-db.mjs'

Deno.serve(request => handleChat(request, {
  SHOP_ASSISTANT_LIVE: Deno.env.get('SHOP_ASSISTANT_LIVE'),
  SHOP_ASSISTANT_DEMO_ORIGIN: Deno.env.get('SHOP_ASSISTANT_DEMO_ORIGIN'),
  PREFERENCES_BACKEND_ENABLED: Deno.env.get('PREFERENCES_BACKEND_ENABLED') ?? 'false',
  preferenceQuery,
  SUPABASE_URL: Deno.env.get('SUPABASE_URL'),
  SUPABASE_ANON_KEY: Deno.env.get('SUPABASE_ANON_KEY'),
  GEMINI_API_KEY: Deno.env.get('GEMINI_API_KEY'),
  GEMINI_MODEL: Deno.env.get('GEMINI_MODEL'),
}, (apiKey: string) => new GoogleGenAI({
  apiKey,
  httpOptions: { timeout: 40000, retryOptions: { attempts: 1 } },
})))
