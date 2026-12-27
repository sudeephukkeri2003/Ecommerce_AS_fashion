import { readFileSync } from 'node:fs'
import { parseEnv } from 'node:util'
import { generateReply } from '../supabase/functions/shop-assistant/generate.mjs'
import { GoogleGenAI } from '@google/genai'

const file = new URL('../supabase/functions/shop-assistant/.env.local', import.meta.url)
const prompt = 'Introduce yourself as the Spy Fashions shopping assistant.'

function reportFailure(method, error, status) {
  const name = error?.constructor?.name
  const type = ['ApiError', 'APIError', 'APIConnectionError', 'AbortError', 'TypeError'].includes(name)
    ? name : 'RequestError'
  const code = Number(error?.status ?? status)
  const http = Number.isInteger(code) && code >= 100 && code <= 599 ? code : null
  const reason = ({
    400: 'Invalid request or credentials',
    401: 'Authentication rejected',
    403: 'Access denied',
    404: 'Model or endpoint unavailable',
    429: 'Quota or rate limit reached',
    500: 'Internal server error',
    502: 'Bad gateway',
    503: 'Service unavailable',
    504: 'Gateway timeout',
  })[http] ?? (error?.name === 'AbortError' ? 'Request timed out' : 'Request failed')
  console.error(method, 'FAIL', type, reason, 'HTTP', http ?? 'unavailable')
  process.exitCode = 1
}

async function main() {
  const { GEMINI_API_KEY: apiKey, GEMINI_MODEL: model, SHOP_ASSISTANT_LIVE: live } =
    parseEnv(readFileSync(file, 'utf8'))
  if (!apiKey?.trim() || model !== 'gemini-4-hydrogen' || live !== 'false') {
    console.error('FAIL: Check backend key, model and offline setting.')
    process.exitCode = 1
    return
  }

  const client = new GoogleGenAI({ apiKey, httpOptions: { timeout: 40000, retryOptions: { attempts: 1 } } })
  const tests = process.argv.includes('--interactions')
    ? [['Interactions', async () => (await client.interactions.create({ model, input: prompt, store: false })).output_text]]
    : [['GenerateContent', async () => (await generateReply(client, model, prompt)).reply]]
  for (const [method, run] of tests) {
    let status
    const original = globalThis.fetch
    // The Interactions SDK can wrap HTTP failures without retaining the status.
    globalThis.fetch = async (...args) => {
      const response = await original(...args)
      status = response.status
      return response
    }
    try {
      const text = await run()
      if (!text?.trim()) {
        console.error(method, 'FAIL: Empty text response. HTTP', status ?? 'unavailable')
        process.exitCode = 1
        return
      }
      console.log(method, 'PASS:', text.replaceAll(apiKey, '[redacted]'))
    } catch (error) {
      reportFailure(method, error, status)
      return
    } finally {
      globalThis.fetch = original
    }
  }
}

main().catch(() => {
  console.error('FAIL: Unable to initialize the Gemini smoke test.')
  process.exitCode = 1
})
