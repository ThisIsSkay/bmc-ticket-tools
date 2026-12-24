import type { AppConfig, ColumnMapping, FeedbackValues, Filters } from '../types'

export const defaultColumnMapping: ColumnMapping = {
  ticketId: '',
  assignedTo: '',
  status: '',
  ticketType: '',
  summary: '',
  createdDate: '',
  closedDate: '',
  supportGroup: '',
  contract: '',
}

export const defaultConfig: AppConfig = {
  teams: {
    EUC: [],
    System: [],
    Network: [],
  },
  statuses: {
    New: ['new', 'assigned', 'created'],
    Pending: ['pending'],
    Closed: ['closed', 'resolved'],
    'Work in Progress': ['work in progress', 'in progress', 'wip'],
    'Waiting User Reply': ['waiting user reply', 'awaiting user', 'pending user', 'waiting for user'],
    'On Hold': ['on hold', 'hold'],
    // Cancelled work is not successful Closed throughput: BMC stamps a
    // Resolved Date on cancellations too, so it needs its own bucket.
    Cancelled: ['cancelled', 'canceled'],
    Other: [],
  },
  categories: {
    // Whole words and phrases (B36). "onboard" and "termination" alone also describe laptops and cables.
    Onboarding: ['onboarding', 'new joiner', 'joiner', 'onboard staff', 'onboard user', 'onboard new staff', 'onboard new user'],
    Offboarding: ['offboarding', 'terminate access', 'leaver', 'resignation', 'staff termination', 'user termination', 'account termination', 'termination of access'],
    Schedule: ['forward schedule', 'preventive maintenance', 'schedule', 'scheduled', 'scheduling', 'planned work'],
    Incident: ['incident', 'outage', 'unavailable', 'error', 'failure'],
  },
}

export const defaultFilters: Filters = {
  reportDate: '',
  startDate: '',
  endDate: '',
  team: 'All',
  status: 'All',
  category: 'All',
  assignee: '',
  search: '',
}

export const defaultFeedback: FeedbackValues = { EUC: 0, System: 0, Network: 0 }

// closedDate is required because Closed would silently read 0 without it (B12); Email Reports needs it too.
export const requiredColumnKeys = ['ticketId', 'assignedTo', 'status', 'summary', 'createdDate', 'closedDate'] as const

export const columnLabels: Record<keyof ColumnMapping, string> = {
  ticketId: 'Ticket ID',
  assignedTo: 'Assigned Engineer',
  status: 'Status',
  ticketType: 'Ticket type/category',
  summary: 'Summary/description',
  createdDate: 'Created / Submit date',
  closedDate: 'Closed / Resolved date',
  supportGroup: 'Support / Assigned group',
  contract: 'Contract',
}

// Dates and status: the same names in the same order as columnNames in prototype/daily-email/lib/report-core.mjs.
export const columnSynonyms: Record<keyof ColumnMapping, string[]> = {
  ticketId: ['ticket id', 'display id', 'incident id', 'request id', 'id'],
  assignedTo: ['assigned engineer', 'assigned to', 'assignee', 'assignedto', 'engineer'],
  status: ['status', 'status value', 'ticket status'],
  ticketType: ['incident type', 'ticket type', 'type', 'category', 'request type'],
  summary: ['summary', 'description', 'detailed description', 'title'],
  createdDate: ['submit date', 'submitted date', 'created date', 'create date', 'creation date', 'created'],
  closedDate: ['resolved date', 'closed date', 'close date', 'closure date'],
  supportGroup: ['assigned group', 'support group', 'assignment group'],
  contract: ['contract number', 'contract id+', 'contract id', 'contract', 'contract description', 'contract name'],
}
