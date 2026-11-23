import type { LngLat } from '@/features/map/osm'
import type { Vendor } from './store'

/**
 * Plumbers and electricians around Shivalik Shilp (Iskcon Cross Road) taken from public business directories
 * (Sulekha, ThreeBestRated, IndiaOnline, Click.in, OneIndiaOnline), read Nov 2026. Nothing here has been checked by the
 * team: every entry is unverified, phone numbers are as the listing printed them (some may be directory call-forwarding
 * numbers) and listings go stale. Locations come from OpenStreetMap (Nominatim) geocoding of the listed building or
 * landmark; where a listing gives only its area, the pin sits near that area's centre and is marked approximate.
 */

const SRC = {
  threeBest: { label: 'ThreeBestRated', url: 'https://threebestrated.in/plumbing-services-in-ahmedabad-gj' },
  indiaOnline: { label: 'IndiaOnline', url: 'https://www.indiaonline.in/ahmedabad/plumbers-and-plumbing-contractors/2424' },
  sulekhaJodhpur: { label: 'Sulekha', url: 'https://www.sulekha.com/plumbers/jodhpur-ahmedabad' },
  sulekhaThaltej: { label: 'Sulekha', url: 'https://www.sulekha.com/plumbers/thaltej-ahmedabad' },
  sulekhaFaucets: { label: 'Sulekha', url: 'https://www.sulekha.com/plumber-faucets-prahlad-nagar-ahmedabad-contact-address' },
  sulekhaSinghi: { label: 'Sulekha', url: 'https://www.sulekha.com/singhi-electricals-bodakdev-ahmedabad-3793126-contact-address' },
  sulekhaSatElectricians: { label: 'Sulekha', url: 'https://www.sulekha.com/electricians/satellite-ahmedabad' },
  sulekhaSatShops: { label: 'Sulekha', url: 'https://www.sulekha.com/electrical-shops/satellite-ahmedabad' },
  sulekhaBodakdev: { label: 'Sulekha', url: 'https://www.sulekha.com/electricians/bodakdev-ahmedabad' },
  clickHmen: { label: 'Click.in', url: 'https://www.click.in/ahmedabad/h-men-famous-electrician-service-provider-bodakdev-ahmedabad-c126-v27407241' },
  justdialShakti: { label: 'Justdial', url: 'https://www.justdial.com/Ahmedabad/Shakti-Electric-Near-Anupam-Complex-Satellite/079PXX79-XX79-121208131601-C2X8_BZDET' },
  oneIndia: { label: 'OneIndiaOnline (older listing)', url: 'https://www.oneindiaonline.com/ahmadabad-electricians.php' },
}

/** Geocoded points (OpenStreetMap Nominatim), [lng, lat]. */
const AT = {
  isconEmporio: [72.5247335, 23.0270729],
  pridePlaza: [72.5145749, 23.0381119],
  devashish: [72.5111674, 23.0318517],
  venusAtlantis: [72.5113015, 23.0114506],
  shivranjani: [72.5302342, 23.0243726],
  // Area centres (pins placed near here are approximate).
  satellite: [72.5272, 23.0257], // between Star Bazaar and Shivranjani Cross Roads
  thaltej: [72.511742, 23.0485393],
  bodakdev: [72.517344, 23.0445921],
  prahladNagar: [72.5060845, 23.0129976], // Prahladnagar Garden
} satisfies Record<string, LngLat>

/** Area-only listings share a centre; spread them ~70–140 m apart so each badge can be clicked. */
const near = (c: LngLat, i: number): LngLat => {
  const a = i * 2.4
  const r = 0.00065 + 0.0002 * (i % 3)
  return [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]
}

type Seed = Omit<Vendor, 'updatedAt'>
const v = (x: Omit<Seed, 'verified'>): Seed => ({ ...x, verified: false })

