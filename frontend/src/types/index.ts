export type Priority = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW'
export type IssueStatus = 'candidate' | 'verified' | 'rejected' | 'merged'
export type ComplaintStatus = 'pending' | 'linked' | 'reviewed'

export interface Complaint {
  id: string
  original_text: string
  normalized_text?: string
  language: string
  category?: string
  department?: string
  severity: number
  location_name?: string
  entities: Array<{ type: string; value: string }>
  status: ComplaintStatus
  location_confidence: 'HIGH' | 'MEDIUM' | 'LOW'
  created_at: string
  latitude?: number
  longitude?: number
  relationship_score?: number
  signal_breakdown?: SignalBreakdown
}

export interface SignalBreakdown {
  semantic: number
  spatial: number
  category: number
  temporal: number
  entity: number
  total: number
  warnings?: string[]
  distance_m?: number
}

export interface CandidateIssue {
  id: string
  title: string
  summary?: string
  category?: string
  department?: string
  confidence: number
  impact_score: number
  priority: Priority
  location_name?: string
  status: IssueStatus
  complaint_count: number
  temporal_span_days: number
  radius_meters: number
  evidence: IssueEvidence
  created_at: string
  updated_at: string
  latitude?: number
  longitude?: number
  complaints?: Complaint[]
  audit_trail?: AuditEntry[]
}

export interface IssueEvidence {
  complaint_count?: number
  confidence_basis?: string
  spatial_note?: string
  temporal_note?: string
  latest_signals?: SignalBreakdown
  warnings?: string[]
  ai_note?: string
  categories?: string[]
  departments?: string[]
}

export interface AuditEntry {
  action: string
  officer: string
  reason?: string
  metadata?: Record<string, unknown>
  created_at: string
}

export interface DashboardStats {
  complaints: { total: number; linked: number; pending: number; high_severity: number }
  issues: { total: number; critical: number; pending_validation: number; verified: number }
  department_distribution: Array<{ department: string; count: number }>
  priority_distribution: Array<{ priority: string; count: number }>
  complaint_trend: Array<{ date: string; count: number }>
}

export interface TimelinePoint {
  date: string
  daily: number
  cumulative: number
}

export interface Hotspot {
  id: string
  title: string
  priority: Priority
  complaint_count: number
  impact_score: number
  latitude: number
  longitude: number
  radius_meters: number
  status: IssueStatus
}
