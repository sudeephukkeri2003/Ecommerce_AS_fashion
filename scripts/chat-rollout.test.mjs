import assert from 'node:assert/strict'
import test from 'node:test'
import { chatRollout } from '../vite.config.js'

const production = 'alpxvlfazwnkhntmsaew'
const demo = 'cuykkaxdcwovjcrvjlna'
const settings = {
  VERCEL_ENV: 'production',
  VITE_SUPABASE_URL: `https://${production}.supabase.co`,
  VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_synthetic',
}
const preview = {
  VERCEL_ENV: 'preview',
  PREVIEW_SUPABASE_PROJECT_REF: demo,
  VITE_SUPABASE_URL: `https://${demo}.supabase.co`,
}
const build = (env, mode = 'production') =>
  chatRollout({ command: 'build', mode }, { ...settings, ...env })

test('Production stays offline unless explicitly enabled for its own target', () => {
  assert.equal(build({}), false)
  assert.equal(build({ PREVIEW_SUPABASE_PROJECT_REF: demo }), false)
  assert.equal(build({ PRODUCTION_CHATBOT_ENABLED: 'false' }), false)
  assert.equal(build({ PRODUCTION_CHATBOT_ENABLED: 'true' }), true)
  assert.throws(() => build({ VITE_SUPABASE_URL: preview.VITE_SUPABASE_URL, PRODUCTION_CHATBOT_ENABLED: 'true' }))
  assert.throws(() => build({}, 'preview'))
  assert.throws(() => build({ VERCEL_TARGET_ENV: 'preview' }))
})

test('Preview keeps demo chat and rejects missing or crossed project settings', () => {
  assert.equal(build(preview, 'preview'), true)
  assert.equal(build(preview), true)
  assert.throws(() => build({ ...preview, PREVIEW_SUPABASE_PROJECT_REF: undefined }))
  assert.throws(() => build({ ...preview, VITE_SUPABASE_URL: settings.VITE_SUPABASE_URL }))
  assert.throws(() => build({ ...preview, VERCEL_ENV: undefined }))
})

test('hosted builds reject missing keys, privileged roles and mismatched legacy keys', () => {
  const token = (role, ref) => 'mock.' + Buffer.from(JSON.stringify({ role, ref })).toString('base64url') + '.mock'
  for (const [env, ref, other] of [[{}, production, demo], [preview, demo, production]]) {
    for (const key of [undefined, 'sb_secret_mock', token('service_role', ref), token('anon', other)]) {
      assert.throws(() => build({ ...env, VITE_SUPABASE_PUBLISHABLE_KEY: key }))
    }
    assert.equal(build({ ...env, VITE_SUPABASE_PUBLISHABLE_KEY: token('anon', ref) }), ref === demo)
  }
})
