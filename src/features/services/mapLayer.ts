import type { GeoJSONSource, Map as MLMap } from 'maplibre-gl'
import type { LngLat } from '@/features/map/osm'
import { SERVICE_RINGS_KM, type ServiceItem } from './nearby'
import { TRADE_META, type Trade } from './store'

/**
 * "Nearby services" on the live map: rounded-square trade badges (solid = verified vendor, outlined = unverified
 * OpenStreetMap listing), clusters with a count when zoomed out, 1 km / 3 km rings around the building and the road
 * route to the service under the pointer. Drawn as map layers so they sit above the 3D building and stay fast.
 */

export const SERVICE_PIN_LAYER = 'services-pins'
export const SERVICE_CLUSTER_LAYER = 'services-clusters'
const LAYERS = ['services-rings', 'services-ring-labels', 'services-route-casing', 'services-route', 'services-clusters', 'services-cluster-count', 'services-hover', SERVICE_PIN_LAYER]

// Lucide icon paths (24 × 24, stroke).
const GLYPH: Record<Trade, string> = {
  plumber:
    'M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z',
  electrician:
    'M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z',
}

export type BadgeStyle = 'solid' | 'outline' | 'approx'
export const iconName = (trade: Trade, style: BadgeStyle) => `svc-${trade}-${style}`
export const styleOf = (i: Pick<ServiceItem, 'verified' | 'precision'>): BadgeStyle => (i.verified ? 'solid' : i.precision === 'area' ? 'approx' : 'outline')

// Pin geometry in CSS px: a 30 px rounded square with a short tail whose tip marks the spot (anchor = bottom).
const W = 36
const H = 44

/** Map pin: white outer ring (reads on satellite), trade colour, glyph. Solid = verified, outlined = unverified, dashed = approximate. */
function badge(trade: Trade, style: BadgeStyle) {
  const px = 2
  const c = document.createElement('canvas')
  c.width = W * px
  c.height = H * px
  const g = c.getContext('2d')!
  g.scale(px, px)
  const color = TRADE_META[trade].color
  const shape = (x: number, y: number, w: number, r: number, tail: number) => {
    g.beginPath()
    g.roundRect(x, y, w, w, r)
    const cx = x + w / 2
    g.moveTo(cx - 6, y + w - 1)
    g.lineTo(cx, y + w + tail)
    g.lineTo(cx + 6, y + w - 1)
    g.closePath()
  }
  // White ring with a soft shadow.
  g.shadowColor = 'rgba(15,23,42,0.4)'
  g.shadowBlur = 4
  g.shadowOffsetY = 1
  shape(2, 2, 32, 10, 9)
  g.fillStyle = '#ffffff'
  g.fill()
  g.shadowColor = 'transparent'
  // Body.
  shape(4.5, 4.5, 27, 8, 6.5)
  if (style === 'solid') {
    g.fillStyle = color
    g.fill()
  } else {
    g.fillStyle = '#ffffff'
    g.fill()
    g.lineWidth = 2.4
    g.strokeStyle = color
    if (style === 'approx') g.setLineDash([3.5, 2.5])
    g.stroke()
    g.setLineDash([])
  }
  // Glyph: 24-unit path scaled to 16 px, centred in the square.
  const sc = 16 / 24
  g.save()
  g.translate(18 - 8, 18 - 8)
  g.scale(sc, sc)
  g.lineWidth = 2.4
  g.lineCap = 'round'
  g.lineJoin = 'round'
  g.strokeStyle = style === 'solid' ? '#ffffff' : color
  g.globalAlpha = style === 'approx' ? 0.8 : 1
  g.stroke(new Path2D(GLYPH[trade]))
  g.restore()
  return { data: g.getImageData(0, 0, W * px, H * px), pixelRatio: px }
}

/** Amber glow drawn behind the pin under the pointer (same size and anchor as the pins). */
function halo() {
  const px = 2
  const c = document.createElement('canvas')
  c.width = W * px
  c.height = H * px
  const g = c.getContext('2d')!
  g.scale(px, px)
  g.beginPath()
  g.roundRect(0, 0, 36, 36, 12)
  g.fillStyle = 'rgba(245,158,11,0.35)'
  g.fill()
  g.lineWidth = 3
  g.strokeStyle = '#f59e0b'
  g.stroke()
  return { data: g.getImageData(0, 0, W * px, H * px), pixelRatio: px }
}

/** A ring of `km` around a point as a closed line. */
function circle(center: LngLat, km: number, steps = 96): LngLat[] {
  const mx = 111.32 * Math.cos((center[1] * Math.PI) / 180)
  const my = 110.54
  const pts: LngLat[] = []
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * 2 * Math.PI
    pts.push([center[0] + (km * Math.sin(a)) / mx, center[1] + (km * Math.cos(a)) / my])
  }
  return pts
}

