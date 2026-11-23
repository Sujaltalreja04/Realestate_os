import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { Download, ExternalLink, FileUp, Map as MapIcon, Plus, RotateCcw, Save, Search, Trash2 } from 'lucide-react'
import { Page, PageHeader } from '@/components/page'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { fmtKm, haversineKm, parseCoords } from '@/features/map/geo'
import { useAssets } from '@/features/assets/store'
import { TradeBadge } from './NearbyServices'
import { addVendors, deleteVendor, newVendor, reloadDirectoryVendors, saveVendor, TRADE_META, TRADES, useVendors, VENDOR_CSV_TEMPLATE, vendorsFromCsv, vendorsToCsv, type Trade, type Vendor } from './store'

function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

const coordText = (v: Vendor) => `${v.center[1].toFixed(6)}, ${v.center[0].toFixed(6)}`

/** Admin: the plumbers and electricians the team trusts. Shown on the map around each building as solid badges. */
export default function VendorsAdminPage() {
  const vendors = useVendors()
  const assets = useAssets()
  const home = assets.find((a) => a.id === 'shivalik-shilp') ?? assets[0]
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [draft, setDraft] = useState<Vendor | null>(null)
  const [coords, setCoords] = useState('')
  const [q, setQ] = useState('')
  const [trade, setTrade] = useState<'all' | Trade>('all')
  const csvInput = useRef<HTMLInputElement>(null)

  const stored = vendors.find((v) => v.id === selectedId) ?? null
  useEffect(() => {
    if (!stored) return
    setDraft(stored)
    setCoords(coordText(stored))
    // Only when another vendor is picked; edits in progress are kept.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId])

  const list = useMemo(() => {
    const query = q.trim().toLowerCase()
    return vendors
      .filter((v) => trade === 'all' || v.trade === trade)
      .filter((v) => !query || `${v.name} ${v.phone ?? ''} ${v.address ?? ''}`.toLowerCase().includes(query))
      .sort((a, b) => Number(b.verified) - Number(a.verified) || a.name.localeCompare(b.name))
  }, [vendors, q, trade])

  function startNew() {
    const v = newVendor(home?.center ?? [72.5069855, 23.0245701], trade === 'all' ? 'plumber' : trade)
    setSelectedId(null)
    setDraft(v)
    setCoords('')
  }

  function save() {
    if (!draft) return
    if (!draft.name.trim()) return toast.error('Give the vendor a name.')
    const c = parseCoords(coords)
    if (!c) return toast.error('Add the location as "lat, lng" or paste a Google Maps link.')
    const v = { ...draft, name: draft.name.trim(), center: c }
    saveVendor(v)
    setSelectedId(v.id)
    toast.success(`${v.name} saved. It shows on the map around buildings within 3 km.`)
  }

  async function onCsv(file: File) {
    try {
      const { vendors: rows, skipped } = vendorsFromCsv(await file.text())
      if (!rows.length) return toast.error(`No vendor rows found${skipped ? ` (${skipped} skipped: each needs a name, trade and lat/lng)` : ''}.`)
      addVendors(rows)
      toast.success(`${rows.length} vendors added${skipped ? `, ${skipped} rows skipped` : ''}.`)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not read the CSV.')
    }
  }

  const set = <K extends keyof Vendor>(k: K, v: Vendor[K]) => setDraft((d) => (d ? { ...d, [k]: v } : d))
  const parsed = parseCoords(coords)

  return (
    <Page>
      <PageHeader
        title="Vendors"
        description="Plumbers and electricians your team trusts. They appear as solid badges around each building on the map; OpenStreetMap listings fill in around them as outlined, unverified badges. Saved in this browser for the demo."
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => download('vendors-template.csv', VENDOR_CSV_TEMPLATE, 'text/csv')}>
              <Download className="size-4" /> CSV template
            </Button>
            <Button variant="outline" size="sm" onClick={() => csvInput.current?.click()}>
              <FileUp className="size-4" /> Import CSV
            </Button>
            <Button variant="outline" size="sm" disabled={!vendors.length} onClick={() => download(`vendors-${new Date().toISOString().slice(0, 10)}.csv`, vendorsToCsv(vendors), 'text/csv')}>
              <Download className="size-4" /> Export CSV
            </Button>
            <Button size="sm" onClick={startNew}>
              <Plus className="size-4" /> New vendor
            </Button>
            <input ref={csvInput} type="file" accept=".csv,text/csv" hidden onChange={(e) => (e.target.files?.[0] && void onCsv(e.target.files[0]), (e.target.value = ''))} />
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
        <aside className="space-y-2">
          <label className="flex items-center gap-2 rounded-lg border bg-card px-2.5 focus-within:ring-2 focus-within:ring-ring/40">
            <Search className="size-4 text-muted-foreground" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, phone or area" className="h-9 min-w-0 flex-1 bg-transparent text-sm outline-none" />
          </label>
          <div className="flex overflow-hidden rounded-md border text-xs">
            {(['all', ...TRADES] as const).map((t) => (
              <button key={t} onClick={() => setTrade(t)} className={cn('flex-1 px-2 py-1.5', trade === t ? 'bg-primary text-primary-foreground' : 'hover:bg-accent')}>
                {t === 'all' ? 'All' : TRADE_META[t].plural}
              </button>
            ))}
          </div>
          {list.length === 0 && (
            <p className="rounded-md bg-muted/60 p-3 text-xs text-muted-foreground">
              {vendors.length ? 'No vendor matches.' : 'No vendors yet. Add one, or import a CSV (download the template to see the columns).'}
            </p>
          )}
          {list.map((v) => (
            <button
              key={v.id}
              onClick={() => setSelectedId(v.id)}
              className={cn('flex w-full items-center gap-3 rounded-md border px-3 py-2.5 text-left text-sm', v.id === draft?.id ? 'border-primary bg-primary/5' : 'hover:bg-accent')}
            >
              <TradeBadge trade={v.trade} verified={v.verified} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{v.name}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {v.kind ?? TRADE_META[v.trade].label} · {v.verified ? 'Verified' : v.source ? `${v.source.label} · unverified` : 'Not verified'}
                  {home ? ` · ${fmtKm(haversineKm(home.center, v.center))} from ${home.name}` : ''}
                </span>
              </span>
            </button>
          ))}
          <button
            onClick={() => {
              if (confirm('Reload the public directory listings near Shivalik Shilp? Edits you made to those entries are replaced; vendors you added are kept.')) reloadDirectoryVendors()
            }}
            className="mt-3 flex items-center gap-1.5 px-1 text-xs text-muted-foreground hover:text-foreground"
          >
            <RotateCcw className="size-3" /> Reload directory listings
          </button>
        </aside>

        {!draft ? (
          <p className="text-sm text-muted-foreground">Select a vendor or add a new one.</p>
        ) : (
          <section className="h-fit rounded-xl border bg-card p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 font-semibold">
                <TradeBadge trade={draft.trade} verified={draft.verified} /> {stored ? 'Edit vendor' : 'New vendor'}
              </h3>
              <div className="flex flex-wrap gap-2">
                {home && (
                  <Button asChild variant="outline" size="sm">
                    <Link to={`/map?asset=${encodeURIComponent(home.id)}`}>
                      <MapIcon className="size-4" /> Open map
                    </Link>
                  </Button>
                )}
                {stored && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      if (!confirm(`Delete ${stored.name}?`)) return
                      deleteVendor(stored.id)
                      setSelectedId(null)
                      setDraft(null)
                    }}
                  >
                    <Trash2 className="size-4" /> Delete
                  </Button>
                )}
                <Button size="sm" onClick={save}>
                  <Save className="size-4" /> Save
                </Button>
              </div>
            </div>
            {draft.source && (
              <p className="mb-4 rounded-md bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
                From a public{' '}
                {draft.source.url ? (
                  <a href={draft.source.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 underline underline-offset-2">
                    {draft.source.label} listing <ExternalLink className="size-2.5" />
                  </a>
                ) : (
                  `${draft.source.label} listing`
                )}
                {draft.rating ? ` · rated ${draft.rating}` : ''}
                {draft.precision === 'area' ? ' · the listing gives only the area, so the map position is approximate' : draft.precision === 'landmark' ? ' · placed at the landmark named in the address' : ''}. Call them and tick Verified once checked.
              </p>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Name">
                <Input value={draft.name} onChange={(e) => set('name', e.target.value)} placeholder="e.g. Shah Plumbing Works" />
              </Field>
              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-muted-foreground">Trade</span>
                <div className="flex overflow-hidden rounded-md border text-sm" role="group" aria-label="Trade">
                  {TRADES.map((t) => (
                    <button key={t} type="button" onClick={() => set('trade', t)} className={cn('flex-1 px-3 py-2', draft.trade === t ? 'bg-primary text-primary-foreground' : 'hover:bg-accent')}>
                      {TRADE_META[t].label}
                    </button>
                  ))}
                </div>
              </div>
              <Field label="Phone">
                <Input value={draft.phone ?? ''} onChange={(e) => set('phone', e.target.value || undefined)} placeholder="+91 98765 43210" inputMode="tel" />
              </Field>
              <Field label="WhatsApp (if different)">
                <Input value={draft.whatsapp ?? ''} onChange={(e) => set('whatsapp', e.target.value || undefined)} placeholder="Same as phone" inputMode="tel" />
              </Field>
              <Field label="Location" hint={parsed ? `${fmtKm(home ? haversineKm(home.center, parsed) : 0)} from ${home?.name ?? 'the building'}` : '"lat, lng" or a Google Maps link'}>
                <Input value={coords} onChange={(e) => setCoords(e.target.value)} placeholder="23.0262, 72.5101" className={cn(coords && !parsed && 'border-destructive')} />
              </Field>
              <Field label="Address">
                <Input value={draft.address ?? ''} onChange={(e) => set('address', e.target.value || undefined)} placeholder="Shop no., street, area" />
              </Field>
              <label className="flex items-start gap-2.5 rounded-md border p-3 text-sm sm:col-span-2">
                <input type="checkbox" checked={draft.verified} onChange={(e) => set('verified', e.target.checked)} className="mt-0.5 size-4 accent-[var(--brand)]" />
                <span>
                  <span className="block font-medium">Verified by the team</span>
                  <span className="block text-xs text-muted-foreground">Tick only after checking them (references, licence, or a job done). Verified vendors show as solid badges and rank first.</span>
                </span>
              </label>
              <Field label="Notes" className="sm:col-span-2">
                <textarea
                  value={draft.notes ?? ''}
                  onChange={(e) => set('notes', e.target.value || undefined)}
                  rows={3}
                  placeholder="Rates, working hours, buildings they already service…"
                  className="w-full rounded-md border bg-transparent px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                />
              </Field>
            </div>
          </section>
        )}
      </div>
    </Page>
  )
}

function Field({ label, hint, className, children }: { label: string; hint?: string; className?: string; children: React.ReactNode }) {
  return (
    <label className={cn('block space-y-1.5', className)}>
      <span className="block text-xs font-medium text-muted-foreground">{label}</span>
      {children}
      {hint && <span className="block text-[11px] text-muted-foreground">{hint}</span>}
    </label>
  )
}
