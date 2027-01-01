import { match } from './catalog.mjs'
import { preferences } from './preferences.mjs'

const local = new Set(['http://127.0.0.1:57721', 'http://supabase_kong_spy-chatbot-catalogue-disposable:8000'])
const norm = value => typeof value === 'string' ? value.trim().toLowerCase() : ''
const same = (a, b) => Boolean(norm(a) && norm(a) === norm(b))
const words = value => norm(value).split(/[^\p{L}\p{N}]+/u)
const plural = (text, value) => Boolean(value && (text.includes(value) || text.includes(value + 's')))
const fields = ['fabric', 'material', 'fit', 'pattern']
const unavailable = 'No suitable in-stock alternatives found.'

async function catalogue(url, headers, send) {
  const query = new URLSearchParams({
    select: 'id,name,brand,category,subcategory,product_type,attributes,price,sale_price,regular_price,original_price,stock_quantity,stock_status,status,available,variants,image,image_url,images',
    status: 'eq.active', available: 'eq.true', order: 'id.asc', limit: '100',
  })
  const rows = new Map()
  let cursor
  while (true) {
    if (cursor !== undefined) query.set('id', 'gt.' + cursor)
    const response = await send(url + '/rest/v1/products?' + query, { headers })
    if (!response.ok) throw new Error('Catalogue unavailable')
    const page = await response.json()
    if (!Array.isArray(page)) throw new Error('Invalid catalogue')
    if (!page.length) break
    for (const row of page) {
      if (Number.isSafeInteger(row.id) && row.status === 'active' && row.available === true) rows.set(row.id, row)
    }
    const last = page.at(-1).id
    if (!Number.isSafeInteger(last) || last <= cursor) throw new Error('Invalid catalogue page')
    cursor = last
  }
  return [...rows.values()]
}

function reference(rows, message, history) {
  const named = rows.filter(row => norm(row.name) && norm(message).includes(norm(row.name)))
  if (named.length) return named.length === 1 ? { row: named[0] } : {}
  const previous = history.at(-1)?.parts[0].text ?? ''
  const original = previous.match(/^Recommendations for ([^\n]+)/)?.[1]
  if (original && /\bwhat else do you recommend\b/i.test(message)) {
    return { row: rows.find(item => item.name === original) }
  }
  const lines = previous.split('\n').filter(line => line.includes(' · ₹'))
  const position = /\b(second|2nd)\b/i.test(message) ? 1 : /\b(third|3rd)\b/i.test(message) ? 2
    : /\b(fourth|4th)\b/i.test(message) ? 3 : 0
  const [name, ...details] = (lines[position] ?? '').split(' · ')
  const row = rows.find(item => item.name === name)
  if (!row) return {}
  const selected = match(row, {})?.variants.find(v => (!v.color || details.includes(v.color)) &&
    (!v.size || details.includes(v.size)) && details.includes('₹' + v.price))
  return { row, selected }
}

function similar(source, row, product, base) {
  const type = same(source.product_type, row.product_type)
  const subcategory = same(source.subcategory, row.subcategory)
  if (!type && !subcategory) return null
  const category = same(source.category, row.category)
  const brand = same(source.brand, row.brand)
  const attributes = fields.filter(k => same(source.attributes?.[k], row.attributes?.[k])).length
  const overlap = product.variants.some(v => base.variants.some(b => same(v.size, b.size) && same(v.color, b.color)))
  const exact = category && type && (!norm(source.subcategory) || subcategory) &&
    (!norm(source.brand) || brand) && fields.every(k => !norm(source.attributes?.[k]) || same(source.attributes[k], row.attributes?.[k]))
  return { exact, score: Number(category) * 8 + Number(type) * 4 + Number(subcategory) * 3 +
    Number(brand) * 2 + attributes + Number(overlap) }
}

