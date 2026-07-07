import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../api/client.js'

// ── Status config ──────────────────────────────────────────────────────────
const STATUS = {
  '': {
    label: 'Set Status', icon: '◌',
    desc:  'No decision set yet.',
    bg: 'bg-white', text: 'text-gray-400', border: 'border-gray-300', glow: '',
  },
  'in-review': {
    label: 'In Review', icon: '⚡',
    desc:  'Actively evaluating — due diligence in progress.',
    bg: 'bg-indigo-600', text: 'text-white', border: 'border-indigo-700', glow: 'shadow-indigo-200',
  },
  proceed: {
    label: 'Proceed', icon: '🚀',
    desc:  'Green light — moving forward with investment.',
    bg: 'bg-emerald-500', text: 'text-white', border: 'border-emerald-600', glow: 'shadow-emerald-200',
  },
  pass: {
    label: 'Pass', icon: '✕',
    desc:  'Decided not to invest at this time.',
    bg: 'bg-rose-500', text: 'text-white', border: 'border-rose-600', glow: 'shadow-rose-200',
  },
  closed: {
    label: 'Closed', icon: '✓',
    desc:  'Deal finalized or process complete.',
    bg: 'bg-gray-500', text: 'text-white', border: 'border-gray-600', glow: '',
  },
}

const BORDER_ACCENT = {
  '':          'border-l-gray-200',
  'in-review': 'border-l-indigo-400',
  proceed:     'border-l-emerald-400',
  pass:        'border-l-rose-400',
  closed:      'border-l-gray-400',
}

const STAGE_PILL = {
  'pre-seed': 'bg-purple-50 text-purple-600 border-purple-200',
  seed:       'bg-sky-50 text-sky-600 border-sky-200',
  'series-a': 'bg-green-50 text-green-600 border-green-200',
  'series-b': 'bg-teal-50 text-teal-600 border-teal-200',
  growth:     'bg-orange-50 text-orange-600 border-orange-200',
}

const AVATAR_COLORS = [
  'from-indigo-500 to-indigo-600', 'from-violet-500 to-violet-600',
  'from-pink-500 to-pink-600',     'from-sky-500 to-sky-600',
  'from-emerald-500 to-emerald-600','from-amber-500 to-amber-600',
  'from-rose-400 to-rose-500',
]

// ── Helpers ────────────────────────────────────────────────────────────────
function avatarGradient(name) {
  let h = 0
  for (let i = 0; i < name.length; i++) h = name.charCodeAt(i) + ((h << 5) - h)
  return AVATAR_COLORS[Math.abs(h) % AVATAR_COLORS.length]
}
function initials(name) {
  return name.split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase()
}
function formatDate(iso) {
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}
function getSector(c) { return c.sector_field || c.sector || null }
function groupBySector(companies) {
  const groups = {}
  for (const c of companies) {
    const s = getSector(c) || 'Uncategorized'
    if (!groups[s]) groups[s] = []
    groups[s].push(c)
  }
  return Object.entries(groups).sort(([a], [b]) => {
    if (a === 'Uncategorized') return 1
    if (b === 'Uncategorized') return -1
    return a.localeCompare(b)
  })
}

