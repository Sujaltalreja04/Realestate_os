import { useSyncExternalStore } from 'react'
import type { LngLat, Trade } from '@/features/map/osm'
import { parseCsv } from '@/features/assets/store'
import { DIRECTORY_VENDORS } from './directory'

/**
 * Vendor register: plumbers and electricians the team has added (and ideally checked). Stored in this browser like the
 * asset register; every change shows on the map straight away. OpenStreetMap listings fill in around them, marked unverified.
 */

export type { Trade }

export const TRADE_META: Record<Trade, { label: string; plural: string; color: string }> = {
  plumber: { label: 'Plumber', plural: 'Plumbers', color: '#2563eb' },
  electrician: { label: 'Electrician', plural: 'Electricians', color: '#d97706' },
}
export const TRADES = Object.keys(TRADE_META) as Trade[]

export interface Vendor {
  id: string
  name: string
  trade: Trade
  phone?: string
  /** WhatsApp number when different from the phone. */
  whatsapp?: string
  center: LngLat
  address?: string
  /** Checked by the team (licence, references, a job done). Unverified vendors show as outlined badges. */
  verified: boolean
  notes?: string
  /** What the business is, e.g. "Electrical shop"; defaults to the trade. */
  kind?: string
  /** Where the record came from (a public directory listing), shown with a link. */
  source?: { label: string; url?: string }
  /** How exact the map position is: the building itself, a landmark next to it, or only the area. */
  precision?: 'address' | 'landmark' | 'area'
  /** Rating as shown on the source listing, e.g. "4.9 (ThreeBestRated)". */
  rating?: string
  updatedAt: number
}

const KEY = 'reos-vendors:v1'
const uid = () => Math.random().toString(36).slice(2, 10)

let cache: Vendor[] | null = null
const listeners = new Set<() => void>()

function load(): Vendor[] {
  if (cache) return cache
  try {
    const raw = localStorage.getItem(KEY)
    cache = raw ? (JSON.parse(raw) as Vendor[]) : seed()
  } catch {
    cache = seed()
  }
  return cache
}

function commit(next: Vendor[]) {
  cache = next
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    /* storage full or blocked: keep working in memory */
  }
  listeners.forEach((l) => l())
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key !== KEY) return
    cache = null
    listeners.forEach((l) => l())
  })
}

const subscribe = (l: () => void) => (listeners.add(l), () => void listeners.delete(l))

export function useVendors(): Vendor[] {
  return useSyncExternalStore(subscribe, load, load)
}

export function saveVendor(v: Vendor) {
  const list = load()
  const next = { ...v, updatedAt: Date.now() }
  commit(list.some((x) => x.id === v.id) ? list.map((x) => (x.id === v.id ? next : x)) : [...list, next])
}

export function deleteVendor(id: string) {
  commit(load().filter((v) => v.id !== id))
}

export const newVendor = (center: LngLat, trade: Trade = 'plumber'): Vendor => ({ id: `vendor-${uid()}`, name: '', trade, center, verified: false, updatedAt: Date.now() })

/* ── Phone links ─────────────────────────────────────────────── */

const digits = (s: string) => s.replace(/[^\d+]/g, '')
export const telHref = (phone: string) => 'tel:' + digits(phone)
/** wa.me link; 10-digit Indian mobile numbers get the +91 country code. */
export function whatsappHref(phone: string) {
  let d = phone.replace(/\D/g, '')
  if (d.length === 11 && d.startsWith('0')) d = d.slice(1)
  if (d.length === 10) d = '91' + d
  return d.length >= 11 ? `https://wa.me/${d}` : null
}

/* ── CSV import / export ─────────────────────────────────────── */

export const VENDOR_CSV_TEMPLATE =
  'name,trade,phone,whatsapp,lat,lng,address,verified,notes\nExample Plumbing Works,plumber,+91 98765 43210,,23.0262,72.5101,"Satellite, Ahmedabad",yes,Checked on a job in Nov 2026\n'

const csvCell = (v: string | number | boolean | undefined) => {
  const s = v == null ? '' : String(v)
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function vendorsToCsv(list: Vendor[]) {
  const rows = list.map((v) => [v.name, v.trade, v.phone, v.whatsapp, v.center[1], v.center[0], v.address, v.verified ? 'yes' : 'no', v.notes].map(csvCell).join(','))
  return ['name,trade,phone,whatsapp,lat,lng,address,verified,notes', ...rows].join('\n') + '\n'
}

/** Vendors from a CSV with headers name, trade, phone, whatsapp, lat, lng, address, verified, notes. */
export function vendorsFromCsv(text: string): { vendors: Vendor[]; skipped: number } {
  const [head, ...rows] = parseCsv(text)
  if (!head) return { vendors: [], skipped: 0 }
  const idx = (name: string) => head.findIndex((h) => h.trim().toLowerCase().replace(/[^a-z]/g, '') === name)
  const col = { name: idx('name'), trade: idx('trade'), phone: idx('phone'), whatsapp: idx('whatsapp'), lat: idx('lat'), lng: idx('lng'), address: idx('address'), verified: idx('verified'), notes: idx('notes') }
  if (col.name < 0 || col.trade < 0 || col.lat < 0 || col.lng < 0) throw new Error('The CSV needs at least "name", "trade", "lat" and "lng" columns.')
  const vendors: Vendor[] = []
  let skipped = 0
  for (const r of rows) {
    const get = (i: number) => (i >= 0 ? (r[i] ?? '').trim() : '')
    const t = get(col.trade).toLowerCase()
    const trade: Trade | null = /plumb/.test(t) ? 'plumber' : /electric/.test(t) ? 'electrician' : null
    const lat = Number(get(col.lat))
    const lng = Number(get(col.lng))
    const name = get(col.name)
    if (!name || !trade || !Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180 || (lat === 0 && lng === 0)) {
      skipped++
      continue
    }
    vendors.push({
      id: `vendor-${uid()}`,
      name,
      trade,
      phone: get(col.phone) || undefined,
      whatsapp: get(col.whatsapp) || undefined,
      center: [lng, lat],
      address: get(col.address) || undefined,
      verified: /^(y|yes|true|1|verified)$/i.test(get(col.verified)),
      notes: get(col.notes) || undefined,
      updatedAt: Date.now(),
    })
  }
  return { vendors, skipped }
}

/** Public directory listings near Shivalik Shilp (unverified), as a starting register. */
function seed(): Vendor[] {
  return DIRECTORY_VENDORS.map((v) => ({ ...v, updatedAt: Date.now() }))
}

/** Put the directory listings back (replacing earlier copies of them); vendors the team added are kept. */
export function reloadDirectoryVendors() {
  const ids = new Set(DIRECTORY_VENDORS.map((v) => v.id))
  commit([...load().filter((v) => !ids.has(v.id)), ...seed()])
}

export function addVendors(list: Vendor[]) {
  commit([...load(), ...list])
}
