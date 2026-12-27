import { build } from 'vite'
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import assert from 'node:assert/strict'

const require = createRequire(import.meta.url)
const { chromium } = require('../../node_modules/chat-tools/browser-test/node_modules/playwright-core')
const { endpoint, key, credentials } = JSON.parse(readFileSync(0, 'utf8'))
const api = 'http://127.0.0.1:57721'
const origin = 'http://127.0.0.1:5897'
if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(endpoint)) throw new Error('Invalid endpoint')
process.env.VITE_SUPABASE_URL = api
process.env.VITE_SUPABASE_PUBLISHABLE_KEY = key
const output = await build({ logLevel: 'silent', build: { write: false } })
const assets = new Map(output.output.map(item => ['/' + item.fileName, item.code ?? item.source]))
const demo = process.argv.includes('--demo')
const capture = demo && process.argv.includes('--capture')
const browser = await chromium.launch({ channel: 'chrome', headless: !demo, slowMo: demo ? 550 : 0 })
const page = await browser.newPage({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } })
page.setDefaultTimeout(10000)
let stage = 'startup'
try {
  await page.route('**/*', async route => {
    const url = new URL(route.request().url())
    if (url.origin === api) {
      const headers = { 'access-control-allow-origin': origin, 'access-control-allow-methods': 'GET,POST,OPTIONS',
        'access-control-allow-headers': route.request().headers()['access-control-request-headers'] ?? '*' }
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
      const target = url.pathname === '/functions/v1/shop-assistant' ? endpoint + '/' : url.href
      const result = await route.fetch({ url: target, maxRedirects: 0 })
      return route.fulfill({ response: result, headers: { ...result.headers(), ...headers } })
    }
    if (url.origin !== origin) return route.abort()
    const path = ['/', '/login'].includes(url.pathname) ? '/index.html' : url.pathname
    if (!assets.has(path)) return route.fulfill({ status: 404 })
    const contentType = path.endsWith('.js') ? 'text/javascript' : path.endsWith('.css') ? 'text/css' : 'text/html'
    return route.fulfill({ body: assets.get(path), contentType })
  })
  const click = text => page.getByRole('button', { name: text, exact: true }).click()
  const show = text => page.getByText(text, { exact: false }).first().waitFor()
  const panel = page.locator('#sf-panel')
  let welcome
  async function snapshot(name) {
    const viewport = page.viewportSize()
    const style = await page.addStyleTag({ content: `
      .sf-chat { top: 0; bottom: auto; left: 0; right: auto; }
      .sf-panel,.sf-log { max-height: none!important; height: auto!important; overflow: visible!important }
      ${name === '05-withdrawal' ? '.sf-log > .sf-received:has(~ .sf-received), .sf-log > .sf-sent:has(~ .sf-sent) {display:none}' : ''}
      ${name === '03-consent' ? '.sf-log > .sf-received,.sf-log > .sf-sent {display:none}' : ''}
    ` })
    try {
      await page.setViewportSize({ width: 390, height: 2300 })
      return await panel.screenshot({ animations: 'disabled', mask: [panel.locator('[name=email]')] })
    } finally {
      await style.evaluate(element => element.remove())
      await page.setViewportSize(viewport)
    }
  }
  async function evidence(name) {
    if (!capture) return
    assert.equal(new URL(page.url()).pathname, '/')
    assert.equal(await panel.locator('input[type=password]').count(), 0)
    const shot = await snapshot(name)
    mkdirSync('docs/evidence', { recursive: true })
    writeFileSync('docs/evidence/' + name + '.png', shot)
  }
  async function open() {
    await page.click('.sf-launcher')
    if (capture && !welcome) welcome = await snapshot('welcome')
    await page.click('.sf-welcome .sf-primary')
    await page.fill('[name=firstName]', 'Asha')
    await page.fill('[name=phone]', '9876543210')
    if (capture && !welcome.done) {
      const form = await snapshot('form')
      const combined = await page.evaluate(async images => {
        const parts = await Promise.all(images.map(async src => {
          const image = new Image()
          image.src = 'data:image/png;base64,' + src
          await image.decode()
          return image
        }))
        const canvas = document.createElement('canvas')
        canvas.width = parts[0].width + parts[1].width + 16
        canvas.height = Math.max(...parts.map(image => image.height))
        const ctx = canvas.getContext('2d')
        ctx.fillStyle = '#f5f5f5'
        ctx.fillRect(0, 0, canvas.width, canvas.height)
        ctx.drawImage(parts[0], 0, 0)
        ctx.drawImage(parts[1], parts[0].width + 16, 0)
        return canvas.toDataURL().split(',')[1]
      }, [welcome, form].map(image => image.toString('base64')))
      mkdirSync('docs/evidence', { recursive: true })
      writeFileSync('docs/evidence/01-welcome.png', Buffer.from(combined, 'base64'))
      welcome.done = true
    }
    await page.click('.sf-details button')
    await click('My preferences')
  }
  stage = 'customer login'
  page.on('pageerror', e => console.log('Browser error type', e.name))
  page.on('response', r => {
    if (r.url().startsWith(api)) console.log('Local API response', r.status(), new URL(r.url()).pathname)
  })
  await page.goto(origin + '/login')
  stage = 'login form'
  await page.fill('input[type=email]', credentials.email)
  await page.fill('input[type=password]', credentials.password)
  await page.click('.auth-submit-button')
  stage = 'login redirect'
  await page.waitForURL(origin + '/')
  if (demo) {
    async function recommend(expected) {
      await page.fill('.sf-composer input', 'Similar shirts')
      await page.click('.sf-send')
      await page.locator('.sf-product').last().waitFor()
      await page.locator('.sf-typing').waitFor({ state: 'hidden' })
      const cards = page.locator('.sf-products').last().locator('a[href^="/product/"]')
      assert.deepEqual(await cards.evaluateAll(links => links.map(link => Number(link.pathname.split('/').pop()))), expected)
      if (demo) await page.waitForTimeout(3500)
    }
    async function saveBudget(value) {
      await page.fill('.sf-preferences input', value)
      await click('Review')
      await show('May I save this')
      if (value === '1100 – 1300') await evidence('03-consent')
      await click('Yes, save')
      await show('Saved for future chats.')
      await page.locator('.sf-preferences strong').waitFor()
    }
    stage = 'baseline recommendations'
    await open()
    await click('My preferences')
    await recommend([1, 2, 3, 4])
    await evidence('02-recommendations')
    stage = 'consent and save'
    await click('My preferences')
    await page.selectOption('.sf-preferences select', 'budget')
    await saveBudget('1100 – 1300')
    stage = 'refresh and personalised recommendations'
    await page.reload()
    await open()
    await show('Budget · ₹1100 – ₹1300')
    await click('My preferences')
    await recommend([3, 4, 5, 6])
    await evidence('04-personalisation')
    stage = 'budget update'
    await click('My preferences')
    await click('Update')
    await saveBudget('1200 – 1300')
    await click('My preferences')
    await recommend([4, 5, 6])
    stage = 'withdrawal and restored recommendations'
    await click('My preferences')
    await click('Withdraw')
    await show('Preference withdrawn')
    if (!capture) await click('My preferences')
    await recommend([1, 2, 3, 4])
    if (capture) {
      await evidence('05-withdrawal')
    }
    console.log('Demo passed: baseline, consent, refresh, updated budget, withdrawal and restored results')
  } else {
  stage = 'consent and save'
  await open()
  await page.selectOption('.sf-preferences select', 'colours')
  await page.fill('.sf-preferences input', 'Blue')
  await click('Review')
  await show('May I save this')
  await click('No, thanks')
  assert.equal(await page.locator('.sf-preferences strong').count(), 0)
  await click('My preferences')
  await page.selectOption('.sf-preferences select', 'colours')
  await page.fill('.sf-preferences input', 'Blue')
  await click('Review')
  await click('Yes, save')
  await show('Colours · Blue')
  stage = 'refresh'
  await page.reload()
  await open()
  await show('Colours · Blue')
  stage = 'update'
  await click('Update')
  await page.fill('.sf-preferences input', 'Green')
  await click('Review')
  await click('Yes, save')
  await show('Colours · Green')
  stage = 'new conversation'
  await click('End chat')
  await page.click('.sf-welcome .sf-primary')
  await page.fill('[name=firstName]', 'Asha')
  await page.fill('[name=phone]', '9876543210')
  await page.click('.sf-details button')
  await click('My preferences')
  await show('Colours · Green')
  stage = 'withdrawal'
  await click('Withdraw')
  await show('Preference withdrawn')
  await page.reload()
  await open()
  await show('What would you like me to remember?')
  console.log('Browser consent, cancellation, save, refresh, update, new conversation and withdrawal passed')
  }
} catch {
  console.log('Browser test failed at ' + stage)
  process.exitCode = 1
} finally {
  await browser.close()
}
