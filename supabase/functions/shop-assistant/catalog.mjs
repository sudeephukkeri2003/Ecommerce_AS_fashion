const fields = ['name', 'keyword', 'category', 'subcategory', 'productType', 'brand', 'size', 'color']
const normalize = value => typeof value === 'string' ? value.trim().toLowerCase() : ''
const invalid = () => { throw new Error('Invalid search') }

// Canonicalize garment words only. Brand, audience and variant filters stay exact.
const garments = new Set(['shirt', 't shirt', 'hoodie', 'jacket', 'sweater', 'blouse', 'cardigan',
  'dress', 'top', 'trouser', 'jean', 'shorts', 'sweatshirt'])
const genericTypes = new Set(['clothing', 'apparel', 'kidswear'])
const clothingCategories = new Set(['men', 'women', 'kids', 'boys', 'girls', 'unisex'])
const accessoryTypes = new Set(['watch', 'watches', 'footwear', 'shoe', 'shoes', 'sneakers', 'bag', 'bags', 'accessories'])
function terms(value) {
  return normalize(value).replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim()
    .replace(/\btshirts?\b/g, 't shirt')
    .split(' ').map(word => {
      if (word === 'dresses') return 'dress'
      return word.endsWith('s') && garments.has(word.slice(0, -1)) ? word.slice(0, -1) : word
    }).join(' ')
}

function contains(value, phrase) {
  return phrase && (' ' + terms(value) + ' ').includes(' ' + phrase + ' ')
}

// "Dress" is a garment query, but "dress watch" names an accessory.
function compatibleGarment(row, filter) {
  if (![filter.keyword, filter.name, filter.productType, filter.subcategory]
    .some(value => value && garments.has(terms(value).split(' ').at(-1)))) return true
  const category = terms(row.category)
  const type = terms(row.product_type)
  const subcategory = terms(row.subcategory)
  if ([category, type, subcategory].some(value => accessoryTypes.has(value))) return false
  if (category) return clothingCategories.has(category) || genericTypes.has(category) || garments.has(category)
  return [type, subcategory].some(value => genericTypes.has(value) || garments.has(value))
}

function matchesType(row, field, value) {
  const wanted = terms(value)
  const stored = terms(row[field])
  if (wanted && stored === wanted) return true
  if (!genericTypes.has(stored) || !garments.has(wanted)) return false
  const other = field === 'product_type' ? row.subcategory : row.product_type
  return contains(row.name, wanted) || contains(other, wanted)
}

export function validate(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) invalid()
  const filters = {}
  for (const [key, value] of Object.entries(input)) {
    if (fields.includes(key)) {
      if (!normalize(value) || value.length > 80) invalid()
      filters[key] = normalize(value)
    } else if (key === 'minPrice' || key === 'maxPrice') {
      if (!Number.isFinite(value) || value < 0) invalid()
      filters[key] = value
    } else if (key === 'inStockOnly' && typeof value === 'boolean') {
      filters[key] = value
    } else invalid()
  }
  if (filters.minPrice > filters.maxPrice) invalid()
  return filters
}

export function match(row, f) {
  if (row.status !== 'active' || row.available !== true || !normalize(row.name)) return
  if (!compatibleGarment(row, f)) return
  if (f.name && !contains(row.name, terms(f.name))) return
  if (f.keyword) {
    const keyword = terms(f.keyword)
    const values = [row.name, row.subcategory, row.product_type]
    if (!garments.has(keyword)) values.push(row.description, row.category, row.brand)
    if (!values.some(value => contains(value, keyword))) return
  }
  if (f.productType && !matchesType(row, 'product_type', f.productType)) return
  if (f.subcategory && !matchesType(row, 'subcategory', f.subcategory)) return
  if (f.category && normalize(row.category) !== f.category) return
  if (f.brand && normalize(row.brand) !== f.brand) return
  if (!Array.isArray(row.variants) || !Number.isSafeInteger(row.stock_quantity) || row.stock_quantity < 0) return
  const base = row.sale_price ?? row.price ?? row.regular_price
  const variants = row.variants.length > 0
  if (!variants && (f.size || f.color)) return
  const options = variants ? row.variants : [{ stock: row.stock_quantity }]
  const matches = []
  for (const option of options) {
    if (!option || (f.size && normalize(option.size) !== f.size) ||
        (f.color && normalize(option.color) !== f.color)) continue
    const price = option.price ?? base
    const quantity = option.stock
    if (!Number.isFinite(price) || price <= 0 || price < f.minPrice || price > f.maxPrice ||
        !Number.isSafeInteger(quantity) || quantity < 0 || quantity > row.stock_quantity) continue
    if (quantity > 0 && row.stock_status === 'out_of_stock') continue
    if (!quantity && f.inStockOnly !== false) continue
    matches.push({ price, quantity, size: normalize(option.size) || null, color: normalize(option.color) || null })
  }
  matches.sort((a, b) => Number(b.quantity > 0) - Number(a.quantity > 0) || a.price - b.price)
  if (!matches.length) return
  const image = [row.image, row.image_url, ...(Array.isArray(row.images) ? row.images.map(item => item?.url) : [])]
    .find(value => typeof value === 'string' && value.trim())
  const originalPrice = [row.regular_price, row.original_price]
    .find(value => Number.isFinite(value) && value > matches[0].price)
  return {
    id: row.id, name: row.name, category: row.category, ...matches[0],
    brand: typeof row.brand === 'string' ? row.brand.trim() : null,
    image: image?.trim() ?? null, originalPrice: originalPrice ?? null,
    variants: variants ? matches : [],
  }
}

export async function search(url, headers, input, send) {
  const filters = validate(input)
  const query = new URLSearchParams({
    select: 'id,name,description,category,subcategory,product_type,brand,image,image_url,images,sale_price,price,regular_price,original_price,stock_quantity,stock_status,status,available,variants',
    status: 'eq.active', available: 'eq.true', order: 'id.asc', limit: '100',
  })
  if (filters.inStockOnly !== false) query.set('stock_quantity', 'gt.0')
  const results = new Map()
  let cursor
  while (results.size < 4) {
    if (cursor !== undefined) query.set('id', 'gt.' + cursor)
    const response = await send(url + '/rest/v1/products?' + query, { headers })
    if (!response.ok) throw new Error('Catalogue unavailable')
    const rows = await response.json()
    if (!Array.isArray(rows)) throw new Error('Invalid catalogue')
    if (!rows.length) break
    for (const row of rows) {
      if (!Number.isSafeInteger(row.id) || !Array.isArray(row.variants)) throw new Error('Invalid catalogue')
      const product = match(row, filters)
      if (product && !results.has(row.id)) results.set(row.id, product)
      if (results.size === 4) break
    }
    const last = rows.at(-1).id
    if (cursor !== undefined && last <= cursor) throw new Error('Invalid pagination')
    cursor = last
  }
  return [...results.values()]
}
