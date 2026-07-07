import { useCallback, useEffect, useState } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { api } from '../api/client.js'
import FieldWithDiff from '../components/FieldWithDiff.jsx'

const DECISION_BADGE = {
  'in-review': 'bg-indigo-100 text-indigo-700',
  proceed:     'bg-emerald-100 text-emerald-700',
  pass:        'bg-rose-100 text-rose-600',
  closed:      'bg-gray-100 text-gray-500',
}

const AVATAR_COLORS = [
  'from-indigo-500 to-indigo-600', 'from-violet-500 to-violet-600',
  'from-pink-500 to-pink-600',     'from-sky-500 to-sky-600',
  'from-emerald-500 to-emerald-600','from-amber-500 to-amber-600',
]
function avatarGradient(name) {
  let h = 0
  for (let i = 0; i < name.length; i++) h = name.charCodeAt(i) + ((h << 5) - h)
  return AVATAR_COLORS[Math.abs(h) % AVATAR_COLORS.length]
}
function initials(name) {
  return name.split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase()
}

// ── Similar companies section ──────────────────────────────────────────────
function SimilarCompanies({ currentId, sector }) {
  const [all, setAll] = useState([])

  useEffect(() => {
    api.listCompanies().then(setAll).catch(() => {})
  }, [])

  if (!sector) return null

  const similar = all.filter(c =>
    String(c.id) !== String(currentId) &&
    (c.sector_field === sector || c.sector === sector)
  )

  if (similar.length === 0) return null

  return (
    <div className="bg-white border rounded-xl overflow-hidden shadow-sm">
      <div className="bg-gradient-to-r from-indigo-50 to-purple-50 border-b px-4 py-3 flex items-center gap-2">
        <span className="text-indigo-500">⚡</span>
        <h2 className="text-xs font-bold text-gray-700 uppercase tracking-wider">
          Similar Companies in Pipeline
        </h2>
        <span className="ml-auto text-xs text-gray-400">{sector}</span>
      </div>
      <div className="divide-y">
        {similar.map(c => (
          <Link
            key={c.id}
            to={`/companies/${c.id}`}
            className="flex items-center gap-3 px-4 py-3 hover:bg-gray-50 transition-colors"
          >
            <div className={`w-8 h-8 rounded-lg bg-gradient-to-br ${avatarGradient(c.name)} flex items-center justify-center flex-shrink-0`}>
              <span className="text-white text-[10px] font-black">{initials(c.name)}</span>
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-gray-800">{c.name}</p>
              {c.description && (
                <p className="text-xs text-gray-400 truncate">{c.description}</p>
              )}
            </div>
            <div className="flex items-center gap-2 flex-shrink-0">
              {c.stage && (
                <span className="text-xs text-gray-400">{c.stage}</span>
              )}
              {c.decision && (
                <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${DECISION_BADGE[c.decision] || 'bg-gray-100 text-gray-500'}`}>
                  {c.decision}
                </span>
              )}
              <span className="text-gray-300 text-xs">›</span>
            </div>
          </Link>
        ))}
      </div>
    </div>
  )
}

// ── Main page ──────────────────────────────────────────────────────────────
export default function CompanyDetail() {
  const { id } = useParams()
  const nav = useNavigate()

  const [company, setCompany] = useState(null)
  const [schema, setSchema] = useState([])
  const [fieldMap, setFieldMap] = useState({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [reExtracting, setReExtracting] = useState(false)
  const [acceptingAll, setAcceptingAll] = useState(false)
  const [rejectingAll, setRejectingAll] = useState(false)
  const [statusMsg, setStatusMsg] = useState(null)

  const reload = useCallback(async () => {
    try {
      const [co, sc, fields, suggestions] = await Promise.all([
        api.getCompany(id),
        api.getSchema(),
        api.getFields(id),
        api.getSuggestions(id),
      ])
      setCompany(co)
      setSchema(sc)
      const fm = {}
      for (const f of fields) fm[f.field_key] = { field: f, suggestions: [], notes: [] }
      for (const s of suggestions) {
        if (!fm[s.field_key]) fm[s.field_key] = { field: null, suggestions: [], notes: [] }
        if (s.status === 'noted') {
          fm[s.field_key].notes.push(s)
        } else {
          fm[s.field_key].suggestions.push(s)
        }
      }
      setFieldMap(fm)
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => { reload() }, [reload])

  async function handleDelete() {
    if (!window.confirm(`Delete ${company.name} and reset all matched intake items?`)) return
    await api.deleteCompany(id)
    nav('/')
  }

  async function handleReExtract() {
    setReExtracting(true)
    setStatusMsg(null)
    try {
      const res = await api.reExtract(id)
      setStatusMsg(`Re-extracting from ${res.intake_items} intake item(s) — refreshing in ~20s.`)
      setTimeout(() => { reload(); setStatusMsg(null) }, 20000)
    } catch (e) {
      setStatusMsg(e.message)
    } finally {
      setReExtracting(false)
    }
  }

  async function handleAcceptAll() {
    setAcceptingAll(true)
    setStatusMsg(null)
    try {
      const res = await api.acceptAll(id)
      setStatusMsg(`Accepted ${res.accepted} suggestion${res.accepted !== 1 ? 's' : ''}.`)
      await reload()
      setTimeout(() => setStatusMsg(null), 3000)
    } catch (e) {
      setStatusMsg(e.message)
    } finally {
      setAcceptingAll(false)
    }
  }

  async function handleSave(fieldKey, value) {
    await api.upsertField(id, fieldKey, value)
    await reload()
  }
  async function handleRejectAll() {
    setRejectingAll(true)
    setStatusMsg(null)
    try {
      const res = await api.rejectAll(id)
      setStatusMsg(`Rejected ${res.rejected} suggestion${res.rejected !== 1 ? 's' : ''}.`)
      await reload()
      setTimeout(() => setStatusMsg(null), 3000)
    } catch (e) {
      setStatusMsg(e.message)
    } finally {
      setRejectingAll(false)
    }
  }

  async function handleAccept(suggestionId) {
    await api.acceptSuggestion(suggestionId)
    await reload()
  }
  async function handleReject(suggestionId) {
    await api.rejectSuggestion(suggestionId)
    await reload()
  }
  async function handleNote(suggestionId, note) {
    await api.noteSuggestion(suggestionId, note)
    await reload()
  }

  if (loading) return <p className="text-gray-400 text-sm">Loading…</p>
  if (error) return <p className="text-red-500 text-sm">{error}</p>
  if (!company) return <p className="text-gray-400 text-sm">Company not found.</p>

  const pending = company.pending_suggestions_count
  const sector = company.sector_field || company.sector || null

  return (
    <div>
      {/* Header */}
      <div className="flex items-center gap-3 mb-6 flex-wrap">
        <button onClick={() => nav('/')} className="text-gray-400 hover:text-gray-600 text-sm">
          ← Back
        </button>
        <div className={`w-8 h-8 rounded-lg bg-gradient-to-br ${avatarGradient(company.name)} flex items-center justify-center flex-shrink-0`}>
          <span className="text-white text-[10px] font-black">{initials(company.name)}</span>
        </div>
        <h1 className="text-xl font-bold text-gray-900">{company.name}</h1>
        {sector && <span className="text-sm text-gray-400">{sector}</span>}

        <div className="ml-auto flex items-center gap-2 flex-wrap">
          {pending > 0 && (
            <>
              <span className="text-xs bg-amber-50 text-amber-600 border border-amber-200 px-2.5 py-1 rounded-full font-medium">
                {pending} pending
              </span>
              <button
                onClick={handleAcceptAll}
                disabled={acceptingAll || rejectingAll}
                className="px-3 py-1.5 bg-emerald-600 text-white rounded-lg text-xs font-medium hover:bg-emerald-700 disabled:opacity-50 shadow-sm"
              >
                {acceptingAll ? 'Accepting…' : '✓ Accept all'}
              </button>
              <button
                onClick={handleRejectAll}
                disabled={rejectingAll || acceptingAll}
                className="px-3 py-1.5 border border-rose-200 text-rose-600 rounded-lg text-xs font-medium hover:bg-rose-50 disabled:opacity-50"
              >
                {rejectingAll ? 'Rejecting…' : '✕ Reject all'}
              </button>
            </>
          )}
          <button
            onClick={handleReExtract}
            disabled={reExtracting}
            className="px-3 py-1.5 border border-indigo-300 text-indigo-700 rounded-lg text-xs font-medium hover:bg-indigo-50 disabled:opacity-50"
          >
            {reExtracting ? 'Re-extracting…' : '↺ Re-run extraction'}
          </button>
          <button
            onClick={handleDelete}
            className="px-3 py-1.5 border border-red-200 text-red-600 rounded-lg text-xs font-medium hover:bg-red-50"
          >
            Delete
          </button>
        </div>
      </div>

      {/* Status message */}
      {statusMsg && (
        <div className="mb-4 px-4 py-2.5 bg-indigo-50 border border-indigo-200 rounded-lg text-sm text-indigo-800">
          {statusMsg}
        </div>
      )}

      {/* DD form */}
      <div className="space-y-4">
        {schema.map((section) => (
          <div key={section.section} className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-sm">
            <div className="bg-gray-50 border-b px-4 py-2.5">
              <h2 className="text-xs font-bold text-gray-500 uppercase tracking-wider">{section.label}</h2>
            </div>
            <div className="divide-y divide-gray-100">
              {section.fields.map((fieldDef) => {
                const entry = fieldMap[fieldDef.key] || { field: null, suggestions: [] }
                return (
                  <FieldWithDiff
                    key={fieldDef.key}
                    fieldDef={fieldDef}
                    field={entry.field}
                    suggestions={entry.suggestions}
                    notes={entry.notes}
                    onSave={(value) => handleSave(fieldDef.key, value)}
                    onAccept={handleAccept}
                    onReject={handleReject}
                    onNote={handleNote}
                  />
                )
              })}
            </div>
          </div>
        ))}

        {/* Similar companies */}
        <SimilarCompanies currentId={id} sector={sector} />
      </div>
    </div>
  )
}
