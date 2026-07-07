import { BrowserRouter, Routes, Route, Link, useLocation } from 'react-router-dom'
import Dashboard from './pages/Dashboard.jsx'
import CompanyDetail from './pages/CompanyDetail.jsx'
import IntakePage from './pages/IntakePage.jsx'
import { useEffect, useState } from 'react'
import { api } from './api/client.js'

function Nav() {
  const loc = useLocation()
  const [authStatus, setAuthStatus] = useState(null)

  useEffect(() => {
    api.getAuthStatus().then(setAuthStatus).catch(() => {})
  }, [])

  const navLink = (to, label) => {
    const active = to === '/' ? loc.pathname === '/' : loc.pathname.startsWith(to)
    return (
      <Link
        to={to}
        className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
          active
            ? 'bg-gray-100 text-gray-900'
            : 'text-gray-500 hover:text-gray-900 hover:bg-gray-50'
        }`}
      >
        {label}
      </Link>
    )
  }

  return (
    <nav className="border-b border-gray-200 bg-white px-6 py-0 flex items-center gap-1 h-14 shadow-sm">
      <div className="flex items-center gap-1.5 mr-5">
        <div className="w-6 h-6 rounded-md bg-indigo-600 flex items-center justify-center">
          <span className="text-white text-[10px] font-black">VC</span>
        </div>
        <span className="font-bold text-gray-900 tracking-tight text-sm">DD Pipeline</span>
      </div>
      {navLink('/', 'Pipeline')}
      {navLink('/intake', 'Intake')}
      <div className="ml-auto flex items-center gap-3">
        {authStatus !== null && (
          authStatus.connected ? (
            <span className="inline-flex items-center gap-1.5 text-xs text-emerald-600 font-medium">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 inline-block" />
              Google connected
            </span>
          ) : (
            <a
              href="/api/auth/google"
              className="text-xs px-3 py-1.5 border border-indigo-300 text-indigo-700 rounded-lg hover:bg-indigo-50 font-medium transition-colors"
            >
              Connect Google
            </a>
          )
        )}
      </div>
    </nav>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <div className="min-h-screen bg-gray-50">
        <Nav />
        <main className="max-w-5xl mx-auto px-6 py-8">
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/companies/:id" element={<CompanyDetail />} />
            <Route path="/intake" element={<IntakePage />} />
          </Routes>
        </main>
      </div>
    </BrowserRouter>
  )
}
