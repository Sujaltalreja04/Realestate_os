import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ExternalLink, Info, Loader2, MessageCircle, Navigation, Phone, Plus, Star, Wrench, Zap } from 'lucide-react'
import { cn } from '@/lib/utils'
import { fmtKm, fmtMin } from '@/features/map/geo'
import { SERVICE_RINGS_KM, type LoadState, type ServiceFilter, type ServiceItem } from './nearby'
import { telHref, TRADE_META, TRADES, whatsappHref, type Trade } from './store'

const GLYPH: Record<Trade, typeof Wrench> = { plumber: Wrench, electrician: Zap }

/** The same badge as on the map: solid = verified, outlined = unverified, dashed = approximate location. */
export function TradeBadge({ trade, verified, approx, className }: { trade: Trade; verified: boolean; approx?: boolean; className?: string }) {
  const Icon = GLYPH[trade]
  const color = TRADE_META[trade].color
  return (
    <span
      className={cn('grid size-8 shrink-0 place-items-center rounded-lg border-2 shadow-sm', approx && !verified && 'border-dashed', className)}
      style={verified ? { background: color, borderColor: '#fff', color: '#fff', boxShadow: `0 0 0 1px ${color}` } : { background: '#fff', borderColor: color, color }}
      aria-hidden
    >
      <Icon className="size-4" strokeWidth={2.4} />
    </span>
  )
}

const ratingText = (r?: string) => r?.match(/\d+(\.\d+)?/)?.[0]
const timeOf = (i: ServiceItem) => (i.drive ? `${i.drive.method === 'straight' ? '~' : ''}${fmtMin(i.drive.min)}` : fmtKm(i.km))
const area = (i: ServiceItem) => i.address?.split(',').map((s) => s.trim()).filter((s) => s && !/^ahmedabad/i.test(s) && !/^\d{6}$/.test(s)).at(-1)?.replace(/\s*\d{6}$/, '')

interface Props {
  items: ServiceItem[]
  state: LoadState
  osmState: LoadState
  filter: ServiceFilter
  onFilter: (f: ServiceFilter) => void
  /** Map layer switch (only on the live map). */
  onMap?: boolean
  onToggleMap?: (on: boolean) => void
  hovered?: string | null
  onHover?: (id: string | null) => void
  focused?: string | null
  /** Show on the map (route from the building). */
  onFocus?: (id: string) => void
}