export async function recommend(message, history, url, headers, send, preferred = preferences(history, message)) {
  const text = norm(message)
  const previous = history.at(-1)?.parts[0].text ?? ''
  const request = /\b(similar|alternatives?|cheaper|something else|what else do you recommend|another colou?r|different colou?r)\b/.test(text)
  const follow = previous.startsWith('Recommendations') && /\b(stock|sizes?|colou?rs?|available|price|first|second|third|fourth)\b/.test(text) &&
    !/\b(show|find|browse|search)\b/.test(text)
  if ((!request && !follow) || !local.has(url)) return
  const rows = await catalogue(url, headers, send)
  const { row: source, selected } = reference(rows, message, history)
  const base = source && match(source, {})
  const cheaper = /\b(cheaper|less expensive|lower price)\b/.test(text)
  const other = /\b(another|different|other) colou?r\b/.test(text)
  const type = rows.map(row => norm(row.product_type)).find(value => plural(words(text), value))
  if (!base && (!type || cheaper || other || follow)) {
    return { reply: 'Which product should I use? Please give its name or select a product from the previous results.' }
  }
  const budget = text.match(/(?:under|below|budget(?: of)?|up to|within|maximum|max|at most)\s*(?:₹|rs\.?|inr)?\s*([\d,]+(?:\.\d+)?)/)
  const size = text.match(/\bsize\s+([\w-]+)/)?.[1] ?? text.match(/\b(xs|xxs|s|m|l|xl|xxl|xxxl)\b/)?.[1]
  const color = text.match(/\bcolou?r\s+(?!to\b|for\b|of\b|in\b|and\b)([a-z]+)/)?.[1] ?? text.match(/\b(blue|black|red|green|yellow|white|pink|purple|brown|orange|grey|gray|beige|navy|maroon|gold|silver)\b/)?.[1]
  const filters = follow && !request ? { size, color } : { ...preferred }
  if (other) delete filters.color
  const baseline = selected ?? base
  const candidates = []
  for (const row of rows) {
    if (row.id === source?.id || (type && !same(type, row.product_type))) continue
    const product = match(row, filters)
    if (!product) continue
    const eligible = option => (!/^(under|below)/.test(budget?.[0]) || option.price < filters.maxPrice) &&
      (!cheaper || option.price < baseline.price) &&
      (!other || (option.color && baseline.color && !same(option.color, baseline.color)))
    if (product.variants.length) {
      product.variants = product.variants.filter(eligible)
      if (!product.variants.length) continue
      Object.assign(product, product.variants[0])
      if (product.originalPrice <= product.price) product.originalPrice = null
    } else if (!eligible(product)) continue
    const rank = source ? similar(source, row, product, base) : { exact: true, score: 0 }
    if (!rank) continue
    candidates.push({ product, ...rank, distance: Math.abs(product.price - (baseline?.price ?? 0)) })
  }
  if (follow && !request) {
    const variants = base.variants.length ? base.variants : [base]
    const matches = variants.filter(v => (!size || v.size === size) && (!color || v.color === color))
    const reply = matches.length ? matches.map(v => [source.name, v.size, v.color, '₹' + v.price, v.quantity + ' in stock'].filter(Boolean).join(' · ')).join('\n')
      : 'That size or colour is unavailable for ' + source.name + '.'
    return { reply: 'Recommendations for ' + source.name + '\n' + reply, products: matches.length ? [match(source, filters)] : [] }
  }
  candidates.sort((a, b) => Number(b.exact) - Number(a.exact) || b.score - a.score || a.distance - b.distance || a.product.id - b.product.id)
  const best = candidates.slice(0, 4)
  if (!best.length) return { reply: (filters.size || filters.color ? 'No suitable alternatives are available in the requested size or colour.' : unavailable) +
    ' Try another colour or brand, or adjust your budget.' }
  const reply = best.map(({ product: p, exact }) => [p.name, p.size, p.color, '₹' + p.price, p.quantity + ' in stock',
    exact ? 'Exact match on known criteria' : 'Approximate alternative'].filter(Boolean).join(' · '))
  return { reply: ['Recommendations' + (source ? ' for ' + source.name : ''), ...reply].join('\n'), products: best.map(item => item.product) }
}
