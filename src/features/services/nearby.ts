import { useEffect, useMemo, useState } from 'react'
import { fetchServicesAround, type LngLat, type OsmService, type Trade } from '@/features/map/osm'
import { driveTimes, haversineKm, type Route } from '@/features/map/geo'
import { useVendors } from './store'

/** Rings drawn around the building; services are listed out to the outer one. */
export const SERVICE_RINGS_KM = [1, 3] as const
const RADIUS_KM = SERVICE_RINGS_KM[SERVICE_RINGS_KM.length - 1]!
/** Drive times are requested for the nearest ones only (one router call). */
const MAX_ROUTED = 60

export interface ServiceItem {
  id: string
  name: string
  trade: Trade
  /** "Plumber", "Electrical shop", … */
  kind: string
  center: LngLat
  phone?: string
  whatsapp?: string
  address?: string
  notes?: string
  source: 'register' | 'osm'
  /** Register vendors the team has checked. OpenStreetMap entries are never verified. */
  verified: boolean
  /** Straight-line distance from the building. */
  km: number
  drive?: Route
  /** Directory the record came from (register entries imported from a listing). */
  sourceLabel?: string
  sourceUrl?: string
  precision?: 'address' | 'landmark' | 'area'
  rating?: string
}

export type ServiceFilter = 'all' | Trade
export type LoadState = 'idle' | 'loading' | 'ok' | 'error'

/**
 * Plumbers and electricians within 3 km of a building: the team's vendor register first, OpenStreetMap listings around
 * them, ranked by drive time. Nothing is fetched until `enabled` (the Services tab or map layer is opened).
 */
export function useNearbyServices(center: LngLat | null, enabled: boolean) {
  const vendors = useVendors()
  const [osm, setOsm] = useState<OsmService[]>([])
  const [osmState, setOsmState] = useState<LoadState>('idle')
  const [drive, setDrive] = useState<Map<string, Route>>(new Map())
  const [driveState, setDriveState] = useState<LoadState>('idle')
  const lng = center?.[0]
  const lat = center?.[1]

  useEffect(() => {
    if (!enabled || lng == null || lat == null) return
    let live = true
    setOsmState('loading')
    fetchServicesAround([lng, lat], RADIUS_KM * 1000)
      .then((s) => live && (setOsm(s), setOsmState('ok')))
      .catch(() => live && (setOsm([]), setOsmState('error')))
    return () => {
      live = false
    }
  }, [enabled, lng, lat])

  const items = useMemo<ServiceItem[]>(() => {
    if (lng == null || lat == null) return []
    const here: LngLat = [lng, lat]
    const list: ServiceItem[] = []
    for (const v of vendors) {
      const km = haversineKm(here, v.center)
      if (km > RADIUS_KM) continue
      list.push({
        id: v.id,
        name: v.name || TRADE_LABEL[v.trade],
        trade: v.trade,
        kind: v.kind || TRADE_LABEL[v.trade],
        center: v.center,
        phone: v.phone,
        whatsapp: v.whatsapp,
        address: v.address,
        notes: v.notes,
        source: 'register',
        verified: v.verified,
        km,
        sourceLabel: v.source?.label,
        sourceUrl: v.source?.url,
        precision: v.precision,
        rating: v.rating,
      })
    }
    // Skip OpenStreetMap entries the register already has (same name within ~150 m).
    const same = (o: OsmService) => list.some((r) => o.name && r.name.trim().toLowerCase() === o.name.trim().toLowerCase() && haversineKm(r.center, o.center) < 0.15)
    for (const o of osm) {
      if (same(o)) continue
      const km = haversineKm(here, o.center)
      if (km > RADIUS_KM) continue
      const addr = [o.tags['addr:housenumber'], o.tags['addr:street'], o.tags['addr:suburb'] ?? o.tags['addr:city']].filter(Boolean).join(', ')
      list.push({ id: 'osm:' + o.id, name: o.name ?? `Unnamed ${o.kind.toLowerCase()}`, trade: o.trade, kind: o.kind, center: o.center, phone: o.phone, address: addr || undefined, source: 'osm', verified: false, km, sourceLabel: 'OpenStreetMap', sourceUrl: `https://www.openstreetmap.org/${o.id}`, precision: 'address' })
    }
    return list.sort((a, b) => a.km - b.km)
  }, [vendors, osm, lng, lat])

  // One router request for the nearest ones; re-run only when the set of places changes.
  const routeKey = useMemo(() => items.slice(0, MAX_ROUTED).map((i) => `${i.id}@${i.center[0].toFixed(5)},${i.center[1].toFixed(5)}`).join('|'), [items])
  useEffect(() => {
    if (!enabled || lng == null || lat == null || !routeKey) return
    let live = true
    const targets = items.slice(0, MAX_ROUTED)
    setDriveState('loading')
    void driveTimes([lng, lat], targets.map((i) => i.center)).then((routes) => {
      if (!live) return
      setDrive(new Map(targets.map((t, i) => [t.id, routes[i]!])))
      setDriveState('ok')
    })
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, routeKey, lng, lat])

  const ranked = useMemo(() => {
    const withDrive = items.map((i) => ({ ...i, drive: drive.get(i.id) }))
    // Drive times within ~2 minutes of each other count as a tie; ties go to the one you can actually call,
    // then verified, then the better rating, then the shorter distance.
    const minutes = (i: ServiceItem) => i.drive?.min ?? (i.km * 1.35 * 60) / 28
    const bucket = (i: ServiceItem) => Math.floor(minutes(i) / 2)
    return withDrive.sort(
      (a, b) =>
        bucket(a) - bucket(b) ||
        Number(!!b.phone) - Number(!!a.phone) ||
        Number(b.verified) - Number(a.verified) ||
        ratingOf(b) - ratingOf(a) ||
        a.km - b.km,
    )
  }, [items, drive])

  const state: LoadState = !enabled ? 'idle' : osmState === 'loading' ? 'loading' : osmState
  return { items: ranked, state, osmState, driveState, registerCount: items.filter((i) => i.source === 'register').length }
}

const TRADE_LABEL: Record<Trade, string> = { plumber: 'Plumber', electrician: 'Electrician' }

/** First number in a rating string ("4.9 Sulekha Score" → 4.9), 0 when there is none. */
export const ratingOf = (i: { rating?: string }) => Number(i.rating?.match(/\d+(\.\d+)?/)?.[0] ?? 0)
