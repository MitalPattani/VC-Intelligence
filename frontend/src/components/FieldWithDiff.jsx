import { useState } from 'react'

const SOURCE_META = {
  manual:            { label: 'manual',        color: 'text-gray-400' },
  'extracted:gmail': { label: 'Gmail extract', color: 'text-blue-400' },
  'extracted:drive': { label: 'Drive extract', color: 'text-indigo-400' },
  confirmed:         { label: 'confirmed',     color: 'text-green-500' },
}

function SourceTag({ source, confidence }) {
  const meta = SOURCE_META[source] || { label: source, color: 'text-gray-400' }
  return (
    <span className={`text-[10px] ${meta.color}`}>
      {meta.label}
      {confidence != null ? ` · ${Math.round(confidence * 100)}%` : ''}
    </span>
  )
}

export default function FieldWithDiff({ fieldDef, field, suggestions, notes = [], onSave, onAccept, onReject, onNote }) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
  const [notingId, setNotingId] = useState(null)

  const currentValue = field?.value ?? null
  const source = field?.source ?? null
  const hasSuggestions = suggestions.length > 0
  const hasNotes = notes.length > 0

  const isUnconfirmedExtract =
    source && source !== 'manual' && source !== 'confirmed' && !hasSuggestions

  function startEdit() {
    setDraft(currentValue ?? '')
    setEditing(true)
  }

  async function commitEdit() {
    await onSave(draft || null)
    setEditing(false)
  }

  function handleKeyDown(e) {
    if (e.key === 'Enter' && fieldDef.type !== 'textarea') {
      e.preventDefault()
      commitEdit()
    }
    if (e.key === 'Escape') setEditing(false)
  }

  async function handleNote(suggestionId) {
    setNotingId(suggestionId)
    try {
      await onNote(suggestionId, null)
    } finally {
      setNotingId(null)
    }
  }

  const rowClass = isUnconfirmedExtract ? 'bg-amber-50' : ''

  return (
    <div className={rowClass}>
      <div className="px-4 py-3 flex items-start gap-4 min-w-0">
        {/* Label */}
        <div className="w-52 flex-shrink-0 pt-0.5">
          <p className="text-sm font-medium text-gray-600 leading-tight">{fieldDef.label}</p>
          {source && !hasSuggestions && (
            <SourceTag source={source} confidence={field?.confidence} />
          )}
        </div>

        {/* Value */}
        <div className="flex-1 min-w-0">
          {editing ? (
            <div className="flex gap-2 items-start">
              {fieldDef.type === 'textarea' ? (
                <textarea
                  autoFocus
                  value={draft}
                  onChange={e => setDraft(e.target.value)}
                  onKeyDown={handleKeyDown}
                  rows={3}
                  className="flex-1 border rounded px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400 resize-none"
                />
              ) : fieldDef.type === 'select' ? (
                <select
                  autoFocus
                  value={draft}
                  onChange={e => setDraft(e.target.value)}
                  className="flex-1 border rounded px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
                >
                  <option value="">—</option>
                  {(fieldDef.options || []).map(o => (
                    <option key={o} value={o}>{o}</option>
                  ))}
                </select>
              ) : (
                <input
                  autoFocus
                  type="text"
                  value={draft}
                  onChange={e => setDraft(e.target.value)}
                  onKeyDown={handleKeyDown}
                  className="flex-1 border rounded px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
                />
              )}
              <button
                onClick={commitEdit}
                className="px-3 py-1.5 bg-indigo-600 text-white rounded text-xs font-medium hover:bg-indigo-700 whitespace-nowrap"
              >
                Save
              </button>
              <button
                onClick={() => setEditing(false)}
                className="px-3 py-1.5 border rounded text-xs text-gray-500 hover:bg-gray-50 whitespace-nowrap"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button onClick={startEdit} className="w-full text-left group">
              {currentValue ? (
                <span className={`text-sm whitespace-pre-wrap break-words ${isUnconfirmedExtract ? 'text-amber-900' : 'text-gray-800'}`}>
                  {currentValue}
                </span>
              ) : (
                <span className="text-sm text-gray-300 group-hover:text-gray-400 italic">
                  Click to add…
                </span>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Inline diff — one block per pending suggestion */}
      {hasSuggestions && suggestions.map(s => (
        <div key={s.id} className="mx-4 mb-2 rounded-lg border overflow-hidden text-sm shadow-sm">
          {currentValue && (
            <div className="flex items-start gap-2 px-3 py-2 bg-red-50 border-b border-red-100">
              <span className="text-red-400 font-mono mt-0.5 select-none flex-shrink-0">−</span>
              <span className="text-red-700 line-through whitespace-pre-wrap break-words">{currentValue}</span>
            </div>
          )}
          <div className="flex items-start gap-2 px-3 py-2 bg-green-50 border-b border-green-100">
            <span className="text-green-500 font-mono mt-0.5 select-none flex-shrink-0">+</span>
            <span className="text-green-800 whitespace-pre-wrap break-words flex-1">{s.suggested_value}</span>
            <span className="ml-2 flex-shrink-0 text-[10px] text-green-600 whitespace-nowrap">
              {s.source}{s.confidence != null ? ` · ${Math.round(s.confidence * 100)}%` : ''}
            </span>
          </div>
          <div className="flex items-center gap-2 px-3 py-2 bg-white flex-wrap">
            <button
              onClick={() => onAccept(s.id)}
              disabled={notingId === s.id}
              className="px-3 py-1.5 bg-emerald-600 text-white rounded-lg text-xs font-medium hover:bg-emerald-700 disabled:opacity-50 transition-colors"
              title="Replace current value with this suggestion"
            >
              ↑ Update record
            </button>
            <button
              onClick={() => handleNote(s.id)}
              disabled={notingId === s.id}
              className="px-3 py-1.5 bg-amber-50 border border-amber-300 text-amber-700 rounded-lg text-xs font-medium hover:bg-amber-100 disabled:opacity-50 transition-colors"
              title="Keep this as a note below the field"
            >
              {notingId === s.id ? 'Saving…' : '📌 Keep as note'}
            </button>
            <button
              onClick={() => onReject(s.id)}
              disabled={notingId === s.id}
              className="px-3 py-1.5 border border-gray-200 text-gray-500 rounded-lg text-xs font-medium hover:bg-gray-50 disabled:opacity-50 transition-colors"
            >
              Reject
            </button>
            {s.source_ref && (
              <a href={s.source_ref} target="_blank" rel="noopener noreferrer"
                className="ml-auto text-xs text-blue-400 hover:underline">
                View source ↗
              </a>
            )}
          </div>
        </div>
      ))}

      {/* Inline notes — saved suggestions shown beneath the field */}
      {hasNotes && (
        <div className="mx-4 mb-3 space-y-1">
          {notes.map(n => (
            <div key={n.id} className="flex items-start gap-2 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
              <span className="text-amber-400 text-xs flex-shrink-0 mt-0.5">📌</span>
              <div className="flex-1 min-w-0">
                <span className="text-xs text-amber-900 whitespace-pre-wrap break-words">{n.suggested_value}</span>
                <span className="ml-2 text-[10px] text-amber-500">
                  {n.source}{n.confidence != null ? ` · ${Math.round(n.confidence * 100)}%` : ''}
                </span>
              </div>
              <button
                onClick={() => onReject(n.id)}
                className="text-amber-300 hover:text-amber-500 text-xs flex-shrink-0 ml-1 leading-none"
                title="Dismiss note"
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
