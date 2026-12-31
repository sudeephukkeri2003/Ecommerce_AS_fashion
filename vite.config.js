import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

function isPublicKey(key, ref) {
  if (/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) return true
  try {
    const payload = JSON.parse(Buffer.from(key.split('.')[1], 'base64url').toString())
    return payload.role === 'anon' && payload.ref === ref
  } catch {
    return false
  }
}

export function chatRollout({ command, mode }, env) {
  const { VERCEL, VERCEL_ENV, VERCEL_TARGET_ENV, PREVIEW_SUPABASE_PROJECT_REF,
    VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY } = env
  if (command === 'build' && (mode === 'preview' || VERCEL || VERCEL_ENV || VERCEL_TARGET_ENV || PREVIEW_SUPABASE_PROJECT_REF)) {
    if (!VERCEL_ENV || (VERCEL_TARGET_ENV && VERCEL_TARGET_ENV !== VERCEL_ENV)) {
      throw new Error('Vercel build target must be explicit and consistent.')
    }
    if (VERCEL_ENV === 'production') {
      // Preview variables never select the Production client or enable chat.
      const ref = 'alpxvlfazwnkhntmsaew'
      if (mode !== 'production' || VITE_SUPABASE_URL?.replace(/\/$/, '') !== `https://${ref}.supabase.co` ||
          !isPublicKey(VITE_SUPABASE_PUBLISHABLE_KEY, ref)) {
        throw new Error('Production requires production mode and the approved storefront Supabase configuration.')
      }
      return env.PRODUCTION_CHATBOT_ENABLED === 'true'
    } else {
      // Require an independently configured Preview project, even if Vite could load a local fallback.
      const ref = PREVIEW_SUPABASE_PROJECT_REF
      if (VERCEL_ENV !== 'preview' || ref !== 'cuykkaxdcwovjcrvjlna' ||
          VITE_SUPABASE_URL?.replace(/\/$/, '') !== `https://${ref}.supabase.co` ||
          !isPublicKey(VITE_SUPABASE_PUBLISHABLE_KEY, ref)) {
        throw new Error('Preview requires a separate, approved Supabase project and public key.')
      }
      return true
    }
  }
  return false
}

export default defineConfig(options => ({
  plugins: [react()],
  define: { 'import.meta.env.SHOP_ASSISTANT_ROLLOUT': JSON.stringify(chatRollout(options, process.env)) },
}))
