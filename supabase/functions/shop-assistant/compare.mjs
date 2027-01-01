const targets = new Set(['http://127.0.0.1:57721', 'http://supabase_kong_spy-chatbot-catalogue-disposable:8000'])
const clean = value => typeof value === 'string' ? value.trim() : ''
const price = value => Number.isFinite(value) && value > 0 ? value : null
const stock = value => Number.isSafeInteger(value) && value >= 0 ? value : null

function describe(row) {
  const selling = price(row.sale_price ?? row.price ?? row.regular_price)
  const original = [row.regular_price, row.original_price].find(value => price(value) > selling)
  const attributes = {}
  for (const key of ['material', 'fabric', 'fit', 'pattern', 'weight', 'dimensions']) {
    attributes[key] = clean(row.attributes?.[key]) || null
  }
  const variants = Array.isArray(row.variants) ? row.variants.map(v => ({
    size: clean(v?.size), color: clean(v?.color), price: price(v?.price ?? selling), quantity: stock(v?.stock),
  })) : []
  return {
    id: row.id, name: row.name, brand: clean(row.brand), price: selling,
    originalPrice: selling ? original ?? null : null, quantity: stock(row.stock_quantity),
    sizes: Array.isArray(row.sizes) ? row.sizes.map(clean).filter(Boolean) : [],
    colors: Array.isArray(row.colors) ? row.colors.map(clean).filter(Boolean) : [],
    variants, attributes,
  }
}

export async function compare(message, history, url, headers, send) {
  const direct = /\bcompare\b|\bvs\.?\s|\bversus\b/i.test(message)
  const prior = history.at(-1)?.parts[0].text.match(/(?:^|\n)Comparison: (.+)$/)
  const newSearch = /\b(show|find|search|browse|recommend|suggest|looking for)\b/i.test(message)
  const follow = prior && !newSearch && /\b(cheaper|cheapest|expensive|price|cost|stock|available|sizes?|colou?rs?|brand|fabric|fit|material|pattern|weight|dimensions|first|second|both|which|them|these|those)\b/i.test(message)
  if (!direct && !follow) return
  if (!targets.has(url)) return { reply: 'Comparison is unavailable for this catalogue.' }
  const terms = direct
    ? message.replace(/^.*?\bcompare\s+/i, '').replace(/[?.!]+$/, '').split(/\s+(?:and|with|to|versus|vs\.?)\s+|\s*,\s*/i)
    : prior[1].split(' | ')
  const names = [...new Set(terms.map(t => t.trim().toLowerCase()).filter(Boolean))]
  if (names.length < 2 || names.length > 4) return { reply: 'Please give two to four product names, separated by “and”.' }
  const query = new URLSearchParams({
    select: 'id,name,brand,price,sale_price,regular_price,original_price,stock_quantity,variants,attributes,colors,sizes,status,available',
    status: 'eq.active', available: 'eq.true', order: 'id.asc', limit: '100',
  })
  const matches = names.map(() => [])
  let cursor
  while (true) {
    if (cursor !== undefined) query.set('id', 'gt.' + cursor)
    const response = await send(url + '/rest/v1/products?' + query, { headers })
    if (!response.ok) throw new Error('Catalogue unavailable')
    const rows = await response.json()
    if (!Array.isArray(rows)) throw new Error('Invalid catalogue')
    if (!rows.length) break
    for (const row of rows) {
      if (!Number.isSafeInteger(row.id) || row.status !== 'active' || row.available !== true) continue
      const name = clean(row.name).toLowerCase()
      names.forEach((term, i) => {
        if (name === term || (direct && name.includes(term))) matches[i].push(row)
      })
    }
    const last = rows.at(-1).id
    if (!Number.isSafeInteger(last) || last <= cursor) throw new Error('Invalid catalogue page')
    cursor = last
  }
  const chosen = matches.map((list, i) => {
    const exact = list.filter(row => clean(row.name).toLowerCase() === names[i])
    const candidates = exact.length ? exact : list
    return candidates.length === 1 ? candidates[0] : null
  })
  if (chosen.some(row => !row) || new Set(chosen.map(row => row.id)).size !== names.length) {
    return { reply: 'I couldn’t identify distinct products. Please use the full names from the product cards.' }
  }
  const comparison = chosen.map(describe)
  const label = 'Comparison: ' + comparison.map(p => p.name).join(' | ')
  let answer = ''
  if (follow && /cheaper|cheapest|lowest|less expensive/i.test(message)) {
    const minimum = Math.min(...comparison.map(p => p.price))
    const cheapest = comparison.filter(p => p.price === minimum)
    answer = comparison.some(p => !p.price) ? 'Selling price unavailable for at least one product.'
      : 'Lowest listed price: ' + cheapest.map(p => p.name).join(', ') + ' at ₹' + minimum + '.'
  }
  return { comparison, reply: [answer, label].filter(Boolean).join('\n') }
}