export const DIRECTORY_VENDORS: Seed[] = [
  /* ── Plumbers ── */
  v({
    id: 'dir-easy-to-fix',
    name: 'Easy To Fix Plumbing Services',
    trade: 'plumber',
    kind: 'Plumbing service',
    phone: '94995 59955',
    address: '715, Iscon Emporio, B/S Star India Bazar, Nr. Jodhpur Cross Road, Satellite, Ahmedabad 380015',
    center: AT.isconEmporio,
    precision: 'address',
    rating: '4.9 (ThreeBestRated) · 3.3 (IndiaOnline)',
    source: SRC.threeBest,
  }),
  v({
    id: 'dir-plumber-faucets',
    name: 'Plumber Faucets',
    trade: 'plumber',
    kind: 'Plumbing & faucets',
    address: 'Indraprasth Corporate, 1st Floor, Near Venus Atlantis, Prahlad Nagar, Ahmedabad 380015',
    center: near(AT.venusAtlantis, 0),
    precision: 'landmark',
    source: SRC.sulekhaFaucets,
  }),
  v({
    id: 'dir-home-fix-satellite',
    name: 'Home Fix Plumbing Service',
    trade: 'plumber',
    kind: 'Plumbing service',
    address: 'Shop No 1, Ranuja Nagar Part 1, Jodhpur Tekra, Satellite, Ahmedabad 380015',
    center: near(AT.shivranjani, 1),
    precision: 'area',
    source: SRC.indiaOnline,
  }),
  v({ id: 'dir-jinendra-plumbing', name: 'Jinendra Plumbing', trade: 'plumber', kind: 'Plumber', address: 'Satellite, Ahmedabad 380015', center: near(AT.satellite, 0), precision: 'area', source: SRC.sulekhaJodhpur }),
  v({
    id: 'dir-hr-bros',
    name: 'HR Bros Construction',
    trade: 'plumber',
    kind: 'Plumbing contractor',
    phone: '08048046382',
    address: 'Satellite, Ahmedabad 380015',
    center: near(AT.satellite, 1),
    precision: 'area',
    rating: '5.7 Sulekha Score',
    source: SRC.sulekhaJodhpur,
  }),
  v({
    id: 'dir-civil-experts',
    name: 'Civil Experts',
    trade: 'plumber',
    kind: 'Plumbing contractor',
    phone: '70433 13322',
    whatsapp: '99094 45421',
    address: 'Satellite, Ahmedabad 380015',
    center: near(AT.satellite, 2),
    precision: 'area',
    rating: '4.9 Sulekha Score',
    source: SRC.sulekhaJodhpur,
  }),
  v({ id: 'dir-ashaplumbings', name: 'Ashaplumbings', trade: 'plumber', kind: 'Plumber', address: 'Prahlad Nagar, Ahmedabad 380015', center: near(AT.prahladNagar, 0), precision: 'area', source: SRC.sulekhaJodhpur }),
  v({ id: 'dir-gurukrupa-plumber', name: 'Gurukrupa Plumber', trade: 'plumber', kind: 'Plumber', address: 'Thaltej, Ahmedabad 380059', center: near(AT.thaltej, 0), precision: 'area', source: SRC.sulekhaThaltej }),
  v({
    id: 'dir-sukhsagar',
    name: 'Shree Sukhsagar Hardware and Sanatary',
    trade: 'plumber',
    kind: 'Hardware & sanitary shop',
    address: 'Thaltej, Ahmedabad 380054',
    center: near(AT.thaltej, 1),
    precision: 'area',
    source: SRC.sulekhaThaltej,
  }),

  /* ── Electricians ── */
  v({
    id: 'dir-singhi',
    name: 'Singhi Electricals',
    trade: 'electrician',
    kind: 'Electrical shop',
    address: 'Shop No. A/11, Mohini Apartment, Judges Bungalow Road, Near Pride Hotel, Bodakdev, Ahmedabad 380054',
    center: near(AT.pridePlaza, 0),
    precision: 'landmark',
    source: SRC.sulekhaSinghi,
  }),
  v({
    id: 'dir-h-men',
    name: 'H-Men Electrician Service',
    trade: 'electrician',
    kind: 'Electrician',
    phone: '+91 79 4907 2201',
    address: '218, Second Floor, Devashish Business Park, Bodakdev, Ahmedabad 380054',
    center: AT.devashish,
    precision: 'address',
    rating: '3.8 Sulekha Score',
    source: SRC.clickHmen,
  }),
  v({
    id: 'dir-shakti-electric',
    name: 'Shakti Electric',
    trade: 'electrician',
    kind: 'Electrical goods dealer',
    address: 'Shop No. 1, Govardhan Complex, Jodhpur Road, Near Anupam Complex, Satellite, Ahmedabad 380015',
    center: near(AT.satellite, 3),
    precision: 'area',
    rating: '4.1 from 47 ratings (Justdial)',
    source: SRC.justdialShakti,
  }),
  v({
    id: 'dir-sharma-electrical',
    name: 'Sharma Electrical Sales and Service',
    trade: 'electrician',
    kind: 'Electrical contractor',
    phone: '079 2676 1048',
    address: '8, Anand Mangal Shopping Centre, Opp. Kenyug Apartment, Satellite, Ahmedabad 380015',
    center: near(AT.satellite, 4),
    precision: 'area',
    source: SRC.oneIndia,
  }),
  v({ id: 'dir-gaurav-electrical', name: 'Gaurav Electrical', trade: 'electrician', kind: 'Electrician', address: 'Satellite, Ahmedabad 380015', center: near(AT.satellite, 5), precision: 'area', source: SRC.sulekhaSatElectricians }),
  v({ id: 'dir-eskay', name: 'Eskay Electricals', trade: 'electrician', kind: 'Electrician', address: 'Satellite, Ahmedabad 380015', center: near(AT.satellite, 6), precision: 'area', source: SRC.sulekhaSatElectricians }),
  v({ id: 'dir-krishna-electricals', name: 'Krishna Electricals', trade: 'electrician', kind: 'Electrician & electrical shop', address: 'Satellite, Ahmedabad 380015', center: near(AT.satellite, 7), precision: 'area', source: SRC.sulekhaSatElectricians }),
  v({ id: 'dir-amiras', name: 'Amiras Electricals', trade: 'electrician', kind: 'Electrical shop', address: 'Satellite, Ahmedabad 380015', center: near(AT.satellite, 8), precision: 'area', rating: '5.0 from 1 review (Sulekha)', source: SRC.sulekhaSatShops }),
  v({ id: 'dir-vimla', name: 'Vimla Electricals', trade: 'electrician', kind: 'Electrician', address: 'Bodakdev, Ahmedabad 380054', center: near(AT.bodakdev, 0), precision: 'area', source: SRC.sulekhaBodakdev }),
  v({ id: 'dir-hetal', name: 'Hetal Enterprises', trade: 'electrician', kind: 'Electrician', address: 'Bodakdev, Ahmedabad 380054', center: near(AT.bodakdev, 1), precision: 'area', source: SRC.sulekhaBodakdev }),
]