const empty: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: [] }

/** Add sources, icons and layers once (safe to call again). */
export function ensureServiceLayers(map: MLMap) {
  if (map.getSource('services')) return
  for (const t of Object.keys(TRADE_META) as Trade[])
    for (const st of ['solid', 'outline', 'approx'] as BadgeStyle[]) {
      const { data, pixelRatio } = badge(t, st)
      if (!map.hasImage(iconName(t, st))) map.addImage(iconName(t, st), data, { pixelRatio })
    }
  if (!map.hasImage('svc-halo')) {
    const h = halo()
    map.addImage('svc-halo', h.data, { pixelRatio: h.pixelRatio })
  }
  map.addSource('services', {
    type: 'geojson',
    data: empty,
    cluster: true,
    clusterRadius: 46,
    clusterMaxZoom: 15,
    // Count each trade inside a cluster so it can be coloured and described.
    clusterProperties: {
      plumbers: ['+', ['case', ['==', ['get', 'trade'], 'plumber'], 1, 0]],
      electricians: ['+', ['case', ['==', ['get', 'trade'], 'electrician'], 1, 0]],
    },
  })
  map.addSource('services-rings', { type: 'geojson', data: empty })
  map.addSource('services-route', { type: 'geojson', data: empty })

  map.addLayer({
    id: 'services-rings',
    type: 'line',
    source: 'services-rings',
    filter: ['==', ['geometry-type'], 'LineString'],
    paint: { 'line-color': '#1e293b', 'line-width': 2, 'line-dasharray': [3, 2], 'line-opacity': 0.7 },
  })
  map.addLayer({
    id: 'services-ring-labels',
    type: 'symbol',
    source: 'services-rings',
    filter: ['==', ['geometry-type'], 'Point'],
    layout: { 'text-field': ['get', 'label'], 'text-font': ['Noto Sans Bold'], 'text-size': 12, 'text-allow-overlap': true, 'text-padding': 4 },
    // A thick white halo reads as a small label pill on both the street map and satellite.
    paint: { 'text-color': '#1e293b', 'text-halo-color': '#ffffff', 'text-halo-width': 4, 'text-halo-blur': 0.5 },
  })
  map.addLayer({
    id: 'services-route-casing',
    type: 'line',
    source: 'services-route',
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': '#ffffff', 'line-width': 7, 'line-opacity': 0.9 },
  })
  map.addLayer({
    id: 'services-route',
    type: 'line',
    source: 'services-route',
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': ['get', 'color'], 'line-width': 4 },
  })
  map.addLayer({
    id: 'services-clusters',
    type: 'circle',
    source: 'services',
    filter: ['has', 'point_count'],
    paint: {
      // Blue = only plumbers, amber = only electricians, slate = both (the tooltip gives the split).
      'circle-color': ['case', ['==', ['get', 'electricians'], 0], TRADE_META.plumber.color, ['==', ['get', 'plumbers'], 0], TRADE_META.electrician.color, '#334155'],
      'circle-radius': ['step', ['get', 'point_count'], 15, 5, 18, 15, 22],
      'circle-stroke-color': '#ffffff',
      'circle-stroke-width': 3,
    },
  })
  map.addLayer({
    id: 'services-cluster-count',
    type: 'symbol',
    source: 'services',
    filter: ['has', 'point_count'],
    layout: { 'text-field': ['get', 'point_count_abbreviated'], 'text-font': ['Noto Sans Bold'], 'text-size': 12, 'text-allow-overlap': true },
    paint: { 'text-color': '#ffffff' },
  })
  map.addLayer({
    id: 'services-hover',
    type: 'symbol',
    source: 'services',
    filter: ['==', ['get', 'id'], ''],
    layout: { 'icon-image': 'svc-halo', 'icon-anchor': 'bottom', 'icon-size': 1.25, 'icon-offset': [0, 2], 'icon-allow-overlap': true, 'icon-ignore-placement': true },
  })
  map.addLayer({
    id: SERVICE_PIN_LAYER,
    type: 'symbol',
    source: 'services',
    filter: ['!', ['has', 'point_count']],
    layout: {
      'icon-image': ['get', 'icon'],
      'icon-anchor': 'bottom',
      'icon-size': ['interpolate', ['linear'], ['zoom'], 12, 0.85, 16, 1.05],
      'icon-allow-overlap': true,
      'icon-ignore-placement': true,
      // Verified vendors draw on top of unverified listings.
      'symbol-sort-key': ['case', ['get', 'verified'], 2, ['==', ['get', 'approx'], true], 0, 1],
    },
  })
}

