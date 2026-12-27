const fields = ['name', 'keyword', 'category', 'subcategory', 'productType', 'brand', 'size', 'color']
const normalize = value => typeof value === 'string' ? value.trim().toLowerCase() : ''
const invalid = () => { throw new Error('Invalid search') }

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
  if (f.name && !normalize(row.name).includes(f.name)) return
  if (f.keyword && ![row.name, row.description, row.category, row.subcategory, row.product_type, row.brand]
    .some(value => normalize(value).includes(f.keyword))) return
  for (const key of ['category', 'subcategory', 'productType', 'brand']) {
    if (f[key] && normalize(row[key === 'productType' ? 'product_type' : key]) !== f[key]) return
  }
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
