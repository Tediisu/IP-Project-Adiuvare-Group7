import { useEffect, useState } from 'react'
import type { ScheduleItem } from '../api/items'
import { toMinutes, type WeekStart } from '../lib/schedule'

export interface GridSettings {
  /** 0–11 (12 AM–11 AM) */
  startHour: number
  /** 12–24 (12 PM noon–12 AM midnight) */
  endHour: number
  /** minutes per row */
  interval: 15 | 30 | 60
  weekStart: WeekStart
  /** Always show Saturday and Sunday; otherwise each appears only when a class meets that day. */
  showWeekends: boolean
}

export const DEFAULT_GRID_SETTINGS: GridSettings = {
  startHour: 7,
  endHour: 12,
  interval: 30,
  weekStart: 'Mon',
  showWeekends: false,
}

export const GRID_SETTINGS_KEY = 'gridSettings'
const STORAGE_KEY = GRID_SETTINGS_KEY

/** Whole hours the items span: earliest start rounded down, latest end rounded up. */
export function itemHourRange(items: ScheduleItem[]): { start: number; end: number } | null {
  if (items.length === 0) return null
  const start = Math.min(...items.map((i) => toMinutes(i.start_time)))
  const end = Math.max(...items.map((i) => toMinutes(i.end_time)))
  return { start: Math.floor(start / 60), end: Math.min(24, Math.ceil(end / 60)) }
}

/** Widen (never narrow) the visible hours so every item fits on the grid. */
export function fitToItems(settings: GridSettings, items: ScheduleItem[]): GridSettings {
  const range = itemHourRange(items)
  if (!range) return settings
  const startHour = Math.min(settings.startHour, range.start)
  const endHour = Math.max(settings.endHour, range.end)
  if (startHour === settings.startHour && endHour === settings.endHour) return settings
  return { ...settings, startHour, endHour }
}

/** Settings from storage or the server, with any missing or invalid field replaced by its default. */
export function parseGridSettings(raw: unknown): GridSettings {
  const value = (typeof raw === 'object' && raw !== null ? raw : {}) as Partial<Record<keyof GridSettings, unknown>>
  const isHour = (h: unknown, min: number, max: number): h is number =>
    typeof h === 'number' && Number.isInteger(h) && h >= min && h <= max
  return {
    startHour: isHour(value.startHour, 0, 11) ? value.startHour : DEFAULT_GRID_SETTINGS.startHour,
    endHour: isHour(value.endHour, 12, 24) ? value.endHour : DEFAULT_GRID_SETTINGS.endHour,
    interval:
      value.interval === 15 || value.interval === 30 || value.interval === 60
        ? value.interval
        : DEFAULT_GRID_SETTINGS.interval,
    weekStart:
      value.weekStart === 'Mon' || value.weekStart === 'Sun' || value.weekStart === 'Sat'
        ? value.weekStart
        : DEFAULT_GRID_SETTINGS.weekStart,
    showWeekends:
      typeof value.showWeekends === 'boolean' ? value.showWeekends : DEFAULT_GRID_SETTINGS.showWeekends,
  }
}

function loadSettings(): GridSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) return parseGridSettings(JSON.parse(raw))
  } catch {
    // storage unavailable or corrupt
  }
  return DEFAULT_GRID_SETTINGS
}

export function useGridSettings() {
  const [settings, setSettings] = useState<GridSettings>(loadSettings)

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
    } catch {
      // storage unavailable
    }
  }, [settings])

  return [settings, setSettings] as const
}
