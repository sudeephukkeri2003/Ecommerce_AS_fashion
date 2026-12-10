export const categories = [
  { slug: 'men', name: 'Men', number: '01' },
  { slug: 'women', name: 'Women', number: '02' },
  { slug: 'kids', name: 'Kids', number: '03' },
  { slug: 'watches', name: 'Watches', number: '04' },
  { slug: 'bags', name: 'Bags', number: '05' },
  { slug: 'footwear', name: 'Footwear', number: '06' },
]

export function formatPrice(price) {
  return `₹${price.toLocaleString('en-IN')}`
}