const BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8001'

async function req<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  })
  if (!res.ok) throw new Error(`API ${path} → ${res.status}`)
  return res.json()
}

export const api = {
  // Complaints
  submitComplaint: (body: object) => req('/complaints/', { method: 'POST', body: JSON.stringify(body) }),
  listComplaints: (params?: string) => req(`/complaints/${params ? '?' + params : ''}`),
  complaintStats: () => req('/complaints/stats'),

  // Issues
  listIssues: (params?: string) => req(`/issues/${params ? '?' + params : ''}`),
  getIssue: (id: string) => req(`/issues/${id}`),
  issueTimeline: (id: string) => req(`/issues/${id}/timeline`),
  issueStats: () => req('/issues/stats'),
  authorityAction: (id: string, body: object) =>
    req(`/issues/${id}/action`, { method: 'POST', body: JSON.stringify(body) }),
  mergeIssues: (id: string, body: object) =>
    req(`/issues/${id}/merge`, { method: 'POST', body: JSON.stringify(body) }),

  // Analytics
  dashboardStats: () => req('/analytics/dashboard'),
  hotspots: () => req('/analytics/hotspots'),
  evaluate: () => req('/analytics/evaluate'),
}
