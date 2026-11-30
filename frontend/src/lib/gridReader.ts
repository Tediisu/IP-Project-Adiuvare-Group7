import type { ItemType, ScheduleItemInput } from '../api/items'
import type { Day } from './schedule'

/**
 * Reads a weekly timetable grid: a bordered table with day names across the top, time slots such as
 * "12:30 PM-01:00 PM" down the first column, and each class a colored block spanning one or more slots.
 *
 * Reading the whole page at once fails on tables (the borders garble the text), so the table is found
 * from its border lines first and each cell is read on its own, borders cropped off:
 * 1. Long dark vertical lines give the columns; the horizontal lines in the time column give the rows.
 * 2. The header cells give each column's day; the time cells give each row's start and end.
 * 3. Going down a day's column, a class is a run of slots filled with the same color.
 * 4. The text inside that run's area is the class's title.
 */

export type Rgb = [number, number, number]

export interface ImagePixels {
  width: number
  height: number
  /** The color of one pixel. */
  at: (x: number, y: number) => Rgb
}

export interface Rect {
  left: number
  top: number
  width: number
  height: number
}

/** Recognized text inside a region of the image. */
export type ReadRegion = (rect: Rect) => Promise<string>

type GridItem = Omit<ScheduleItemInput, 'color'>

const DAY_NAMES: Record<string, Day> = {
  mon: 'Mon', monday: 'Mon', tue: 'Tue', tues: 'Tue', tuesday: 'Tue', wed: 'Wed', wednesday: 'Wed',
  thu: 'Thu', thur: 'Thu', thurs: 'Thu', thursday: 'Thu', fri: 'Fri', friday: 'Fri',
  sat: 'Sat', saturday: 'Sat', sun: 'Sun', sunday: 'Sun',
}
const DAY_ORDER: Day[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

const luminance = ([r, g, b]: Rgb) => 0.299 * r + 0.587 * g + 0.114 * b
const isLinePixel = (c: Rgb) => luminance(c) < 110

/** Centers of runs of neighboring positions, e.g. a 2-pixel-thick line found at x=40 and x=41. */
function mergeNearby(positions: number[]): number[] {
  const groups: number[][] = []
  for (const p of positions) {
    const last = groups[groups.length - 1]
    if (last && p - last[last.length - 1] <= 3) last.push(p)
    else groups.push([p])
  }
  return groups.map((g) => Math.round((g[0] + g[g.length - 1]) / 2))
}

/** The table's vertical border lines and how far down they run. */
function findVerticalLines(img: ImagePixels): { xs: number[]; top: number; bottom: number } | null {
  const runs: { x: number; length: number; top: number; bottom: number }[] = []
  for (let x = 0; x < img.width; x++) {
    let best = { length: 0, top: 0, bottom: 0 }
    let start = -1
    for (let y = 0; y <= img.height; y++) {
      const dark = y < img.height && isLinePixel(img.at(x, y))
      if (dark && start < 0) start = y
      if (!dark && start >= 0) {
        if (y - start > best.length) best = { length: y - start, top: start, bottom: y - 1 }
        start = -1
      }
    }
    runs.push({ x, ...best })
  }
  const longest = Math.max(...runs.map((r) => r.length))
  if (longest < img.height * 0.15) return null
  const lines = runs.filter((r) => r.length >= longest * 0.85)
  const xs = mergeNearby(lines.map((r) => r.x))
  if (xs.length < 3) return null
  return { xs, top: Math.min(...lines.map((r) => r.top)), bottom: Math.max(...lines.map((r) => r.bottom)) }
}

/** The horizontal lines across the first column, which (unlike the day columns) has no merged cells. */
function findHorizontalLines(img: ImagePixels, left: number, right: number, top: number, bottom: number): number[] {
  const ys: number[] = []
  const x0 = left + 4
  const x1 = right - 4
  for (let y = top; y <= bottom; y++) {
    let dark = 0
    for (let x = x0; x <= x1; x++) if (isLinePixel(img.at(x, y))) dark++
    if (dark >= (x1 - x0 + 1) * 0.8) ys.push(y)
  }
  return mergeNearby(ys)
}

/** The average color of a small patch, to smooth out JPEG noise. */
function patchColor(img: ImagePixels, x: number, y: number): Rgb {
  const sum: Rgb = [0, 0, 0]
  let count = 0
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const px = Math.round(x) + dx
      const py = Math.round(y) + dy
      if (px < 0 || py < 0 || px >= img.width || py >= img.height) continue
      const c = img.at(px, py)
      sum[0] += c[0]
      sum[1] += c[1]
      sum[2] += c[2]
      count++
    }
  }
  return count ? [sum[0] / count, sum[1] / count, sum[2] / count] : [255, 255, 255]
}

const distance = (a: Rgb, b: Rgb) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
const isDark = (c: Rgb) => Math.max(...c) < 90
/** A cell is filled when its color is clearly not white (or near-white paper). */
const isFilled = (c: Rgb) => 255 - Math.min(...c) > 28 && !isDark(c)

/**
 * A cell's background color, sampled just inside its left and right borders so its text (centered)
 * is avoided.
 */
function cellColor(img: ImagePixels, left: number, right: number, y: number): Rgb {
  const a = patchColor(img, left + 6, y)
  const b = patchColor(img, right - 6, y)
  if (isDark(a)) return b
  if (isDark(b)) return a
  return isFilled(a) ? a : b
}

