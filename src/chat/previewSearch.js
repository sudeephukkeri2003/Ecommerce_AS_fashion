const samples = [
  { name: 'Cotton shirt', price: 950, quantity: 8 },
  { name: 'Linen shirt', price: 1450, quantity: 3 },
  { name: 'Denim jacket', price: 1800, quantity: 0 },
]

export function previewSearch(message) {
  const words = message.toLowerCase().match(/[a-z]+/g) ?? []
  return samples.filter(product =>
    product.name.toLowerCase().split(' ').some(word =>
      words.includes(word) || words.includes(word + 's')
    )
  )
}
