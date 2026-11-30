import { request } from './client'

/** One of a signed-in user's saved schedules. */
export interface ScheduleSummary {
  id: number
  title: string
  item_count: number
}

export interface ScheduleList {
  /** The schedule the dashboard is showing. */
  active_id: number
  /** How many schedules a user may save. */
  max: number
  schedules: ScheduleSummary[]
}

export function listSchedules() {
  return request<ScheduleList>('/schedules')
}

/** Starts an empty schedule and makes it the open one. */
export function createSchedule() {
  return request<ScheduleList>('/schedules', { method: 'POST' })
}

/** Deletes these schedules; if the open one is among them, another one becomes the open one. */
export function deleteSchedules(ids: number[]) {
  return request<ScheduleList>('/schedules/delete', { method: 'POST', body: JSON.stringify({ ids }) })
}

export function openSchedule(id: number) {
  return request<ScheduleList>(`/schedules/${id}/open`, { method: 'POST' })
}
