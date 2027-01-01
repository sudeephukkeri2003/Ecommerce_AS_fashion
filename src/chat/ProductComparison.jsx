import { Link } from 'react-router-dom'
import { formatPrice } from '../data/products.js'
import './ProductComparison.css'

const unavailable = 'Unavailable'
const money = price => price > 0 ? formatPrice(price) : unavailable
const stock = quantity => quantity == null ? unavailable : quantity ? quantity + ' in stock' : 'Out of stock'
const options = (product, field, fallback) => {
  const values = product.variants.length
    ? product.variants.filter(v => v.quantity > 0).map(v => v[field])
    : product.quantity > 0 ? product[fallback] : []
  return [...new Set(values.filter(Boolean))].join(', ') || unavailable
}

export default function ProductComparison({ products, onClose }) {
  const fields = [
    ['Brand', p => p.brand || unavailable],
    ['Selling price', p => money(p.price)],
    ['Original price', p => money(p.originalPrice)],
    ['Stock', p => stock(p.quantity)],
    ['Sizes in stock', p => options(p, 'size', 'sizes')],
    ['Colours in stock', p => options(p, 'color', 'colors')],
    ['Variants', p => p.variants.length ? p.variants.map((v, index) => (
      <span key={index}>{[v.size, v.color, money(v.price), stock(v.quantity)].filter(Boolean).join(' · ')}</span>
    )) : unavailable],
    ...Object.keys(products[0].attributes).map(key => [key, p => p.attributes[key] || unavailable]),
  ]
  return (
    <div className="sf-comparison" tabIndex={0} role="region" aria-label="Product comparison">
      <table>
        <thead><tr><th scope="col">Product</th>{products.map(p => (
          <th key={p.id} scope="col">{p.name}<Link to={`/product/${p.id}`} onClick={onClose}>View Details</Link></th>
        ))}</tr></thead>
        <tbody>{fields.map(([label, render]) => (
          <tr key={label}><th scope="row">{label}</th>{products.map(p => <td key={p.id}>{render(p)}</td>)}</tr>
        ))}</tbody>
      </table>
    </div>
  )
}
