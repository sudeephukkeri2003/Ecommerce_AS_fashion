export const labels = {
  language: 'Language', size_and_fit: 'Size and fit', interests: 'Interests',
  categories: 'Categories', brands: 'Brands', colours: 'Colours', styles: 'Styles', budget: 'Budget',
}

export function describe(row) {
  if (row.purpose === 'budget') return '₹' + Number(row.budget_min_inr) + ' – ₹' + Number(row.budget_max_inr)
  if (row.purpose === 'size_and_fit') return Object.entries(row.size_preferences)
    .map(([key, value]) => key.replace('_', ' ') + ': ' + value).join(' · ')
  return row.language ?? row.shopping_values.join(', ')
}

export function choice(purpose, input) {
  const value = input.trim()
  if (!value) return null
  if (purpose === 'language') return value.length <= 32 ? { language: value } : null
  if (purpose === 'budget') {
    const range = value.replace(/[₹,]/g, '').match(/^(?:(\d+(?:\.\d{1,2})?)\s*(?:-|–|to)\s*)?(\d+(?:\.\d{1,2})?)$/i)
    if (!range) return null
    const min = Number(range[1] ?? 0)
    const max = Number(range[2])
    return min <= max && max <= 1000000 ? { min, max } : null
  }
  if (purpose === 'size_and_fit') {
    const size = {}
    for (const part of value.split(/[,·]/)) {
      const item = part.trim().toLowerCase()
      const fit = item.match(/^(?:fit:\s*)?(slim|regular|relaxed|oversized)(?: fit)?$/)
      if (fit) { size.fit = fit[1]; continue }
      const match = item.match(/^(?:(top|bottom|shoe)\s+)?(?:size:?\s*)?(xxs|xs|s|m|l|xl|xxl|xxxl|[1-9]\d?(?:\.5)?)$/)
      if (!match || (match[1] === 'shoe' ? !/^\d/.test(match[2]) : match[2].includes('.'))) return null
      size[match[1] ? match[1] + '_size' : 'size'] = match[2].toUpperCase()
    }
    return { size }
  }
  const values = value.split(',').map(item => item.trim())
  return values.length <= 30 && values.every(Boolean) && values.join(',').length <= 1500 ? { values } : null
}

export function suggestion(text, saved) {
  const match = text.trim().match(/^(?:please )?(?:remember|save|update|change|set|i prefer|i like|my|i wear|i enjoy)\s+(?:my )?(?:(?:preferred|favourite|favorite) )?(language|size(?: and fit)?|fit|interests?|categor(?:y|ies)|brands?|colou?rs?|styles?|budget)\s*(?:is |are |to |: *)?(.+)$/i)
  const size = text.match(/^(?:i wear |i am |i'm )?(?:a )?size\s+([\w.]+(?:,\s*\w+ fit)?)$/i)
  const colour = text.match(/^i (?:like|prefer|love) (blue|black|red|green|yellow|white|pink|purple|brown|orange|grey|gray|beige|navy|maroon|gold|silver|teal|olive)$/i)
  const language = text.match(/^(?:please )?(?:speak|reply|chat) in ([\p{L} ]+)$/iu)
  const field = match?.[1].toLowerCase()
  const purpose = size ? 'size_and_fit' : colour ? 'colours' : language ? 'language' :
    field?.startsWith('categor') ? 'categories' : field?.startsWith('colo') ? 'colours' :
      field?.startsWith('size') || field === 'fit' ? 'size_and_fit' :
        ['interest', 'style', 'brand'].includes(field) ? field + 's' : field
  const value = size?.[1] ?? colour?.[1] ?? language?.[1] ?? match?.[2]
  if (!Object.hasOwn(labels, purpose) || !choice(purpose, value)) return null
  const current = saved.find(row => row.purpose === purpose)
  if (current && JSON.stringify(choice(purpose, describe(current))) === JSON.stringify(choice(purpose, value))) return null
  return { purpose, value }
}
