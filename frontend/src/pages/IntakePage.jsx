import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api/client.js'
import EntityResolutionModal from '../components/EntityResolutionModal.jsx'

const STATUS_PILL = {
  unmatched: 'bg-amber-100 text-amber-700',
  matched: 'bg-green-100 text-green-700',
  ignored: 'bg-gray-100 text-gray-400',
}

const SOURCE_ICON = { gmail: '✉', drive: '⬡' }

function parseContent(raw) {
  try { return JSON.parse(raw || '{}') } catch { return {} }
}

function resolveDate(content, source, createdAt) {
  if (source === 'gmail') {
    // 1. internalDate: Unix ms timestamp — always reliable when present
    if (content.internal_date) {
      const d = new Date(parseInt(content.internal_date, 10))
      if (!isNaN(d.getTime())) return d
    }
    // 2. Date header — strip parenthetical timezone names that trip up new Date()
    if (content.date) {
      const cleaned = content.date.replace(/\s*\([^)]*\)\s*$/, '').trim()
      const d = new Date(cleaned)
      if (!isNaN(d.getTime())) return d
    }
  } else {
    if (content.modified_time) {
      const d = new Date(content.modified_time)
      if (!isNaN(d.getTime())) return d
    }
  }
  // 3. Fall back to when the item was synced into our DB
  if (createdAt) {
    const d = new Date(createdAt)
    if (!isNaN(d.getTime())) return d
  }
  return null
}

function formatItemDate(content, source, createdAt) {
  const d = resolveDate(content, source, createdAt)
  if (!d) return null
  const now = new Date()
  const diffMs = now - d
  const diffDays = Math.floor(diffMs / 86400000)
  if (diffDays === 0) {
    return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
  }
  if (diffDays < 7) {
    return d.toLocaleDateString('en-US', { weekday: 'short' }) +
      ' · ' + d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
  }
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: diffDays > 365 ? 'numeric' : undefined })
}

function IntakeCard({ item, onRoute }) {
  const content = parseContent(item.raw_content)
  const itemDate = formatItemDate(content, item.source, item.created_at)

  return (
    <div className="bg-white border rounded-lg px-4 py-3.5">
      <div className="flex items-start justify-between gap-4">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1.5">
            <span className="text-gray-400 text-xs font-mono">{SOURCE_ICON[item.source]}</span>
            <span
              className={`text-xs px-2 py-0.5 rounded-full font-medium ${STATUS_PILL[item.status]}`}
            >
              {item.status}
            </span>
            {itemDate && (
              <span className="text-[11px] text-gray-400 ml-auto">{itemDate}</span>
            )}
          </div>

          {item.source === 'gmail' ? (
            <>
              <p className="text-sm font-semibold text-gray-800 truncate">
                {content.subject || '(no subject)'}
              </p>
              <p className="text-xs text-gray-500 mt-0.5 truncate">{content.from}</p>
              {content.snippet && (
                <p className="text-xs text-gray-400 mt-1 line-clamp-1">{content.snippet}</p>
              )}
            </>
          ) : (
            <>
              <p className="text-sm font-semibold text-gray-800 truncate">
                {content.name || item.external_id}
              </p>
              <p className="text-xs text-gray-400 mt-0.5 truncate">{content.mime_type}</p>
              {content.owners?.[0] && (
                <p className="text-xs text-gray-400 mt-0.5">by {content.owners[0]}</p>
              )}
            </>
          )}
        </div>

        <div className="flex-shrink-0 flex gap-2 items-start">
          {item.raw_content_ref && (
            <a
              href={item.raw_content_ref}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs text-blue-500 hover:underline pt-0.5"
            >
              Open
            </a>
          )}
          {item.status === 'unmatched' && (
            <button
              onClick={() => onRoute(item)}
              className="px-3 py-1.5 bg-indigo-600 text-white rounded text-xs font-medium hover:bg-indigo-700"
            >
              Route →
            </button>
          )}
          {item.status === 'matched' && item.matched_company_id && (
            <Link
              to={`/companies/${item.matched_company_id}`}
              className="px-3 py-1.5 border border-indigo-300 text-indigo-700 rounded text-xs font-medium hover:bg-indigo-50 whitespace-nowrap"
            >
              {item.matched_company_name ? `→ ${item.matched_company_name}` : '→ View company'}
            </Link>
          )}
        </div>
      </div>
    </div>
  )
}

export default function IntakePage() {
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [syncing, setSyncing] = useState(null)
  const [filter, setFilter] = useState('unmatched')
  const [resolving, setResolving] = useState(null)
  const [error, setError] = useState(null)

  const reload = async () => {
    setLoading(true)
    try {
      const data = await api.listIntake(filter || undefined)
      setItems(data)
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { reload() }, [filter])

  async function handleSync(source) {
    setSyncing(source)
    try {
      if (source === 'gmail') await api.syncGmail()
      else await api.syncDrive()
      // Give the background task a moment then reload
      setTimeout(reload, 2000)
    } catch (e) {
      setError(e.message)
    } finally {
      setSyncing(null)
    }
  }

  async function handleMatch(companyId) {
    await api.matchIntakeItem(resolving.id, companyId)
    setResolving(null)
    reload()
  }

  async function handleCreate(name) {
    await api.createCompanyFromIntake(resolving.id, name)
    setResolving(null)
    reload()
  }

  async function handleIgnore() {
    await api.ignoreIntakeItem(resolving.id)
    setResolving(null)
    reload()
  }

  const FILTERS = ['unmatched', 'matched', 'ignored', '']

  return (
    <div>
      <div className="flex items-center justify-between mb-5 flex-wrap gap-3">
        <h1 className="text-xl font-bold text-gray-900">Intake Queue</h1>
        <div className="flex gap-2">
          <button
            onClick={() => handleSync('gmail')}
            disabled={!!syncing}
            className="px-3 py-2 border rounded text-sm font-medium hover:bg-gray-50 disabled:opacity-50"
          >
            {syncing === 'gmail' ? 'Syncing…' : '✉ Sync Gmail'}
          </button>
          <button
            onClick={() => handleSync('drive')}
            disabled={!!syncing}
            className="px-3 py-2 border rounded text-sm font-medium hover:bg-gray-50 disabled:opacity-50"
          >
            {syncing === 'drive' ? 'Syncing…' : '⬡ Sync Drive'}
          </button>
        </div>
      </div>

      {error && (
        <p className="mb-4 text-sm text-red-500">{error}</p>
      )}

      {/* Filter tabs */}
      <div className="flex gap-1.5 mb-4">
        {FILTERS.map((s) => (
          <button
            key={s}
            onClick={() => setFilter(s)}
            className={`px-3 py-1.5 rounded text-sm font-medium transition-colors ${
              filter === s
                ? 'bg-indigo-600 text-white'
                : 'border text-gray-600 hover:bg-gray-50'
            }`}
          >
            {s || 'All'}
          </button>
        ))}
      </div>

      {loading ? (
        <p className="text-gray-400 text-sm">Loading…</p>
      ) : items.length === 0 ? (
        <div className="text-center py-20 text-gray-400">
          <p>No intake items.</p>
          <p className="text-sm mt-1">
            Connect Google and sync Gmail / Drive to pull in new data.
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {items.map((item) => (
            <IntakeCard key={item.id} item={item} onRoute={setResolving} />
          ))}
        </div>
      )}

      {resolving && (
        <EntityResolutionModal
          item={resolving}
          onMatch={handleMatch}
          onCreate={handleCreate}
          onIgnore={handleIgnore}
          onClose={() => setResolving(null)}
        />
      )}
    </div>
  )
}
