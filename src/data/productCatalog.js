export function toCatalogProduct(product) {
  const images = Array.isArray(product.images)
    ? product.images.filter((image) => image && typeof image.url === 'string')
    : []
  const variants = Array.isArray(product.variants) ? product.variants : []
  const variantColors = variants.map((variant) => variant.color).filter(Boolean)
  const variantSizes = variants.map((variant) => variant.size).filter(Boolean)
  const price = Number(product.sale_price ?? product.price ?? product.regular_price)
  const originalPrice = Number(product.regular_price ?? product.original_price ?? price)

  return {
    ...product,
    image: product.image || product.image_url || images[0]?.url || '',
    images,
    variants,
    description: product.description || '',
    productType: product.subcategory || product.product_type || '',
    price,
    originalPrice,
    regularPrice: originalPrice,
    salePrice: Number(product.sale_price ?? product.price ?? originalPrice),
    rating: product.rating === null || product.rating === undefined
      ? null
      : Number(product.rating),
    stockQuantity: Number(product.stock_quantity ?? product.stock ?? 0),
    status: product.status || 'active',
    available: product.available ?? true,
    colors: variantColors.length
      ? [...new Set(variantColors)]
      : Array.isArray(product.colors) ? product.colors : [],
    sizes: variantSizes.length
      ? [...new Set(variantSizes)]
      : Array.isArray(product.sizes) ? product.sizes : [],
  }
}
