import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { categories, formatPrice } from '../data/products.js'
import { toCatalogProduct } from '../data/productCatalog.js'
import { supabase } from '../supabaseClient.js'

const IMAGE_BUCKET = 'product-images'
const MAX_IMAGE_SIZE = 5 * 1024 * 1024
const MAX_IMAGES = 8
const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif']
const PAGE_SIZE = 10

const blankForm = () => ({
  name: '',
  description: '',
  category: categories[0].slug,
  subcategory: '',
  brand: '',
  sku: '',
  hsnCode: '',
  regularPrice: '',
  salePrice: '',
  costPrice: '',
  taxRate: '',
  stockQuantity: '1',
  lowStockThreshold: '5',
  status: 'active',
  available: true,
  attributes: {
    material: '',
    fabric: '',
    pattern: '',
    fit: '',
    weight: '',
    dimensions: '',
  },
  variants: [],
})

function getStoredImages(product) {
  if (Array.isArray(product.images) && product.images.length) {
    return product.images.filter((image) => image && image.url)
  }

  return product.image ? [{ url: product.image, path: null }] : []
}

function getProductForm(product, costPrice = '') {
  const mapped = toCatalogProduct(product)
  const base = blankForm()

  return {
    ...base,
    name: mapped.name || '',
    description: mapped.description,
    category: mapped.category || categories[0].slug,
    subcategory: mapped.productType || '',
    brand: mapped.brand || '',
    sku: mapped.sku || '',
    hsnCode: mapped.hsn_code || '',
    regularPrice: String(mapped.regularPrice || ''),
    salePrice: mapped.sale_price ? String(mapped.sale_price) : '',
    costPrice: costPrice === null ? '' : String(costPrice || ''),
    taxRate: mapped.tax_rate === null || mapped.tax_rate === undefined
      ? ''
      : String(mapped.tax_rate),
    stockQuantity: String(mapped.stockQuantity),
    lowStockThreshold: String(mapped.low_stock_threshold ?? 5),
    status: mapped.status,
    available: mapped.available,
    attributes: { ...base.attributes, ...(mapped.attributes || {}) },
    variants: mapped.variants.map((variant) => ({
      size: variant.size || '',
      color: variant.color || '',
      sku: variant.sku || '',
      price: variant.price === null || variant.price === undefined
        ? ''
        : String(variant.price),
      stock: String(variant.stock ?? 0),
    })),
  }
}

async function removeUnreferencedProductImages(images, excludedProductId) {
  const candidates = images.filter((image) => image.path && image.url)
  if (!candidates.length) return null

  let query = supabase.from('products').select('id,image_url,images')
  if (excludedProductId) query = query.neq('id', excludedProductId)
  const { data, error: queryError } = await query
  if (queryError) return queryError

  const referencedUrls = new Set()
  for (const product of data || []) {
    if (product.image_url) referencedUrls.add(product.image_url)
    if (Array.isArray(product.images)) {
      product.images.forEach((image) => {
        if (image?.url) referencedUrls.add(image.url)
      })
    }
  }

  const paths = candidates
    .filter((image) => !referencedUrls.has(image.url))
    .map((image) => image.path)
  if (!paths.length) return null

  const { error: removeError } = await supabase.storage
    .from(IMAGE_BUCKET)
    .remove(paths)
  return removeError
}