// ── StatusBadge ────────────────────────────────────────────────────────────
function StatusBadge({ companyId, initial }) {
  const [decision, setDecision] = useState(initial || '')
  const [open, setOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const ref = useRef(null)

  useEffect(() => {
    if (!open) return
    function handler(e) {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [open])

  async function select(val) {
    setOpen(false)
    if (val === decision) return
    setDecision(val)
    setSaving(true)
    try { await api.upsertField(companyId, 'internal.decision', val || null) }
    finally { setSaving(false) }
  }

  const cfg = STATUS[decision] || STATUS['']

  return (
    <div ref={ref} className="relative" onClick={e => e.stopPropagation()}>
      <button
        onClick={() => setOpen(v => !v)}
        disabled={saving}
        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition-all disabled:opacity-60 ${cfg.bg} ${cfg.text} ${cfg.border} ${decision ? `shadow-md ${cfg.glow}` : 'shadow-sm'}`}
      >
        <span className="text-sm leading-none">{cfg.icon}</span>
        <span className="uppercase tracking-wide whitespace-nowrap">{cfg.label}</span>
        <span className="opacity-60 text-[10px]">▾</span>
      </button>

      {open && (
        <>
          {/* Invisible backdrop to catch outside clicks */}
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute right-0 top-full mt-2 bg-white rounded-xl shadow-2xl border border-gray-100 z-50 w-64">
            <div className="p-2 space-y-1">
              {Object.entries(STATUS).filter(([k]) => k !== '').map(([key, c]) => (
                <button
                  key={key}
                  onClick={() => select(key)}
                  className={`w-full text-left px-3 py-2.5 rounded-lg flex items-start gap-3 transition-colors ${decision === key ? 'bg-gray-50' : 'hover:bg-gray-50'}`}
                >
                  <span className={`inline-flex items-center justify-center w-7 h-7 rounded-lg text-sm flex-shrink-0 mt-0.5 ${c.bg} ${c.text}`}>
                    {c.icon}
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className={`text-xs font-bold uppercase tracking-wide ${decision === key ? 'text-gray-900' : 'text-gray-700'}`}>
                        {c.label}
                      </span>
                      {decision === key && <span className="text-indigo-500 text-xs">✓</span>}
                    </div>
                    <p className="text-[10px] text-gray-400 leading-snug mt-0.5">{c.desc}</p>
                  </div>
                </button>
              ))}
              {decision && (
                <>
                  <div className="h-px bg-gray-100 mx-2" />
                  <button
                    onClick={() => select('')}
                    className="w-full text-left px-3 py-2 text-xs text-gray-400 hover:text-gray-600 hover:bg-gray-50 rounded-lg transition-colors"
                  >
                    Clear status
                  </button>
                </>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  )
}

// ── Comment section ────────────────────────────────────────────────────────
function CommentSection({ companyId }) {
  const [comments, setComments] = useState(null)
  const [draft, setDraft] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    api.listComments(companyId).then(setComments).catch(() => setComments([]))
  }, [companyId])

  async function handleAdd(e) {
    e.preventDefault()
    if (!draft.trim()) return
    setSaving(true)
    try {
      const c = await api.addComment(companyId, draft.trim())
      setComments(prev => [...prev, c])
      setDraft('')
    } finally { setSaving(false) }
  }

  if (comments === null) return <p className="text-xs text-gray-400 px-4 py-3">Loading…</p>

  return (
    <div className="px-4 pb-4 pt-3" onClick={e => e.stopPropagation()}>
      {comments.length > 0 && (
        <ul className="space-y-2 mb-3">
          {comments.map(c => (
            <li key={c.id} className="flex gap-2.5 items-start">
              <div className="w-5 h-5 rounded-full bg-gradient-to-br from-indigo-400 to-indigo-500 flex items-center justify-center flex-shrink-0 mt-0.5">
                <span className="text-[8px] text-white font-bold">VC</span>
              </div>
              <div className="flex-1 bg-gray-50 rounded-lg px-2.5 py-1.5">
                <span className="text-xs text-gray-700">{c.text}</span>
                <span className="text-[10px] text-gray-400 ml-2">{formatDate(c.created_at)}</span>
              </div>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={handleAdd} className="flex gap-2">
        <input
          value={draft}
          onChange={e => setDraft(e.target.value)}
          placeholder="Add a comment…"
          className="flex-1 bg-gray-50 border border-gray-200 rounded-lg px-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-300 focus:bg-white"
        />
        <button
          type="submit"
          disabled={saving || !draft.trim()}
          className="px-3 py-1.5 bg-indigo-600 text-white rounded-lg text-xs font-medium hover:bg-indigo-700 disabled:opacity-40 transition-colors"
        >
          Post
        </button>
      </form>
    </div>
  )
}

// ── Company card ───────────────────────────────────────────────────────────
function CompanyCard({ company }) {
  const nav = useNavigate()
  const [showComments, setShowComments] = useState(false)
  const border = BORDER_ACCENT[company.decision || '']

  return (
    // No overflow-hidden — it clips the absolutely-positioned dropdown
    <div className={`bg-white rounded-xl border border-gray-200 border-l-4 ${border} shadow-sm hover:shadow-md transition-shadow`}>

      {/* Clickable main area */}
      <div
        className="px-4 py-4 cursor-pointer group flex items-center gap-3"
        onClick={() => nav(`/companies/${company.id}`)}
      >
        {/* Avatar */}
        <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${avatarGradient(company.name)} flex items-center justify-center flex-shrink-0 shadow-sm`}>
          <span className="text-white text-xs font-black tracking-wide">{initials(company.name)}</span>
        </div>

        {/* Name + description + rationale */}
        <div className="flex-1 min-w-0">
          <span className="font-semibold text-gray-900 group-hover:text-indigo-700 transition-colors">
            {company.name}
          </span>
          {company.description && (
            <p className="text-xs text-gray-500 mt-0.5 truncate">{company.description}</p>
          )}
          {company.decision_rationale && (
            <p className="text-xs text-gray-400 mt-0.5 truncate italic">"{company.decision_rationale}"</p>
          )}
        </div>

        {/* Right controls — stop nav propagation for status badge */}
        <div className="flex items-center gap-2 flex-shrink-0" onClick={e => e.stopPropagation()}>
          {company.stage && (
            <span className={`hidden md:inline-flex text-xs px-2 py-0.5 rounded-full font-medium border ${STAGE_PILL[company.stage] || 'bg-gray-50 text-gray-500 border-gray-200'}`}>
              {company.stage}
            </span>
          )}
          <StatusBadge companyId={company.id} initial={company.decision} />
          {company.extraction_started_at && (
            <span className="inline-flex items-center gap-1 text-[10px] text-indigo-500 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded-full font-semibold whitespace-nowrap">
              <svg className="w-3 h-3 animate-spin" viewBox="0 0 24 24" fill="none">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3"/>
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
              </svg>
              Updating
            </span>
          )}
          {company.pending_suggestions_count > 0 && (
            <span className="inline-flex items-center gap-1 text-xs bg-amber-50 text-amber-600 border border-amber-200 px-2 py-0.5 rounded-full font-medium whitespace-nowrap">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-400 inline-block animate-pulse" />
              {company.pending_suggestions_count}
            </span>
          )}
        </div>

        <span className="text-gray-300 group-hover:text-indigo-400 transition-colors flex-shrink-0">›</span>
      </div>

      {/* Comments footer */}
      <div className="border-t border-gray-100" onClick={e => e.stopPropagation()}>
        <button
          onClick={() => setShowComments(v => !v)}
          className="w-full text-left px-4 py-2 text-xs text-gray-400 hover:text-gray-600 flex items-center gap-1.5 transition-colors"
        >
          <span className="text-[10px]">{showComments ? '▾' : '▸'}</span>
          Comments
        </button>
        {showComments && <CommentSection companyId={company.id} />}
      </div>
    </div>
  )
}

// ── Sector group header ────────────────────────────────────────────────────
function SectorGroup({ sector, companies }) {
  return (
    <div>
      <div className="flex items-center gap-2 mb-3">
        <div className="w-1.5 h-1.5 rounded-full bg-indigo-400 flex-shrink-0" />
        <h3 className="text-xs font-bold text-gray-500 uppercase tracking-widest whitespace-nowrap">{sector}</h3>
        <span className="text-[10px] text-gray-300 font-medium">{companies.length}</span>
        <div className="flex-1 h-px bg-gray-100" />
      </div>
      <div className="flex flex-col gap-2">
        {companies.map(c => <CompanyCard key={c.id} company={c} />)}
      </div>
    </div>
  )
}

// ── Pipeline stats / filter tabs ───────────────────────────────────────────
function PipelineStats({ companies, filter, onFilter }) {
  const tabs = [
    { key: '',          label: 'All' },
    { key: 'in-review', label: 'In Review' },
    { key: 'proceed',   label: 'Proceed' },
    { key: 'pass',      label: 'Pass' },
    { key: 'closed',    label: 'Closed' },
  ]
  const counts = Object.fromEntries(
    tabs.map(({ key }) => [key, key ? companies.filter(c => c.decision === key).length : companies.length])
  )

  return (
    <div className="flex items-center gap-1.5 flex-wrap">
      {tabs.map(({ key, label }) => {
        const cfg = STATUS[key] || {}
        const active = filter === key
        return (
          <button
            key={key}
            onClick={() => onFilter(key)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-all ${
              active
                ? key
                  ? `${cfg.bg} ${cfg.text} ${cfg.border} shadow-sm`
                  : 'bg-gray-900 text-white border-gray-900 shadow-sm'
                : 'bg-white border-gray-200 text-gray-600 hover:border-gray-300 hover:shadow-sm'
            }`}
          >
            {key && <span>{cfg.icon}</span>}
            {label}
            <span className={`inline-flex items-center justify-center min-w-[1.125rem] h-[1.125rem] rounded-full text-[10px] font-bold px-1 ${
              active ? 'bg-white/20' : 'bg-gray-100 text-gray-500'
            }`}>
              {counts[key]}
            </span>
          </button>
        )
      })}
    </div>
  )
}

// ── Page ───────────────────────────────────────────────────────────────────
export default function Dashboard() {
  const [companies, setCompanies] = useState([])
  const [loading, setLoading] = useState(true)
  const [creating, setCreating] = useState(false)
  const [newName, setNewName] = useState('')
  const [filter, setFilter] = useState('')
  const [error, setError] = useState(null)
  const [merging, setMerging] = useState(false)

  function fetchCompanies() {
    return api.listCompanies().then(setCompanies).catch(e => setError(e.message))
  }

  useEffect(() => {
    fetchCompanies().finally(() => setLoading(false))
  }, [])

  // Poll while any company is still extracting
  useEffect(() => {
    const anyExtracting = companies.some(c => c.extraction_started_at)
    if (!anyExtracting) return
    const id = setInterval(fetchCompanies, 8000)
    return () => clearInterval(id)
  }, [companies])

  async function handleMergeSectors() {
    setMerging(true)
    try {
      await api.normalizeSectors()
      await fetchCompanies()
    } finally {
      setMerging(false)
    }
  }

  async function handleCreate(e) {
    e.preventDefault()
    if (!newName.trim()) return
    try {
      const company = await api.createCompany({ name: newName.trim() })
      setCompanies(prev => [company, ...prev])
      setNewName('')
      setCreating(false)
    } catch (e) { setError(e.message) }
  }

  if (loading) return <div className="flex items-center justify-center py-32 text-gray-400 text-sm">Loading…</div>
  if (error) return <p className="text-red-500 text-sm">{error}</p>

  const visible = filter ? companies.filter(c => (c.decision || '') === filter) : companies
  const grouped = groupBySector(visible)
  const sectorCount = groupBySector(companies).length

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight">Pipeline</h1>
          <p className="text-sm text-gray-400 mt-0.5">
            {companies.length} compan{companies.length === 1 ? 'y' : 'ies'} · {sectorCount} sector{sectorCount !== 1 ? 's' : ''}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {sectorCount >= 2 && (
            <button
              onClick={handleMergeSectors}
              disabled={merging}
              title="Ask AI to merge similar sector labels into one group"
              className="px-3 py-2 border border-gray-200 text-gray-500 rounded-lg text-sm font-medium hover:bg-gray-50 disabled:opacity-50 transition-colors flex items-center gap-1.5"
            >
              {merging ? (
                <>
                  <svg className="w-3.5 h-3.5 animate-spin" viewBox="0 0 24 24" fill="none">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3"/>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
                  </svg>
                  Merging…
                </>
              ) : '⊕ Merge sectors'}
            </button>
          )}
          <button
            onClick={() => setCreating(true)}
            className="px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700 shadow-sm transition-colors flex-shrink-0"
          >
            + New company
          </button>
        </div>
      </div>

      {/* Create form */}
      {creating && (
        <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm">
          <p className="text-sm font-medium text-gray-700 mb-3">Add a new company</p>
          <form onSubmit={handleCreate} className="flex gap-2">
            <input
              autoFocus
              value={newName}
              onChange={e => setNewName(e.target.value)}
              placeholder="Company name"
              className="flex-1 border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
            />
            <button type="submit" className="px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700">Create</button>
            <button type="button" onClick={() => setCreating(false)} className="px-4 py-2 border border-gray-200 rounded-lg text-sm text-gray-600 hover:bg-gray-50">Cancel</button>
          </form>
        </div>
      )}

      {/* Filter tabs */}
      {companies.length > 0 && (
        <PipelineStats companies={companies} filter={filter} onFilter={setFilter} />
      )}

      {/* Company list */}
      {companies.length === 0 ? (
        <div className="text-center py-24 text-gray-400">
          <div className="text-4xl mb-3">📋</div>
          <p className="text-base font-medium text-gray-500">No companies yet</p>
          <p className="text-sm mt-1">Create your first deal or sync Gmail to get started.</p>
        </div>
      ) : visible.length === 0 ? (
        <div className="text-center py-16 text-gray-400">
          <p className="text-sm">No companies with this status.</p>
          <button onClick={() => setFilter('')} className="text-xs text-indigo-500 hover:underline mt-1">Clear filter</button>
        </div>
      ) : (
        <div className="flex flex-col gap-8">
          {grouped.map(([sector, cos]) => (
            <SectorGroup key={sector} sector={sector} companies={cos} />
          ))}
        </div>
      )}
    </div>
  )
}
