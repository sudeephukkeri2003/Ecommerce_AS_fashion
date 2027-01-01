import { toCatalogProduct } from '../data/productCatalog.js'

const normalized = value => String(value ?? '').trim().toLowerCase()
const sameOption = (left, right) => normalized(left.size) === normalized(right.size) &&
  normalized(left.color) === normalized(right.color)

export function cartIntent(text, products, previous) {
  const checkout = /\bcheck[ -]?out\b|\b(?:payment|payments|pay|simulate (?:success|failure))\b|\b(?:how (?:do|can) i|how to|help me) (?:place|complete) (?:an?|my|the) order\b/i.test(text)
  const otherTask = /\b(?:track|dispatched|delivered|compare|similar|alternatives?|notify|restock|enquir(?:y|ies|e)|inquir(?:y|ies|e)|refund|return)\b|\b(?:payment|order) status\b/i.test(text)
  if (checkout && !otherTask) {
    return {
      checkout: true,
      cart: true,
      text: 'Review the cart saved on this browser. It’s shared across accounts on this device. Check the items and quantities before continuing.',
    }
  }
  if (/^(?:show|view|check|open|see|what(?:'s| is) in|how much is|what is in)?\s*(?:my|the)?\s*(?:cart|shopping bag|bag)(?:\s+(?:total|items|contents))?[?.!]*$/i.test(text)) {
    return { text: 'Here’s the cart saved on this browser. It’s shared across accounts on this device.', cart: true }
  }
  if (!/\badd\b.*\b(?:cart|bag)\b/i.test(text)) return null
  const names = products.filter(item => normalized(item.name) && normalized(text).includes(normalized(item.name)))
  const choices = names.length ? names : previous
  const quantity = text.match(/\badd\s+(\d+)\b/i)?.[1] ?? '1'
  return choices?.length
    ? { text: 'Choose the item and quantity, then review before adding.', cartChoices: choices, quantity }
    : { text: 'Choose a product from the catalogue or a chat product card first.', link: '/category/all', label: 'Browse collections' }
}

export function prepareAddition(row, option, quantity, items) {
  if (!row || row.status !== 'active' || row.available !== true) throw new Error('This product is unavailable.')
  if (!Number.isSafeInteger(quantity) || quantity < 1) throw new Error('Enter a positive whole quantity.')
  if (!Array.isArray(row.variants)) throw new Error('The product options could not be verified.')
  const product = toCatalogProduct(row)
  const variants = product.variants.filter(v => sameOption(v, option))
  if (product.variants.length ? variants.length !== 1 : option.size || option.color) {
    throw new Error('This size or colour is unavailable. Choose another option.')
  }
  const variant = variants[0]
  const size = variant?.size || undefined
  const color = variant?.color || undefined
  const stock = variant ? variant.stock : row.stock_quantity
  const price = variant?.price ?? row.sale_price ?? row.price ?? row.regular_price
  if (!Number.isFinite(price) || price <= 0) throw new Error('The selling price could not be verified.')
  if (!Number.isSafeInteger(stock) || stock <= 0 || !Number.isSafeInteger(row.stock_quantity) ||
      row.stock_quantity < stock || row.stock_status === 'out_of_stock') {
    throw new Error('This selection is unavailable or out of stock.')
  }
  const selectedVariantId = variant?.sku || `${size ?? ''}-${color ?? ''}`
  const existing = items.filter(item => item.id === product.id && sameOption(option, {
    size: item.selectedSize, color: item.selectedColor,
  }))
  const line = existing[0]
  if (existing.length > 1 || (line && (line.price !== price || line.selectedVariantId !== selectedVariantId ||
      line.selectedSize !== size || line.selectedColor !== color || line.selectedVariantStock !== stock ||
      !Number.isSafeInteger(line.quantity) || line.quantity < 1))) {
    throw new Error('The existing cart line differs from the catalogue. Review it in your cart first.')
  }
  const already = line?.quantity ?? 0
  if (already + quantity > stock) throw new Error(`Only ${stock} in stock, including ${already} already in your cart.`)
  return {
    product: { ...product, price, selectedSize: size, selectedColor: color, selectedVariantId, selectedVariantStock: stock },
    quantity, already,
  }
}
