-- SPY FASHIONS demo catalog: adds 10 sample products to each of the six
-- storefront categories (60 total). Existing products are never updated or
-- deleted. Re-running this file skips rows whose DEMO-* SKU already exists.
-- These are active storefront listings with placeholder images/details and
-- sample stock. Replace or remove them before accepting real orders.

begin;

with demo_categories(category, category_label, image_url, product_names) as (
  values
    ('men', 'Men', '/images/demo-men.svg', array[
      'Everyday Cotton Crew T-Shirt', 'Classic Oxford Casual Shirt', 'Essential Zip Hoodie',
      'Relaxed Fit Chino Trousers', 'Lightweight Bomber Jacket', 'Textured Polo Shirt',
      'Straight Fit Denim Jeans', 'Soft Knit Crew Sweater', 'Weekend Printed Shirt', 'Classic Cotton Shorts'
    ]::text[]),
    ('women', 'Women', '/images/demo-women.svg', array[
      'Everyday Cotton T-Shirt', 'Relaxed Fit Blouse', 'Soft Knit Cardigan',
      'Classic Straight Leg Jeans', 'Lightweight Summer Dress', 'Tailored Wide Leg Trousers',
      'Textured Polo Top', 'Casual Denim Jacket', 'Printed Weekend Shirt', 'Comfort Lounge Set'
    ]::text[]),
    ('kids', 'Kids', '/images/demo-kids.svg', array[
      'Everyday Cotton T-Shirt', 'Comfy Jogger Trousers', 'Soft Zip Hoodie',
      'Playtime Printed Shirt', 'Lightweight Jacket', 'Cotton Shorts',
      'Cozy Knit Sweater', 'Casual Denim Jeans', 'School Day Polo Shirt', 'Weekend Outfit Set'
    ]::text[]),
    ('watches', 'Watches', '/images/demo-watches.svg', array[
      'Minimal Analog Watch', 'Everyday Classic Watch', 'Modern Mesh Watch',
      'Sport Dial Watch', 'Slim Dress Watch', 'Two Tone Analog Watch',
      'Everyday Leather Strap Watch', 'Minimal Steel Watch', 'Classic Roman Dial Watch', 'Contemporary Chronograph Watch'
    ]::text[]),
    ('bags', 'Bags', '/images/demo-bags.svg', array[
      'Everyday Canvas Tote', 'Compact Crossbody Bag', 'Classic Day Backpack',
      'Structured Shoulder Bag', 'Lightweight Travel Duffel', 'Daily Zip Pouch',
      'Minimal Laptop Sleeve', 'Weekend Shopper Bag', 'Utility Sling Bag', 'Classic Card Holder'
    ]::text[]),
    ('footwear', 'Footwear', '/images/demo-footwear.svg', array[
      'Everyday Low Top Sneakers', 'Classic Casual Loafers', 'Comfort Running Shoes',
      'Minimal Canvas Trainers', 'Weekend Slip On Shoes', 'Everyday Walking Sneakers',
      'Classic Lace Up Shoes', 'Lightweight Sport Trainers', 'Casual Everyday Slides', 'Retro Court Sneakers'
    ]::text[])
),
demo_rows as (
  select
    c.category,
    c.category_label,
    c.image_url,
    product_name,
    item_number::integer as item_number,
    case c.category
      when 'watches' then 'Watches'
      when 'bags' then 'Bags'
      when 'footwear' then 'Shoes'
      when 'kids' then 'Kidswear'
      else 'Clothing'
    end as product_type,
    (case c.category
      when 'watches' then 1299
      when 'bags' then 899
      when 'footwear' then 1099
      when 'kids' then 399
      when 'women' then 699
      else 599
    end + (item_number::integer - 1) * 100)::numeric as regular_price,
    (case c.category
      when 'watches' then 999
      when 'bags' then 699
      when 'footwear' then 849
      when 'kids' then 299
      when 'women' then 549
      else 449
    end + (item_number::integer - 1) * 80)::numeric as sale_price
  from demo_categories c
  cross join lateral unnest(c.product_names) with ordinality as products(product_name, item_number)
)
insert into public.products (
  name, description, product_type, subcategory, category, brand, sku,
  price, original_price, regular_price, sale_price,
  image_url, images, colors, sizes, attributes, variants,
  stock, stock_quantity, stock_status, low_stock_threshold, available, status
)
select
  'Demo | ' || category_label || ' ' || product_name,
  'SAMPLE DEMO LISTING. Placeholder product details and image for catalog testing. Replace this listing with real product information, photographs, pricing and stock before accepting customer orders.',
  product_type,
  product_type,
  category,
  'SPY FASHIONS DEMO',
  'DEMO-' || upper(category) || '-' || lpad(item_number::text, 3, '0'),
  sale_price,
  regular_price,
  regular_price,
  sale_price,
  image_url,
  jsonb_build_array(jsonb_build_object('url', image_url, 'path', null)),
  case category
    when 'watches' then array['Gold', 'Black']::text[]
    when 'bags' then array['Tan', 'Black']::text[]
    when 'footwear' then array['White', 'Black']::text[]
    when 'women' then array['Black', 'Cream']::text[]
    when 'kids' then array['Blue', 'White']::text[]
    else array['Black', 'White']::text[]
  end,
  case category
    when 'watches' then array['One Size']::text[]
    when 'bags' then array['One Size']::text[]
    when 'footwear' then array['6', '7', '8', '9', '10']::text[]
    when 'kids' then array['4-5Y', '6-7Y', '8-9Y']::text[]
    else array['S', 'M', 'L', 'XL']::text[]
  end,
  jsonb_build_object('demo', true, 'image_note', 'Placeholder category artwork'),
  case category
    when 'watches' then jsonb_build_array(jsonb_build_object('size', 'One Size', 'color', 'Gold', 'sku', 'DEMO-' || upper(category) || '-' || lpad(item_number::text, 3, '0') || '-OS', 'price', sale_price, 'stock', 10))
    when 'bags' then jsonb_build_array(jsonb_build_object('size', 'One Size', 'color', 'Tan', 'sku', 'DEMO-' || upper(category) || '-' || lpad(item_number::text, 3, '0') || '-OS', 'price', sale_price, 'stock', 10))
    when 'footwear' then jsonb_build_array(
      jsonb_build_object('size', '6', 'color', 'White', 'sku', 'DEMO-' || upper(category) || '-' || lpad(item_number::text, 3, '0') || '-6', 'price', sale_price, 'stock', 2),
      jsonb_build_object('size', '7', 'color', 'White', 'sku', 'DEMO-' || upper(category) || '-' || lpad(item_number::text, 3, '0') || '-7', 'price', sale_price, 'stock', 2),
      jsonb_build_object('size', '8', 'color', 'White', 'sku', 'DEMO-' || upper(category) || '-' || lpad(item_number::text, 3, '0') || '-8', 'price', sale_price, 'stock', 2),
      jsonb_build_object('size', '9', 'color', 'White', 'sku', 'DEMO-' || upper(category) || '-' || lpad(item_number::text, 3, '0') || '-9', 'price', sale_price, 'stock', 2),
      jsonb_build_object('size', '10', 'color', 'White', 'sku', 'DEMO-' || upper(category) || '-' || lpad(item_number::text, 3, '0') || '-10', 'price', sale_price, 'stock', 2)
    )
    when 'kids' then jsonb_build_array(
      jsonb_build_object('size', '4-5Y', 'color', 'Blue', 'sku', 'DEMO-' || upper(category) || '-' || lpad(item_number::text, 3, '0') || '-45Y', 'price', sale_price, 'stock', 4),
      jsonb_build_object('size', '6-7Y', 'color', 'Blue', 'sku', 'DEMO-' || upper(category) || '-' || lpad(item_number::text, 3, '0') || '-67Y', 'price', sale_price, 'stock', 3),
      jsonb_build_object('size', '8-9Y', 'color', 'Blue', 'sku', 'DEMO-' || upper(category) || '-' || lpad(item_number::text, 3, '0') || '-89Y', 'price', sale_price, 'stock', 3)
    )
    else jsonb_build_array(
      jsonb_build_object('size', 'S', 'color', 'Black', 'sku', 'DEMO-' || upper(category) || '-' || lpad(item_number::text, 3, '0') || '-S', 'price', sale_price, 'stock', 3),
      jsonb_build_object('size', 'M', 'color', 'Black', 'sku', 'DEMO-' || upper(category) || '-' || lpad(item_number::text, 3, '0') || '-M', 'price', sale_price, 'stock', 3),
      jsonb_build_object('size', 'L', 'color', 'Black', 'sku', 'DEMO-' || upper(category) || '-' || lpad(item_number::text, 3, '0') || '-L', 'price', sale_price, 'stock', 2),
      jsonb_build_object('size', 'XL', 'color', 'Black', 'sku', 'DEMO-' || upper(category) || '-' || lpad(item_number::text, 3, '0') || '-XL', 'price', sale_price, 'stock', 2)
    )
  end,
  10,
  10,
  'in_stock',
  3,
  true,
  'active'
from demo_rows d
where not exists (
  select 1 from public.products existing where lower(existing.sku) = lower(
    'DEMO-' || upper(d.category) || '-' || lpad(d.item_number::text, 3, '0')
  )
);

commit;

-- Verify counts for the seeded demo rows by category:
-- select category, count(*) from public.products where sku like 'DEMO-%' group by category order by category;
