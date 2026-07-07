async function request(path, options = {}) {
  const res = await fetch(`/api${path}`, {
    headers: { 'Content-Type': 'application/json', ...options.headers },
    ...options,
  })
  if (!res.ok) {
    const text = await res.text()
    throw new Error(text || res.statusText)
  }
  if (res.status === 204) return null
  return res.json()
}

export const api = {
  // Companies
  listCompanies: () => request('/companies'),
  createCompany: (data) => request('/companies', { method: 'POST', body: JSON.stringify(data) }),
  getCompany: (id) => request(`/companies/${id}`),
  deleteCompany: (id) => request(`/companies/${id}`, { method: 'DELETE' }),
  reExtract: (id) => request(`/companies/${id}/re-extract`, { method: 'POST' }),
  acceptAll: (id) => request(`/companies/${id}/accept-all`, { method: 'POST' }),
  normalizeSectors: () => request('/companies/normalize-sectors', { method: 'POST' }),

  // Fields
  getFields: (companyId) => request(`/companies/${companyId}/fields`),
  upsertField: (companyId, fieldKey, value) =>
    request(`/companies/${companyId}/fields/${fieldKey}`, {
      method: 'PUT',
      body: JSON.stringify({ value: value || null, updated_by: 'manual' }),
    }),

  // Suggestions
  getSuggestions: (companyId) => request(`/companies/${companyId}/suggestions`),
  acceptSuggestion: (id) => request(`/suggestions/${id}/accept`, { method: 'POST' }),
  rejectSuggestion: (id) => request(`/suggestions/${id}/reject`, { method: 'POST' }),
  noteSuggestion: (id, note) => request(`/suggestions/${id}/note`, { method: 'POST', body: JSON.stringify({ note }) }),
  rejectAll: (companyId) => request(`/companies/${companyId}/reject-all`, { method: 'POST' }),

  // Intake
  listIntake: (status) => request(`/intake${status ? `?status=${status}` : ''}`),
  matchIntakeItem: (id, companyId) =>
    request(`/intake/${id}/match`, { method: 'POST', body: JSON.stringify({ company_id: companyId }) }),
  createCompanyFromIntake: (id, companyName) =>
    request(`/intake/${id}/create-company`, {
      method: 'POST',
      body: JSON.stringify({ company_name: companyName }),
    }),
  ignoreIntakeItem: (id) => request(`/intake/${id}/ignore`, { method: 'POST' }),
  suggestIntakeName: (id) => request(`/intake/${id}/suggest-name`),
  syncGmail: () => request('/intake/sync/gmail', { method: 'POST' }),
  syncDrive: () => request('/intake/sync/drive', { method: 'POST' }),

  // Auth
  getAuthStatus: () => request('/auth/google/status'),

  // Comments
  listComments: (companyId) => request(`/companies/${companyId}/comments`),
  addComment: (companyId, text) =>
    request(`/companies/${companyId}/comments`, {
      method: 'POST',
      body: JSON.stringify({ text }),
    }),

  // Schema
  getSchema: () => request('/schema'),
}
