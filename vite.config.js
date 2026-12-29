import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

function isPublicKey(key) {
  if (key?.startsWith('sb_publishable_')) return true
  try {
    return JSON.parse(Buffer.from(key.split('.')[1], 'base64url').toString()).role === 'anon'
  } catch {
    return false
  }
}

export default defineConfig(({ command, mode }) => {
  const { VERCEL, VERCEL_ENV, VERCEL_TARGET_ENV, PREVIEW_SUPABASE_PROJECT_REF,
    VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY } = process.env
  if (command === 'build' && (mode === 'preview' || VERCEL || VERCEL_ENV || VERCEL_TARGET_ENV || PREVIEW_SUPABASE_PROJECT_REF)) {
    if (!VERCEL_ENV || (VERCEL_TARGET_ENV && VERCEL_TARGET_ENV !== VERCEL_ENV)) {
      throw new Error('Vercel build target must be explicit and consistent.')
    }
    if (mode === 'preview' || VERCEL_ENV !== 'production' || PREVIEW_SUPABASE_PROJECT_REF) {
      // Require an independently configured Preview project, even if Vite could load a local fallback.
      const ref = PREVIEW_SUPABASE_PROJECT_REF
      if (VERCEL_ENV !== 'preview' || ref !== 'cuykkaxdcwovjcrvjlna' ||
          VITE_SUPABASE_URL?.replace(/\/$/, '') !== `https://${ref}.supabase.co` ||
          !isPublicKey(VITE_SUPABASE_PUBLISHABLE_KEY)) {
        throw new Error('Preview requires a separate, approved Supabase project and public key.')
      }
    }
  }
  return { plugins: [react()] }
})