/** Show or hide the layer and set its data. */
export function setServiceData(map: MLMap, opts: { visible: boolean; center: LngLat | null; items: ServiceItem[] }) {
  ensureServiceLayers(map)
  for (const id of LAYERS) if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', opts.visible ? 'visible' : 'none')
  const src = map.getSource('services') as GeoJSONSource
  const rings = map.getSource('services-rings') as GeoJSONSource
  if (!opts.visible || !opts.center) {
    src.setData(empty)
    rings.setData(empty)
    setServiceRoute(map, null)
    return
  }
  src.setData({
    type: 'FeatureCollection',
    features: opts.items.map((i) => ({
      type: 'Feature',
      properties: { id: i.id, name: i.name, kind: i.kind, trade: i.trade, verified: i.verified, approx: i.precision === 'area', icon: iconName(i.trade, styleOf(i)) },
      geometry: { type: 'Point', coordinates: i.center },
    })),
  })
  const center = opts.center
  rings.setData({
    type: 'FeatureCollection',
    features: SERVICE_RINGS_KM.flatMap((km) => {
      const pts = circle(center, km)
      return [
        { type: 'Feature' as const, properties: { km }, geometry: { type: 'LineString' as const, coordinates: pts } },
        { type: 'Feature' as const, properties: { label: `${km} km` }, geometry: { type: 'Point' as const, coordinates: pts[0]! } },
      ]
    }),
  })
}

export function setServiceHover(map: MLMap, id: string | null) {
  if (map.getLayer('services-hover')) map.setFilter('services-hover', ['all', ['!', ['has', 'point_count']], ['==', ['get', 'id'], id ?? '']])
}

export function setServiceRoute(map: MLMap, route: { coords: LngLat[]; method: 'osrm' | 'straight'; trade: Trade } | null) {
  const src = map.getSource('services-route') as GeoJSONSource | undefined
  // Dashed when the router was unavailable and this is only a straight line.
  if (map.getLayer('services-route')) map.setPaintProperty('services-route', 'line-dasharray', route?.method === 'straight' ? [1, 1.5] : undefined)
  src?.setData(
    route
      ? { type: 'FeatureCollection', features: [{ type: 'Feature', properties: { color: TRADE_META[route.trade].color, method: route.method }, geometry: { type: 'LineString', coordinates: route.coords } }] }
      : empty,
  )
}

/** Zoom into a clicked cluster until it splits. */
export async function expandCluster(map: MLMap, clusterId: number, center: LngLat) {
  const zoom = await (map.getSource('services') as GeoJSONSource).getClusterExpansionZoom(clusterId)
  map.easeTo({ center, zoom: Math.min(zoom + 0.2, 18) })
}

/* ── Detail card shown when a badge (or a list row) is picked ── */

const escHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

/** HTML for the map popup of one service. Every value is escaped; links are built from parsed numbers and known URLs. */
export function serviceCardHtml(i: ServiceItem, origin: LngLat, fmt: { time: string; km: string }, links: { tel?: string; wa?: string | null }) {
  const color = TRADE_META[i.trade].color
  const status = i.verified ? '<span class="svc-ok">Verified by your team</span>' : `<span>${i.sourceLabel ? `${escHtml(i.sourceLabel)} listing` : 'Your register'} · unverified</span>`
  const rating = i.rating ? `<div class="svc-row">★ ${escHtml(i.rating)}</div>` : ''
  const address = i.address ? `<div class="svc-row">${escHtml(i.address)}</div>` : ''
  const approx = i.precision === 'area' ? '<div class="svc-warn">≈ Approximate location: the listing names the area only</div>' : ''
  const phone = i.phone ? `<div class="svc-row">📞 ${escHtml(i.phone)}</div>` : '<div class="svc-row svc-muted">No phone number listed</div>'
  const dir = `https://www.google.com/maps/dir/?api=1&origin=${origin[1]},${origin[0]}&destination=${i.center[1]},${i.center[0]}`
  const btn = (href: string, label: string, primary = false, external = true) =>
    `<a href="${escHtml(href)}"${external ? ' target="_blank" rel="noreferrer"' : ''} class="svc-btn${primary ? ' is-primary' : ''}">${label}</a>`
  const buttons = [
    links.tel && btn(links.tel, 'Call', true, false),
    links.wa && btn(links.wa, 'WhatsApp'),
    btn(dir, 'Directions'),
    i.sourceUrl && btn(i.sourceUrl, 'Listing ↗'),
  ]
    .filter(Boolean)
    .join('')
  return `<div class="svc-card" style="--svc:${color}">
  <div class="svc-kind">${escHtml(i.kind)}</div>
  <div class="svc-name">${escHtml(i.name)}</div>
  <div class="svc-meta"><b>${escHtml(fmt.time)}</b> drive · ${escHtml(fmt.km)} from the building</div>
  <div class="svc-status">${status}</div>
  ${rating}${address}${phone}${approx}
  <div class="svc-btns">${buttons}</div>
</div>`
}
