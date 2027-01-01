const colours = 'blue|black|red|green|yellow|white|pink|purple|brown|orange|grey|gray|beige|navy|maroon|gold|silver|teal|olive'

export function preferences(history, message, saved = {}) {
  const filters = { ...saved }
  for (const text of [...history.filter(turn => turn.role === 'user').map(turn => turn.parts[0].text), message]) {
    const value = text.toLowerCase()
    if (/\b(?:reset|clear|forget) (?:all |my )?preferences\b/.test(value)) {
      for (const key of Object.keys(filters)) delete filters[key]
      continue
    }
    // An apostrophe after a word marks a contraction or possessive, not an opening quote.
    const size = value.match(/\bsize\s+(?:is\s+)?['"‘“]?(x*[sl]|m|small|medium|large|free|one size|\d+[\w-]*)\b/)?.[1] ??
      value.match(/(?<!\w['’])\b(xx?s|s|m|l|x{1,3}l)\b/)?.[1]
    const color = value.match(new RegExp('\\b(' + colours + ')\\b', 'g'))?.at(-1)
    const brand = value.match(/\b(?:brand(?: is| to)?|by|from)\s+([\w-]+)/)?.[1]
    const category = value.match(/\b(?:women|men|kids|boys|girls|unisex)\b/)?.[0] ?? value.match(/\bcategory(?: is| to)?\s+([\w-]+)/)?.[1]
    const budget = value.match(/\b(under|below|budget(?: is| of| to)?|up to|within|maximum|max|at most)\s*(?:₹|rs\.?|inr)?\s*([\d,]+(?:\.\d+)?)/)
    if (size) filters.size = size
    if (color) filters.color = color
    if (brand && !['the', 'my', 'any', 'is', 'do', 'what', 'you', 'price', 'size', 'colour', 'color', 'low', 'high', 'this', 'that', 'another'].includes(brand)) filters.brand = brand
    if (category) filters.category = category
    if (budget) {
      const amount = Number(budget[2].replaceAll(',', ''))
      if (Number.isFinite(amount)) filters.maxPrice = /^(under|below)$/.test(budget[1]) ? Math.max(0, amount - 0.01) : amount
    }
    if (/\b(?:any|different|another|other) colou?r\b/.test(value)) delete filters.color
    if (/\bany brand\b/.test(value)) delete filters.brand
    if (/\bany size\b/.test(value)) delete filters.size
    if (/\bany category\b/.test(value)) delete filters.category
    if (/\b(?:no budget|any price|no price limit)\b/.test(value)) delete filters.maxPrice
  }
  return filters
}