const SLOT_LABEL = /(\d{1,2})\s*[:.]?\s*(\d{2})\s*([AP])\.?\s?M?\.?\s*[-–—~]\s*(\d{1,2})\s*[:.]?\s*(\d{2})\s*(?:([AP])\.?\s?M?\.?)?/i

function toMinutes(hour: number, minute: number, meridiem: string): number {
  return ((hour % 12) + (meridiem.toUpperCase() === 'P' ? 12 : 0)) * 60 + minute
}

/** Start and end minutes of a time slot label such as "12:30 PM-01:00 PM", or null. */
export function parseSlotLabel(text: string): { start: number; end: number } | null {
  const match = text.replace(/\s+/g, ' ').match(SLOT_LABEL)
  if (!match) return null
  const [, sh, sm, sap, eh, em, eap] = match
  if (Number(sh) < 1 || Number(sh) > 12 || Number(eh) < 1 || Number(eh) > 12 || Number(sm) > 59 || Number(em) > 59) {
    return null
  }
  const start = toMinutes(Number(sh), Number(sm), sap)
  let end = toMinutes(Number(eh), Number(em), eap ?? sap)
  if (!eap && end <= start) end += 12 * 60
  return end > start ? { start, end } : null
}

function parseDay(text: string): Day | null {
  for (const word of text.split(/\s+/)) {
    const day = DAY_NAMES[word.replace(/[^A-Za-z]/g, '').toLowerCase()]
    if (day) return day
  }
  return null
}

/** A cell's area minus its borders, for reading the text inside. */
function inside(left: number, right: number, top: number, bottom: number): Rect {
  return { left: left + 4, top: top + 4, width: Math.max(1, right - left - 8), height: Math.max(1, bottom - top - 8) }
}

/**
 * Fix the usual OCR slips inside course codes: in a word with at least two digits, an "I", "l" or "|"
 * right after a digit is a 1 and an "O" is a 0 ("510IN" becomes "5101N"). Ordinary words are untouched.
 */
export function fixCourseCodes(text: string): string {
  return text.replace(/\S+/g, (word) =>
    (word.match(/\d/g) ?? []).length >= 2 ? word.replace(/(?<=\d)[Il|]/g, '1').replace(/(?<=\d)O/g, '0') : word,
  )
}

const pad = (n: number) => String(n).padStart(2, '0')
const hhmm = (minutes: number) => `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`

export async function readGrid(img: ImagePixels, read: ReadRegion): Promise<GridItem[]> {
  const vertical = findVerticalLines(img)
  if (!vertical) return []
  const xs = vertical.xs
  const lines = findHorizontalLines(img, xs[0], xs[1], vertical.top, vertical.bottom)
  if (lines.length < 4) return []

  // Columns after the first are days, named by their header cell.
  const columns: { day: Day; left: number; right: number }[] = []
  for (let i = 1; i < xs.length - 1; i++) {
    const day = parseDay(await read(inside(xs[i], xs[i + 1], lines[0], lines[1])))
    if (day) columns.push({ day, left: xs[i], right: xs[i + 1] })
  }
  if (columns.length < 2) return []

  // Rows after the header are time slots, timed by their label in the first column.
  const rows: { top: number; bottom: number; start: number; end: number }[] = []
  for (let r = 1; r < lines.length - 1; r++) {
    const slot = parseSlotLabel(await read(inside(xs[0], xs[1], lines[r], lines[r + 1])))
    if (slot) rows.push({ top: lines[r], bottom: lines[r + 1], ...slot })
  }
  if (rows.length < 3) return []

  const byKey = new Map<string, GridItem>()
  for (const column of columns) {
    let runStart = -1
    let runColor: Rgb | null = null

    const finishRun = async (lastRow: number) => {
      if (runStart < 0 || !runColor) return
      const first = rows[runStart]
      const last = rows[lastRow]
      runStart = -1
      runColor = null
      const text = await read(inside(column.left, column.right, first.top, last.bottom))
      const title =
        fixCourseCodes(text)
          .replace(/[|[\]{}_]/g, ' ')
          .replace(/\s+/g, ' ')
          .trim()
          .replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9)]+$/g, '')
          .slice(0, 200) || 'Class'
      const key = `${title}|${first.start}|${last.end}`
      const existing = byKey.get(key)
      if (existing) {
        if (!existing.days.includes(column.day)) existing.days.push(column.day)
        return
      }
      const types: ItemType[] = /\blab(oratory)?\b|\d+L\b/i.test(title) ? ['lab'] : ['lecture']
      byKey.set(key, {
        title,
        days: [column.day],
        start_time: hhmm(first.start),
        end_time: hhmm(last.end),
        types,
        location: null,
        instructor: null,
      })
    }

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i]
      // A gap in the slot labels (one that couldn't be read) also ends a run.
      const contiguous = i === 0 || rows[i - 1].bottom === row.top
      const color = cellColor(img, column.left, column.right, (row.top + row.bottom) / 2)
      if (!isFilled(color) || !contiguous || (runColor && distance(color, runColor) > 45)) await finishRun(i - 1)
      if (isFilled(color) && runStart < 0) {
        runStart = i
        runColor = color
      }
    }
    await finishRun(rows.length - 1)
  }

  return [...byKey.values()]
    .map((item) => ({ ...item, days: DAY_ORDER.filter((d) => item.days.includes(d)) }))
    .sort((a, b) => a.start_time.localeCompare(b.start_time))
    .slice(0, 50)
}
