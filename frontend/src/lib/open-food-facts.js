// Open Food Facts (openfoodfacts.org): the free, open database of food products, for the
// nutrition diary's search and barcode lookup (lib/nutrition.js).
//
// Only two reads: a product by its barcode, and a search by name. Nothing is ever sent but the
// barcode or the words typed. The answer is turned into a food in our own shape (readFood) right
// here, so the rest of the app never sees Open Food Facts' format.
//
// Network only: openGym Offline (lib/build-caps.js) has no internet, and the view does not offer
// the online search there. In the phone apps the request goes through native code
// (lib/capacitor-fetch.js), so CORS never gets in the way.
import { nativeFetch } from './capacitor-fetch.js'
import { readFood } from './nutrition.js'

const BASE = 'https://world.openfoodfacts.org'
const FIELDS = 'code,product_name,product_name_pt,product_name_en,generic_name,brands,quantity,serving_size,serving_quantity,nutriments,nutrition_data_per'

const n = v => { const x = Number(v); return Number.isFinite(x) && x >= 0 ? x : null }

/** One Open Food Facts product as a food (readFood shape plus `code`), or null without usable numbers. */
export function foodFromProduct(product, lang = 'en') {
  if (!product || typeof product !== 'object') return null
  const nu = product.nutriments || {}
  let kcal = n(nu['energy-kcal_100g'])
  if (kcal == null && n(nu.energy_100g) != null) kcal = n(nu.energy_100g) / 4.184 // kJ
  const p = n(nu.proteins_100g), c = n(nu.carbohydrates_100g), f = n(nu.fat_100g)
  if (kcal == null && p == null && c == null && f == null) return null
  const name = product['product_name_' + lang] || product.product_name || product.product_name_en || product.generic_name || ''
  const brand = String(product.brands || '').split(',')[0].trim()
  const unit = /\bml\b|\bcl\b|\d\s*l\b/i.test(String(product.quantity || '')) && !/\bg\b/i.test(String(product.quantity || '')) ? 'ml' : 'g'
  const serving = n(product.serving_quantity)
  return readFood({
    name: String(name).trim() || brand || String(product.code || ''),
    brand,
    unit,
    per: {
      kcal: kcal ?? 0, p: p ?? 0, c: c ?? 0, f: f ?? 0,
      ...(n(nu.fiber_100g) != null ? { fib: n(nu.fiber_100g) } : {}),
      ...(n(nu.sugars_100g) != null ? { sug: n(nu.sugars_100g) } : {}),
      ...(n(nu.salt_100g) != null ? { salt: n(nu.salt_100g) } : {}),
    },
    ...(serving > 0 ? { serving, servingName: String(product.serving_size || '').slice(0, 40) } : {}),
    code: String(product.code || ''),
    src: 'off',
  })
}

async function getJSON(url, signal) {
  const res = await nativeFetch(url, { headers: { Accept: 'application/json' }, signal })
  if (!res.ok) throw new Error('http ' + res.status)
  return res.json()
}

/** The food behind a barcode, or null when Open Food Facts does not know it. Throws when offline. */
export async function lookupBarcode(code, { lang = 'en', signal } = {}) {
  const clean = String(code || '').replace(/\D/g, '')
  if (!clean) return null
  const data = await getJSON(`${BASE}/api/v2/product/${clean}.json?fields=${FIELDS}`, signal)
  if (!data || data.status !== 1 || !data.product) return null
  return foodFromProduct({ code: clean, ...data.product }, lang)
}

/** Up to `size` foods matching the words typed. Throws when offline. */
export async function searchFoods(query, { lang = 'en', size = 20, signal } = {}) {
  const q = String(query || '').trim()
  if (q.length < 2) return []
  const url = `${BASE}/cgi/search.pl?search_terms=${encodeURIComponent(q)}&search_simple=1&action=process&json=1&page_size=${size}&fields=${FIELDS}`
  const data = await getJSON(url, signal)
  const out = []
  const seen = new Set()
  for (const p of Array.isArray(data?.products) ? data.products : []) {
    const food = foodFromProduct(p, lang)
    if (!food) continue
    const key = (food.name + '|' + (food.brand || '')).toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(food)
  }
  return out
}