/** "Who do I call?" first, then everyone nearby in short rows; details open on click. */
export function NearbyServices({ items, state, osmState, filter, onFilter, onMap, onToggleMap, hovered, onHover, focused, onFocus }: Props) {
  const [open, setOpen] = useState<string | null>(null)
  const shown = filter === 'all' ? items : items.filter((i) => i.trade === filter)
  const count = (t: Trade) => items.filter((i) => i.trade === t).length
  const unverified = shown.filter((i) => !i.verified).length
  const approx = shown.some((i) => i.precision === 'area')
  // Best callable option per trade: items are already ranked.
  const best = (filter === 'all' ? TRADES : [filter]).map((t) => items.find((i) => i.trade === t && i.phone)).filter((i): i is ServiceItem => !!i)

  // A badge clicked on the map opens its row.
  useEffect(() => {
    if (!focused) return
    setOpen(focused)
    const t = setTimeout(() => document.getElementById('svc-row-' + focused)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 60)
    return () => clearTimeout(t)
  }, [focused])

  const pick = (id: string) => {
    setOpen((cur) => (cur === id ? null : id))
    onFocus?.(id)
  }

  return (
    <div className="pb-4 text-sm">
      {/* Filter + map switch */}
      <div className="sticky top-0 z-10 flex flex-wrap items-center gap-2 border-b bg-background/95 px-5 py-2.5 backdrop-blur">
        <div className="flex overflow-hidden rounded-md border text-xs">
          {(['all', ...TRADES] as ServiceFilter[]).map((f) => (
            <button key={f} onClick={() => onFilter(f)} className={cn('flex items-center gap-1 px-2.5 py-1.5', filter === f ? 'bg-primary text-primary-foreground' : 'hover:bg-accent')}>
              {f !== 'all' && (f === 'plumber' ? <Wrench className="size-3" /> : <Zap className="size-3" />)}
              {f === 'all' ? 'All' : TRADE_META[f].plural} <span className="opacity-70">{f === 'all' ? items.length : count(f)}</span>
            </button>
          ))}
        </div>
        {onToggleMap && (
          <label className="ml-auto flex cursor-pointer items-center gap-1.5 text-xs">
            <input type="checkbox" checked={!!onMap} onChange={(e) => onToggleMap(e.target.checked)} className="size-3.5 accent-[var(--brand)]" />
            On map
          </label>
        )}
      </div>

      <div className="px-5 pt-3">
        {state === 'loading' && items.length === 0 && (
          <p className="flex items-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="size-3.5 animate-spin" /> Looking for plumbers and electricians nearby…
          </p>
        )}

        {/* Who do I call? */}
        {best.length > 0 && (
          <div className={cn('grid gap-2', best.length > 1 && 'sm:grid-cols-2')}>
            {best.map((b) => {
              const wa = whatsappHref(b.whatsapp ?? b.phone!)
              return (
                <div key={b.id} className="rounded-lg border bg-card p-3" style={{ borderTop: `3px solid ${TRADE_META[b.trade].color}` }}>
                  <p className="text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground">Nearest {TRADE_META[b.trade].label.toLowerCase()} to call</p>
                  <div className="mt-1.5 flex items-center gap-2">
                    <TradeBadge trade={b.trade} verified={b.verified} className="size-7 [&_svg]:size-3.5" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium" title={b.name}>
                        {b.name}
                      </span>
                      <span className="block text-[11px] text-muted-foreground">
                        {timeOf(b)}
                        {b.drive && ` · ${fmtKm(b.drive.km)}`}
                        {ratingText(b.rating) && ` · ★ ${ratingText(b.rating)}`}
                      </span>
                    </span>
                  </div>
                  <div className="mt-2.5 flex gap-1.5">
                    <a href={telHref(b.phone!)} className="inline-flex flex-1 items-center justify-center gap-1 rounded-md bg-primary px-2 py-1.5 text-xs text-primary-foreground hover:opacity-90">
                      <Phone className="size-3.5" /> Call
                    </a>
                    {wa && (
                      <a href={wa} target="_blank" rel="noreferrer" className="grid place-items-center rounded-md border px-2 hover:bg-accent" title="WhatsApp" aria-label={`WhatsApp ${b.name}`}>
                        <MessageCircle className="size-3.5" />
                      </a>
                    )}
                    {onFocus && (
                      <button onClick={() => pick(b.id)} className="grid place-items-center rounded-md border px-2 hover:bg-accent" title="Show route on map" aria-label={`Show route to ${b.name}`}>
                        <Navigation className="size-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}

        {/* One note instead of a warning on every row */}
        {shown.length > 0 && (unverified > 0 || approx) && (
          <p className="mt-3 flex gap-2 rounded-md bg-muted/60 px-3 py-2 text-[11px] leading-relaxed text-muted-foreground">
            <Info className="mt-0.5 size-3.5 shrink-0" />
            <span>
              {unverified > 0 && <>{unverified === shown.length ? 'All' : unverified} listed here {unverified === 1 ? 'is' : 'are'} unverified public directory listings: call before sending anyone to site. </>}
              {approx && (
                <>
                  <b className="font-semibold">≈</b> = approximate location (the listing names the area only).
                </>
              )}
            </span>
          </p>
        )}

        {state !== 'loading' && shown.length === 0 && (
          <div className="rounded-md bg-muted/60 p-3 text-xs text-muted-foreground">
            No {filter === 'all' ? 'plumbers or electricians' : TRADE_META[filter].plural.toLowerCase()} found within {SERVICE_RINGS_KM.at(-1)} km.
            {osmState === 'error' && ' OpenStreetMap did not respond, so only your vendor register was searched.'} Add the vendors you trust in{' '}
            <Link to="/sales/vendors" className="underline underline-offset-2">
              Vendors
            </Link>
            .
          </div>
        )}
      </div>

      {/* Everyone nearby: two lines each */}
      {shown.length > 0 && (
        <>
          <p className="px-5 pb-1.5 pt-4 text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
            All within {SERVICE_RINGS_KM.at(-1)} km · nearest first
          </p>
          <ul className="mx-3 divide-y rounded-md border">
            {shown.map((i) => {
              const isOpen = open === i.id
              const wa = i.whatsapp ? whatsappHref(i.whatsapp) : i.phone ? whatsappHref(i.phone) : null
              const approxPos = i.precision === 'area'
              return (
                <li
                  key={i.id}
                  id={'svc-row-' + i.id}
                  onMouseEnter={() => onHover?.(i.id)}
                  onMouseLeave={() => onHover?.(null)}
                  className={cn('transition-colors', (hovered === i.id || isOpen) && 'bg-accent/50', focused === i.id && 'bg-amber-500/10 ring-2 ring-inset ring-amber-500')}
                >
                  <div className="flex items-center gap-2.5 px-2.5 py-2">
                    <button onClick={() => pick(i.id)} className={cn('flex min-w-0 flex-1 items-center gap-2.5 text-left', !i.phone && !i.verified && 'opacity-70')} aria-expanded={isOpen}>
                      <TradeBadge trade={i.trade} verified={i.verified} approx={approxPos} className="size-7 [&_svg]:size-3.5" />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5">
                          <span className="truncate font-medium">{i.name}</span>
                          {ratingText(i.rating) && (
                            <span className="flex shrink-0 items-center gap-0.5 text-[11px] text-muted-foreground">
                              <Star className="size-3 fill-amber-400 text-amber-400" />
                              {ratingText(i.rating)}
                            </span>
                          )}
                        </span>
                        <span className="flex items-center gap-1 truncate text-[11px] text-muted-foreground">
                          {i.kind}
                          {area(i) && ` · ${area(i)}`}
                          {approxPos && (
                            <span className="font-semibold text-amber-700 dark:text-amber-400" title="Approximate location: the listing names the area only">
                              ≈
                            </span>
                          )}
                          {i.verified && <span className="font-medium text-emerald-700 dark:text-emerald-400">· Verified</span>}
                        </span>
                      </span>
                      <span className="shrink-0 text-right text-xs tabular-nums">
                        <span className="block font-medium">{timeOf(i)}</span>
                        {i.drive && <span className="block text-[11px] text-muted-foreground">{fmtKm(i.drive.km)}</span>}
                      </span>
                    </button>
                    {i.phone ? (
                      <a href={telHref(i.phone)} className="grid size-8 shrink-0 place-items-center rounded-full border hover:bg-accent" title={`Call ${i.phone}`} aria-label={`Call ${i.name}`}>
                        <Phone className="size-3.5" />
                      </a>
                    ) : (
                      <span className="grid size-8 shrink-0 place-items-center rounded-full border border-dashed text-muted-foreground/50" title="No phone number listed">
                        <Phone className="size-3.5" />
                      </span>
                    )}
                  </div>
                  {isOpen && (
                    <div className="space-y-1.5 px-2.5 pb-3 pl-12 text-[11px] text-muted-foreground">
                      {i.address && <p>{i.address}</p>}
                      {i.rating && <p>Rating: {i.rating}</p>}
                      {i.phone && <p>Phone: {i.phone}</p>}
                      {i.notes && <p>{i.notes}</p>}
                      <p>
                        {i.verified ? 'Verified by your team' : i.sourceLabel ? `From a public ${i.sourceLabel} listing, not checked by us` : 'In your register, not yet verified'}
                        {approxPos && '. Map position is approximate (area only)'}.
                      </p>
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {wa && (
                          <a href={wa} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 hover:bg-accent">
                            <MessageCircle className="size-3" /> WhatsApp
                          </a>
                        )}
                        {i.sourceUrl && (
                          <a href={i.sourceUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 hover:bg-accent">
                            {i.sourceLabel ?? 'Source'} listing <ExternalLink className="size-2.5" />
                          </a>
                        )}
                      </div>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        </>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 px-5 text-[11px] text-muted-foreground">
        <span>Drive times: OSRM, no live traffic · "~" = estimate</span>
        <Link to="/sales/vendors" className="ml-auto inline-flex items-center gap-1 underline-offset-2 hover:underline">
          <Plus className="size-3" /> Add a vendor
        </Link>
      </div>
    </div>
  )
}
