import { useState } from 'react'
import { api } from '../api/client.js'

function parseContent(raw) {
  try { return JSON.parse(raw || '{}') } catch { return {} }
}

export default function EntityResolutionModal({ item, onMatch, onCreate, onIgnore, onClose }) {
  const content = parseContent(item.raw_content)
  const candidates = item.candidate_companies || []

  const [showCreate, setShowCreate] = useState(false)
  const [newName, setNewName] = useState('')
  const [suggesting, setSuggesting] = useState(false)

  const headline =
    item.source === 'gmail'
      ? content.subject || content.from || item.external_id
      : content.name || item.external_id

  const subline = item.source === 'gmail' ? content.from : content.mime_type

  async function openCreate() {
    setShowCreate(true)
    setNewName('')
    setSuggesting(true)
    try {
      const res = await api.suggestIntakeName(item.id)
      setNewName(res.suggested_name || '')
    } catch {
      // leave blank if suggestion fails
    } finally {
      setSuggesting(false)
    }
  }

  return (
    <div
      className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4"
      onClick={e => { if (e.target === e.currentTarget) onClose() }}
    >
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6">
        {/* Header */}
        <div className="mb-5">
          <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1">
            New {item.source} item
          </p>
          <p className="font-semibold text-gray-900 truncate">{headline}</p>
          {subline && <p className="text-xs text-gray-500 mt-0.5 truncate">{subline}</p>}
        </div>

        {/* Candidate matches */}
        {!showCreate && candidates.length > 0 && (
          <div className="mb-4">
            <p className="text-xs font-bold text-gray-400 uppercase tracking-wide mb-2">
              Possible match
            </p>
            <div className="space-y-1.5">
              {candidates.map(c => (
                <button
                  key={c.id}
                  onClick={() => onMatch(c.id)}
                  className="w-full flex items-center justify-between px-3 py-2.5 border rounded-xl hover:bg-indigo-50 hover:border-indigo-300 text-left transition-colors"
                >
                  <div>
                    <span className="text-sm font-medium text-gray-800">{c.name}</span>
                    {c.sector && <span className="ml-2 text-xs text-gray-400">{c.sector}</span>}
                  </div>
                  <span className="text-xs text-gray-400 flex-shrink-0 ml-2">
                    {Math.round(c.score * 100)}% match
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Create new form */}
        {showCreate ? (
          <div className="mb-4">
            <div className="flex items-center justify-between mb-2">
              <p className="text-xs font-bold text-gray-400 uppercase tracking-wide">
                Company name
              </p>
              {suggesting && (
                <span className="text-[10px] text-indigo-400 font-medium animate-pulse">
                  Identifying…
                </span>
              )}
              {!suggesting && newName && (
                <span className="text-[10px] text-indigo-400 font-medium">
                  ✦ suggested by AI
                </span>
              )}
            </div>
            <input
              autoFocus
              value={newName}
              onChange={e => setNewName(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter' && newName.trim()) onCreate(newName.trim())
                if (e.key === 'Escape') setShowCreate(false)
              }}
              placeholder={suggesting ? 'Identifying company…' : 'Company name'}
              disabled={suggesting}
              className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400 disabled:bg-gray-50 disabled:text-gray-400"
            />
            <div className="flex gap-2 mt-3">
              <button
                onClick={() => newName.trim() && onCreate(newName.trim())}
                disabled={suggesting || !newName.trim()}
                className="flex-1 px-4 py-2 bg-indigo-600 text-white rounded-xl text-sm font-medium hover:bg-indigo-700 disabled:opacity-50 transition-colors"
              >
                Create &amp; match
              </button>
              <button
                onClick={() => setShowCreate(false)}
                className="px-3 py-2 border border-gray-200 rounded-xl text-sm text-gray-500 hover:bg-gray-50 transition-colors"
              >
                Back
              </button>
            </div>
          </div>
        ) : (
          <div className="flex gap-2">
            <button
              onClick={openCreate}
              className="flex-1 px-3 py-2 border border-indigo-300 text-indigo-700 rounded-xl text-sm font-medium hover:bg-indigo-50 transition-colors"
            >
              Create new company
            </button>
            <button
              onClick={onIgnore}
              className="px-3 py-2 border border-gray-200 rounded-xl text-sm text-gray-500 hover:bg-gray-50 transition-colors"
            >
              Ignore
            </button>
            <button
              onClick={onClose}
              className="px-3 py-2 text-gray-300 hover:text-gray-500 text-sm transition-colors"
            >
              ✕
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