function AdminListingsPage({ onProductChanged, onProductDeleted }) {
  const [listings, setListings] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [deletingId, setDeletingId] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [form, setForm] = useState(blankForm)
  const [images, setImages] = useState([])
  const [editingId, setEditingId] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [sortOrder, setSortOrder] = useState('newest')
  const [page, setPage] = useState(1)
  const [uploadProgress, setUploadProgress] = useState(null)
  const fileInputRef = useRef(null)
  const savingRef = useRef(false)
  const previewUrls = useRef(new Set())
  const initialImages = useRef([])

  useEffect(() => {
    let active = true
    const ownedPreviewUrls = previewUrls.current

    async function loadListings() {
      const [{ data, error: productsError }, { data: costs, error: costsError }] =
        await Promise.all([
          supabase.from('products').select('*').order('created_at', { ascending: false }),
          supabase.from('product_admin_details').select('product_id,cost_price'),
        ])

      if (!active) return

      if (productsError) {
        setError(`Could not load products. ${productsError.message}`)
      } else if (costsError) {
        setError(`Could not load admin-only cost prices. ${costsError.message}`)
      } else {
        const costByProductId = new Map(
          (costs || []).map((item) => [item.product_id, item.cost_price])
        )
        setListings((data || []).map((product) => ({
          ...toCatalogProduct(product),
          costPrice: costByProductId.get(product.id) ?? null,
        })))
      }

      setLoading(false)
    }

    loadListings()

    return () => {
      active = false
      ownedPreviewUrls.forEach((url) => URL.revokeObjectURL(url))
      ownedPreviewUrls.clear()
    }
  }, [])

  const lowStockCount = listings.filter((product) =>
    Number(product.stock_quantity ?? product.stockQuantity) <=
      Number(product.low_stock_threshold ?? 5)
  ).length

  const filteredListings = useMemo(() => {
    const query = search.trim().toLowerCase()
    const filtered = listings.filter((product) => {
      const matchesSearch = !query || [
        product.name,
        product.sku,
        product.brand,
        product.category,
        product.productType,
      ].some((value) => String(value || '').toLowerCase().includes(query))
      const matchesCategory =
        categoryFilter === 'all' || product.category === categoryFilter
      const matchesStatus =
        statusFilter === 'all' || product.status === statusFilter
      return matchesSearch && matchesCategory && matchesStatus
    })

    if (sortOrder === 'oldest') {
      return [...filtered].sort(
        (a, b) => new Date(a.created_at) - new Date(b.created_at)
      )
    }
    if (sortOrder === 'price-low') {
      return [...filtered].sort((a, b) => a.price - b.price)
    }
    if (sortOrder === 'price-high') {
      return [...filtered].sort((a, b) => b.price - a.price)
    }
    if (sortOrder === 'name') {
      return [...filtered].sort((a, b) => a.name.localeCompare(b.name))
    }
    return [...filtered].sort(
      (a, b) => new Date(b.created_at) - new Date(a.created_at)
    )
  }, [categoryFilter, listings, search, sortOrder, statusFilter])

  const pageCount = Math.max(1, Math.ceil(filteredListings.length / PAGE_SIZE))
  const pageListings = filteredListings.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  function updateForm(event) {
    const { name, value, type, checked } = event.target
    setForm((current) => ({
      ...current,
      [name]: type === 'checkbox' ? checked : value,
    }))
  }

  function updateAttribute(event) {
    const { name, value } = event.target
    setForm((current) => ({
      ...current,
      attributes: { ...current.attributes, [name]: value },
    }))
  }

  function updateVariant(index, key, value) {
    setForm((current) => ({
      ...current,
      variants: current.variants.map((variant, variantIndex) =>
        variantIndex === index ? { ...variant, [key]: value } : variant
      ),
    }))
  }

  function addVariant() {
    setForm((current) => ({
      ...current,
      variants: [
        ...current.variants,
        { size: '', color: '', sku: '', price: '', stock: '0' },
      ],
    }))
  }

  function removeVariant(index) {
    setForm((current) => ({
      ...current,
      variants: current.variants.filter((_, variantIndex) => variantIndex !== index),
    }))
  }

  function chooseFiles(event) {
    const chosenFiles = Array.from(event.target.files || [])
    event.target.value = ''

    if (images.length + chosenFiles.length > MAX_IMAGES) {
      setError(`A product can have up to ${MAX_IMAGES} images.`)
      return
    }

    const invalidFile = chosenFiles.find((file) =>
      !ALLOWED_IMAGE_TYPES.includes(file.type) || file.size > MAX_IMAGE_SIZE
    )
    if (invalidFile) {
      setError(
        `${invalidFile.name} is not a supported image or exceeds the 5 MB limit. Use JPG, PNG, WebP or AVIF.`
      )
      return
    }

    setError('')
    const nextImages = chosenFiles.map((file) => {
      const previewUrl = URL.createObjectURL(file)
      previewUrls.current.add(previewUrl)
      return { file, url: previewUrl, path: null, previewUrl }
    })
    setImages((current) => [...current, ...nextImages])
  }

  function releasePreviewImages() {
    images.forEach((image) => {
      if (image.previewUrl) {
        URL.revokeObjectURL(image.previewUrl)
        previewUrls.current.delete(image.previewUrl)
      }
    })
  }

  function removeImage(index) {
    setImages((current) => {
      const removed = current[index]
      if (removed?.previewUrl) {
        URL.revokeObjectURL(removed.previewUrl)
        previewUrls.current.delete(removed.previewUrl)
      }
      return current.filter((_, imageIndex) => imageIndex !== index)
    })
  }

  function moveImage(index, direction) {
    setImages((current) => {
      const target = index + direction
      if (target < 0 || target >= current.length) return current
      const reordered = [...current]
      ;[reordered[index], reordered[target]] = [reordered[target], reordered[index]]
      return reordered
    })
  }

  function startNewProduct(product = null) {
    releasePreviewImages()
    setError('')
    setSuccess('')
    setEditingId('')
    const copiedImages = product
      ? getStoredImages(product).map((image) => ({ url: image.url, path: null }))
      : []
    setImages(copiedImages)
    initialImages.current = []
    if (product) {
      setForm({
        ...getProductForm(product, ''),
        name: `${product.name} Copy`,
        sku: '',
      })
    } else {
      setForm(blankForm())
    }
    setShowForm(true)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function editProduct(product) {
    releasePreviewImages()
    setError('')
    setSuccess('')
    setEditingId(product.id)
    setForm(getProductForm(product, product.costPrice))
    const storedImages = getStoredImages(product)
    setImages(storedImages)
    initialImages.current = storedImages
    setShowForm(true)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function closeForm() {
    if (saving) return
    releasePreviewImages()
    setShowForm(false)
    setEditingId('')
    setForm(blankForm())
    setImages([])
  }

  async function uploadPendingImages(productId) {
    const pending = images.filter((image) => image.file)
    const uploaded = []
    setUploadProgress({ completed: 0, total: pending.length, currentName: '' })

    try {
      for (const [index, image] of pending.entries()) {
        const extension = image.file.name.split('.').pop()?.toLowerCase() || 'jpg'
        const path = `${productId}/${crypto.randomUUID()}.${extension}`
        setUploadProgress({
          completed: index,
          total: pending.length,
          currentName: image.file.name,
        })
        const { data, error: uploadError } = await supabase.storage
          .from(IMAGE_BUCKET)
          .upload(path, image.file, {
            cacheControl: '3600',
            contentType: image.file.type,
            upsert: false,
          })

        if (uploadError) throw uploadError
        const { data: publicUrlData } = supabase.storage
          .from(IMAGE_BUCKET)
          .getPublicUrl(data.path)
        uploaded.push({ url: publicUrlData.publicUrl, path: data.path })
        setUploadProgress({
          completed: index + 1,
          total: pending.length,
          currentName: '',
        })
      }
    } catch (uploadError) {
      if (uploaded.length) {
        const { error: cleanupError } = await supabase.storage
          .from(IMAGE_BUCKET)
          .remove(uploaded.map((image) => image.path))
        if (cleanupError) {
          throw new Error(`Image upload failed: ${uploadError.message}. Uploaded files could not be cleaned up: ${cleanupError.message}`)
        }
      }
      throw uploadError
    } finally {
      setUploadProgress(null)
    }

    let uploadedIndex = 0
    return images.map((image) => {
      if (!image.file) return { url: image.url, path: image.path || null }
      const result = uploaded[uploadedIndex]
      uploadedIndex += 1
      return result
    })
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (savingRef.current) return
    setError('')
    setSuccess('')

    const regularPrice = Number(form.regularPrice)
    const salePrice = form.salePrice === '' ? null : Number(form.salePrice)
    const stockQuantity = Number(form.stockQuantity)
    const lowStockThreshold = Number(form.lowStockThreshold)
    const cleanVariants = form.variants.map((variant) => ({
      size: variant.size.trim() || null,
      color: variant.color.trim() || null,
      sku: variant.sku.trim() || null,
      price: variant.price === '' ? null : Number(variant.price),
      stock: Number(variant.stock),
    }))

    if (!form.name.trim() || !form.subcategory.trim()) {
      setError('Product name and subcategory are required.')
      return
    }
    if (!Number.isFinite(regularPrice) || regularPrice <= 0) {
      setError('Regular price must be greater than zero.')
      return
    }
    if (
      salePrice !== null &&
      (!Number.isFinite(salePrice) || salePrice <= 0 || salePrice > regularPrice)
    ) {
      setError('Sale price must be greater than zero and cannot exceed regular price.')
      return
    }
    if (!Number.isInteger(stockQuantity) || stockQuantity < 0) {
      setError('Stock quantity must be a whole number greater than or equal to zero.')
      return
    }
    if (!Number.isInteger(lowStockThreshold) || lowStockThreshold < 0) {
      setError('Low stock warning must be a whole number greater than or equal to zero.')
      return
    }
    const costPrice = form.costPrice === '' ? null : Number(form.costPrice)
    if (costPrice !== null && (!Number.isFinite(costPrice) || costPrice < 0)) {
      setError('Cost price must be zero or greater.')
      return
    }
    const taxRate = form.taxRate === '' ? null : Number(form.taxRate)
    if (taxRate !== null && (!Number.isFinite(taxRate) || taxRate < 0 || taxRate > 100)) {
      setError('Tax / GST must be between zero and 100 percent.')
      return
    }
    if (images.length === 0) {
      setError('Upload at least one product image before saving.')
      return
    }
    if (cleanVariants.some((variant) =>
      !Number.isInteger(variant.stock) || variant.stock < 0 ||
      (variant.price !== null && (!Number.isFinite(variant.price) || variant.price <= 0))
    )) {
      setError('Variant stock must be a whole number and variant prices must be greater than zero.')
      return
    }

    savingRef.current = true
    setSaving(true)
    let uploadedPaths = []
    let productSaved = false
    let savedImagesForProduct = []
    let savedProductRecord = null
    const uploadFolderId = editingId || crypto.randomUUID()
    let productId = editingId || null

    try {
      const savedImages = await uploadPendingImages(uploadFolderId)
      savedImagesForProduct = savedImages
      uploadedPaths = savedImages
        .filter((image) => images.some((current) => current.file && current.url !== image.url))
        .map((image) => image.path)

      const colors = [...new Set(cleanVariants.map((variant) => variant.color).filter(Boolean))]
      const sizes = [...new Set(cleanVariants.map((variant) => variant.size).filter(Boolean))]
      const activePrice = salePrice ?? regularPrice
      const totalStock = cleanVariants.length
        ? cleanVariants.reduce((total, variant) => total + variant.stock, 0)
        : stockQuantity
      const productPayload = {
        ...(editingId ? { id: editingId } : {}),
        name: form.name.trim(),
        description: form.description.trim() || null,
        product_type: form.subcategory.trim(),
        subcategory: form.subcategory.trim(),
        category: form.category,
        brand: form.brand.trim() || null,
        sku: form.sku.trim() || null,
        hsn_code: form.hsnCode.trim() || null,
        price: activePrice,
        original_price: regularPrice,
        regular_price: regularPrice,
        sale_price: salePrice,
        image_url: savedImages[0]?.url,
        images: savedImages,
        colors,
        sizes,
        attributes: Object.fromEntries(
          Object.entries(form.attributes).filter(([, value]) => value.trim())
        ),
        variants: cleanVariants,
        tax_rate: taxRate,
        stock_quantity: totalStock,
        stock_status: totalStock > 0 ? 'in_stock' : 'out_of_stock',
        available: form.available,
        low_stock_threshold: lowStockThreshold,
        status: form.status,
      }

      const { data, error: saveError } = await supabase
        .from('products')
        .upsert(productPayload)
        .select('*')
        .single()

      if (saveError) throw saveError
      productSaved = true
      productId = data.id
      savedProductRecord = {
        ...toCatalogProduct(data),
        costPrice,
      }

      const costResult = costPrice === null
        ? await supabase.from('product_admin_details').delete().eq('product_id', productId)
        : await supabase.from('product_admin_details').upsert({
            product_id: productId,
            cost_price: costPrice,
          })

      if (costResult.error) {
        throw new Error(`Product saved, but its admin-only cost price could not be saved: ${costResult.error.message}`)
      }

      const savedProduct = savedProductRecord

      if (editingId) {
        const remainingUrls = new Set(savedImages.map((image) => image.url))
        const removedImages = initialImages.current.filter(
          (image) => image.path && !remainingUrls.has(image.url)
        )
        const removeError = await removeUnreferencedProductImages(removedImages, productId)
        if (removeError) {
          setError(`Product saved, but removed image files could not be deleted: ${removeError.message}`)
        }
      }

      setListings((current) => {
        const existing = current.some((product) => product.id === savedProduct.id)
        return existing
          ? current.map((product) => product.id === savedProduct.id ? savedProduct : product)
          : [savedProduct, ...current]
      })
      onProductChanged(savedProduct)
      setSuccess(editingId ? 'Product changes saved.' : 'Product created successfully.')
      setShowForm(false)
      setEditingId('')
      setForm(blankForm())
      releasePreviewImages()
      setImages([])
      initialImages.current = []
    } catch (saveError) {
      if (productSaved) {
        setListings((current) => {
          const exists = current.some((product) => product.id === productId)
          return exists
            ? current.map((product) => product.id === productId ? savedProductRecord : product)
            : [savedProductRecord, ...current]
        })
        onProductChanged(savedProductRecord)
        setEditingId(productId)
        releasePreviewImages()
        setImages(savedImagesForProduct)
        initialImages.current = savedImagesForProduct
        setError(saveError.message || 'Product saved, but additional product data could not be saved.')
      } else if (uploadedPaths.length) {
        const { error: cleanupError } = await supabase.storage
          .from(IMAGE_BUCKET)
          .remove(uploadedPaths)
        if (cleanupError) {
          setError(`${saveError.message}. Uploaded images could not be cleaned up: ${cleanupError.message}`)
        } else {
          setError(saveError.message)
        }
      } else {
        setError(saveError.message || 'Could not save this product.')
      }
    } finally {
      savingRef.current = false
      setSaving(false)
      setUploadProgress(null)
    }
  }

  async function deleteProduct(product) {
    if (!window.confirm(`Delete "${product.name}"? This cannot be undone.`)) return

    setDeletingId(product.id)
    setError('')
    setSuccess('')
    const { error: deleteError } = await supabase
      .from('products')
      .delete()
      .eq('id', product.id)

    if (deleteError) {
      setError(`Could not delete ${product.name}. ${deleteError.message}`)
      setDeletingId('')
      return
    }

    const removeError = await removeUnreferencedProductImages(
      getStoredImages(product),
      product.id
    )
    if (removeError) {
      setError(`Product deleted, but its image files could not be removed: ${removeError.message}`)
    }

    setListings((current) => current.filter((item) => item.id !== product.id))
    onProductDeleted(product.id)
    setSuccess('Product deleted.')
    setDeletingId('')
  }

  const stats = [
    { label: 'Total Products', value: listings.length },
    { label: 'Active', value: listings.filter((product) => product.status === 'active').length },
    { label: 'Drafts', value: listings.filter((product) => product.status === 'draft').length },
    { label: 'Out of Stock', value: listings.filter((product) => product.status === 'out_of_stock').length },
    { label: 'Low Stock', value: lowStockCount },
  ]

  return (
    <main className="admin-listings-page">
      <header className="admin-listings-heading">
        <div>
          <p className="detail-eyebrow">SPY FASHIONS / STORE MANAGEMENT</p>
          <h1>Product Management</h1>
          <p>Manage your product catalog, inventory and storefront listings.</p>
        </div>
        <div className="admin-heading-actions">
          <Link className="admin-back-link" to="/admin">Dashboard</Link>
          <button className="primary-button" type="button" onClick={() => startNewProduct()}>
            + Add New Product
          </button>
        </div>
      </header>

      <section className="product-stat-grid" aria-label="Product totals">
        {stats.map((stat) => (
          <article className="product-stat-card" key={stat.label}>
            <span>{stat.label}</span>
            <strong>{loading ? '…' : stat.value}</strong>
          </article>
        ))}
      </section>

      {error && <p className="listing-message is-error" role="alert">{error}</p>}
      {success && <p className="listing-message is-success" role="status">{success}</p>}

      {showForm && (
        <form className="product-editor" onSubmit={handleSubmit}>
          <div className="product-editor-heading">
            <div>
              <p className="detail-eyebrow">{editingId ? 'UPDATE LISTING' : 'NEW LISTING'}</p>
              <h2>{editingId ? 'Edit product' : 'Add a product'}</h2>
            </div>
            <button type="button" className="admin-text-button" onClick={closeForm} disabled={saving}>
              Close
            </button>
          </div>

          <section className="product-form-section">
            <h3>Basic information</h3>
            <div className="product-form-grid">
              <label>
                Product name *
                <input name="name" value={form.name} onChange={updateForm} required maxLength={160} />
              </label>
              <label>
                Category *
                <select name="category" value={form.category} onChange={updateForm} required>
                  {categories.map((category) => (
                    <option key={category.slug} value={category.slug}>{category.name}</option>
                  ))}
                </select>
              </label>
              <label>
                Subcategory *
                <input name="subcategory" value={form.subcategory} onChange={updateForm} required placeholder="Shirts, dresses, sneakers…" />
              </label>
              <label>
                Brand
                <input name="brand" value={form.brand} onChange={updateForm} />
              </label>
              <label>
                SKU / product code
                <input name="sku" value={form.sku} onChange={updateForm} maxLength={80} />
              </label>
              <label>
                HSN code
                <input name="hsnCode" value={form.hsnCode} onChange={updateForm} />
              </label>
              <label className="product-form-full">
                Product description
                <textarea name="description" value={form.description} onChange={updateForm} rows="4" />
              </label>
            </div>
          </section>

          <section className="product-form-section">
            <h3>Pricing and inventory</h3>
            <div className="product-form-grid">
              <label>
                Regular price (₹) *
                <input name="regularPrice" type="number" min="0.01" step="0.01" value={form.regularPrice} onChange={updateForm} required />
              </label>
              <label>
                Sale price (₹)
                <input name="salePrice" type="number" min="0.01" step="0.01" value={form.salePrice} onChange={updateForm} />
              </label>
              <label>
                Cost price (admin only, ₹)
                <input name="costPrice" type="number" min="0" step="0.01" value={form.costPrice} onChange={updateForm} />
              </label>
              <label>
                Tax / GST (%)
                <input name="taxRate" type="number" min="0" max="100" step="0.01" value={form.taxRate} onChange={updateForm} />
              </label>
              <label>
                Stock quantity *
                <input name="stockQuantity" type="number" min="0" step="1" value={form.stockQuantity} onChange={updateForm} required />
              </label>
              <label>
                Stock status
                <input
                  value={(form.variants.length
                    ? form.variants.reduce((total, variant) => total + Number(variant.stock || 0), 0)
                    : Number(form.stockQuantity)) > 0 ? 'In stock' : 'Out of stock'}
                  readOnly
                />
              </label>
              <label>
                Low stock warning at
                <input name="lowStockThreshold" type="number" min="0" step="1" value={form.lowStockThreshold} onChange={updateForm} />
              </label>
              <label>
                Product status *
                <select name="status" value={form.status} onChange={updateForm}>
                  <option value="active">Active</option>
                  <option value="draft">Draft</option>
                  <option value="out_of_stock">Out of Stock</option>
                </select>
              </label>
              <label className="product-checkbox-label">
                <input name="available" type="checkbox" checked={form.available} onChange={updateForm} />
                Available for purchase
              </label>
            </div>
          </section>

          <section className="product-form-section">
            <div className="product-section-heading">
              <div>
                <h3>Product images</h3>
                <p>JPG, PNG, WebP or AVIF. Max 5 MB each, up to {MAX_IMAGES} images.</p>
              </div>
              <button
                className="secondary-button"
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={images.length >= MAX_IMAGES}
              >
                Upload images
              </button>
            </div>
            <input
              ref={fileInputRef}
              className="visually-hidden"
              type="file"
              accept="image/jpeg,image/png,image/webp,image/avif"
              multiple
              onChange={chooseFiles}
            />
            {images.length ? (
              <div className="product-image-manager">
                {images.map((image, index) => (
                  <article className="product-image-preview" key={`${image.path || image.url}-${index}`}>
                    <img src={image.url} alt={`Product image ${index + 1}`} />
                    {index === 0 && <span className="main-image-label">Main image</span>}
                    <div className="image-preview-actions">
                      <button type="button" aria-label="Move image earlier" onClick={() => moveImage(index, -1)} disabled={index === 0}>↑</button>
                      <button type="button" aria-label="Move image later" onClick={() => moveImage(index, 1)} disabled={index === images.length - 1}>↓</button>
                      <button type="button" aria-label={`Remove image ${index + 1}`} onClick={() => removeImage(index)}>Remove</button>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <button className="image-dropzone" type="button" onClick={() => fileInputRef.current?.click()}>
                Choose product images to preview and upload
              </button>
            )}
            {uploadProgress && uploadProgress.total > 0 && (
              <div className="image-upload-progress" role="status">
                <span>
                  {uploadProgress.currentName
                    ? `Uploading ${uploadProgress.currentName}`
                    : 'Finishing image uploads'}
                </span>
                <progress value={uploadProgress.completed} max={uploadProgress.total} />
                <small>{uploadProgress.completed} of {uploadProgress.total} images uploaded</small>
              </div>
            )}
          </section>

          <section className="product-form-section">
            <h3>Product attributes</h3>
            <div className="product-form-grid">
              {[
                ['material', 'Material'],
                ['fabric', 'Fabric'],
                ['pattern', 'Pattern'],
                ['fit', 'Fit'],
                ['weight', 'Weight'],
                ['dimensions', 'Dimensions'],
              ].map(([name, label]) => (
                <label key={name}>
                  {label}
                  <input name={name} value={form.attributes[name]} onChange={updateAttribute} />
                </label>
              ))}
            </div>
          </section>

          <section className="product-form-section">
            <div className="product-section-heading">
              <div>
                <h3>Variants</h3>
                <p>Set size, color, optional price, SKU and stock per variant.</p>
              </div>
              <button className="secondary-button" type="button" onClick={addVariant}>+ Add variant</button>
            </div>
            {form.variants.length > 0 && (
              <div className="variant-editor-list">
                {form.variants.map((variant, index) => (
                  <div className="variant-editor-row" key={`variant-${index}`}>
                    <label>Size<input value={variant.size} onChange={(event) => updateVariant(index, 'size', event.target.value)} /></label>
                    <label>Color<input value={variant.color} onChange={(event) => updateVariant(index, 'color', event.target.value)} /></label>
                    <label>SKU<input value={variant.sku} onChange={(event) => updateVariant(index, 'sku', event.target.value)} /></label>
                    <label>Price (₹)<input type="number" min="0.01" step="0.01" value={variant.price} onChange={(event) => updateVariant(index, 'price', event.target.value)} /></label>
                    <label>Stock<input type="number" min="0" step="1" value={variant.stock} onChange={(event) => updateVariant(index, 'stock', event.target.value)} /></label>
                    <button className="admin-text-button is-danger" type="button" onClick={() => removeVariant(index)}>Remove</button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {error && <p className="listing-message is-error" role="alert">{error}</p>}
          <div className="product-form-actions">
            <button className="primary-button" type="submit" disabled={saving}>
              {saving ? 'Saving product…' : editingId ? 'Save changes' : 'Create product'}
            </button>
            <button className="secondary-button" type="button" onClick={closeForm} disabled={saving}>Cancel</button>
          </div>
        </form>
      )}

      <section className="product-table-section" aria-labelledby="product-table-title">
        <div className="product-table-title-row">
          <div>
            <p className="detail-eyebrow">CATALOG</p>
            <h2 id="product-table-title">All products</h2>
          </div>
          <span>{filteredListings.length} products</span>
        </div>
        <div className="product-filter-bar">
          <label>
            <span className="visually-hidden">Search products</span>
            <input type="search" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1) }} placeholder="Search name, SKU or brand" />
          </label>
          <label>
            <span className="visually-hidden">Filter by category</span>
            <select value={categoryFilter} onChange={(event) => { setCategoryFilter(event.target.value); setPage(1) }}>
              <option value="all">All categories</option>
              {categories.map((category) => <option key={category.slug} value={category.slug}>{category.name}</option>)}
            </select>
          </label>
          <label>
            <span className="visually-hidden">Filter by product status</span>
            <select value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setPage(1) }}>
              <option value="all">All statuses</option>
              <option value="active">Active</option>
              <option value="draft">Draft</option>
              <option value="out_of_stock">Out of Stock</option>
            </select>
          </label>
          <label>
            <span className="visually-hidden">Sort products</span>
            <select value={sortOrder} onChange={(event) => { setSortOrder(event.target.value); setPage(1) }}>
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              <option value="price-low">Price: low to high</option>
              <option value="price-high">Price: high to low</option>
              <option value="name">Product name</option>
            </select>
          </label>
        </div>

        {loading ? (
          <p className="admin-table-message">Loading products…</p>
        ) : filteredListings.length === 0 ? (
          <p className="admin-table-message">No products match these filters.</p>
        ) : (
          <>
            <div className="product-table-scroll">
              <table className="product-admin-table">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>SKU</th>
                    <th>Category</th>
                    <th>Price</th>
                    <th>Stock</th>
                    <th>Status</th>
                    <th><span className="visually-hidden">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {pageListings.map((product) => (
                    <tr key={product.id}>
                      <td>
                        <div className="admin-product-cell">
                          <img src={product.image} alt="" loading="lazy" />
                          <div>
                            <strong>{product.name}</strong>
                            <span>{product.brand || product.productType}</span>
                          </div>
                        </div>
                      </td>
                      <td>{product.sku || '—'}</td>
                      <td>{categories.find((category) => category.slug === product.category)?.name || product.category}</td>
                      <td>{formatPrice(product.price)}</td>
                      <td>
                        <span className={product.stockQuantity <= Number(product.low_stock_threshold ?? 5) ? 'stock-low' : ''}>
                          {product.stockQuantity}
                        </span>
                      </td>
                      <td><span className={`product-status status-${product.status}`}>{product.status === 'out_of_stock' ? 'Out of Stock' : product.status}</span></td>
                      <td>
                        <div className="admin-product-actions">
                          <button type="button" onClick={() => editProduct(product)}>Edit</button>
                          <button type="button" onClick={() => startNewProduct(product)}>Duplicate</button>
                          <button type="button" className="is-danger" onClick={() => deleteProduct(product)} disabled={deletingId === product.id}>
                            {deletingId === product.id ? 'Deleting…' : 'Delete'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {pageCount > 1 && (
              <nav className="product-pagination" aria-label="Product pages">
                <button type="button" onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={page === 1}>Previous</button>
                <span>Page {page} of {pageCount}</span>
                <button type="button" onClick={() => setPage((current) => Math.min(pageCount, current + 1))} disabled={page === pageCount}>Next</button>
              </nav>
            )}
          </>
        )}
      </section>
    </main>
  )
}

export default AdminListingsPage
