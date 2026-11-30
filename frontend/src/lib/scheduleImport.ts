import type { ItemType, ScheduleItemInput } from '../api/items'
import { ApiError, request } from '../api/client'
import { type ImagePixels, readGrid } from './gridReader'
import type { Day } from './schedule'

/** A class read from an image, before the user picks its color and confirms it. */
export type ImportedItem = Omit<ScheduleItemInput, 'color'>

export interface ImportResult {
  /** "gemini" when Gemini read the image; "device" when it was read in this browser. */
  source: 'gemini' | 'device'
  items: ImportedItem[]
  /** Why the image was read on this device instead of by Gemini, if it was. */
  fallbackReason?: string
}

/** Longest side of the image sent for reading; plenty for text, and keeps uploads small. */
const MAX_SIDE = 2000

/**
 * Redraw the image on a canvas. This shrinks large photos, and re-encoding drops everything but the
 * pixels, so hidden data such as a phone's GPS location is never uploaded.
 */
async function prepareImage(file: File): Promise<HTMLCanvasElement> {
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error('That file could not be opened as an image.')
  })
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  const context = canvas.getContext('2d')
  if (!context) throw new Error('This browser cannot read images.')
  // Transparent areas would turn black as JPEG; give them a white page instead.
  context.fillStyle = '#ffffff'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return canvas
}

function toBase64Jpeg(canvas: HTMLCanvasElement): string {
  return canvas.toDataURL('image/jpeg', 0.9).split(',')[1]
}

async function readWithGemini(canvas: HTMLCanvasElement): Promise<ImportedItem[]> {
  const result = await request<{ items: ImportedItem[] }>('/import/schedule-image', {
    method: 'POST',
    body: JSON.stringify({ image: toBase64Jpeg(canvas) }),
  })
  return result.items
}

async function readOnDevice(canvas: HTMLCanvasElement): Promise<ImportedItem[]> {
  // Loaded only when needed: the OCR engine is large and most imports never use it.
  const { createWorker, PSM } = await import('tesseract.js')
  const worker = await createWorker('eng')
  try {
    // Weekly grids first: each cell is read on its own, as one block of text.
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK })
    const fromGrid = await readGrid(canvasPixels(canvas), async (rectangle) => {
      const { data } = await worker.recognize(canvas, { rectangle })
      return data.text
    })
    if (fromGrid.length > 0) return fromGrid

    // Otherwise a list or table with one class per line: read the whole page.
    await worker.setParameters({ tessedit_pageseg_mode: PSM.AUTO })
    const { data } = await worker.recognize(canvas)
    return parseScheduleText(data.text)
  } finally {
    await worker.terminate()
  }
}

function canvasPixels(canvas: HTMLCanvasElement): ImagePixels {
  const { width, height } = canvas
  const data = canvas.getContext('2d')?.getImageData(0, 0, width, height).data ?? new Uint8ClampedArray(width * height * 4).fill(255)
  return {
    width,
    height,
    at: (x, y) => {
      const i = (y * width + x) * 4
      return [data[i], data[i + 1], data[i + 2]]
    },
  }
}

/** Why Gemini didn't read the image, worded for the user; null when the error should be shown as-is. */
function fallbackReason(error: unknown, signedIn: boolean): string | null {
  if (!signedIn) return 'Sign in to have Gemini read your schedule more accurately.'
  if (error instanceof ApiError) {
    if (error.status === 400 || error.status === 413) return null
    if (error.status === 429) return error.message
  }
  return 'Gemini is busy right now.'
}

/**
 * Read the classes in a schedule image: with Gemini when signed in and it's available, otherwise
 * (or when it is busy, out of its free quota or unreachable) on this device with Tesseract.js.
 */
export async function readScheduleImage(
  file: File,
  signedIn: boolean,
  onProgress: (message: string) => void,
): Promise<ImportResult> {
  onProgress('Preparing your image…')
  const canvas = await prepareImage(file)

  let reason: string
  if (signedIn) {
    try {
      onProgress('Reading your schedule with Gemini… This usually takes 15–30 seconds.')
      return { source: 'gemini', items: await readWithGemini(canvas) }
    } catch (error) {
      const why = fallbackReason(error, signedIn)
      if (why === null) throw error
      reason = why
    }
  } else {
    reason = fallbackReason(null, signedIn) as string
  }

  onProgress('Reading your schedule on this device… This can take up to a minute.')
  return { source: 'device', items: await readOnDevice(canvas), fallbackReason: reason }
}

// ---------------------------------------------------------------------------------------------
// Turning OCR text into classes (used only when Gemini isn't). Each line that holds a time range
// and at least one day becomes a class; whatever text is left on the line becomes its title.

const TIME_RANGE =
  /(\d{1,2})(?:[:.](\d{2}))?(?:\s*([ap])\.?\s?m?\.?)?\s*(?:-|–|—|to)\s*(\d{1,2})(?:[:.](\d{2}))?(?:\s*([ap])\.?\s?m?\.?)?/i

const DAY_WORDS: Record<string, Day> = {
  mon: 'Mon', monday: 'Mon',
  tue: 'Tue', tues: 'Tue', tuesday: 'Tue',
  wed: 'Wed', wednesday: 'Wed',
  thu: 'Thu', thur: 'Thu', thurs: 'Thu', thursday: 'Thu',
  fri: 'Fri', friday: 'Fri',
  sat: 'Sat', saturday: 'Sat',
  sun: 'Sun', sunday: 'Sun',
}
const DAY_ORDER: Day[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

// A day code is made only of these pieces, in capitals except the second letter of Th/Sa/Su, so
// ordinary words ("Math", "Data") never count as days.
const DAY_CODE = /^(?:TH|Th|SA|Sa|SU|Su|M|T|W|F|S)+$/
const DAY_CODE_PIECE = /TH|Th|SA|Sa|SU|Su|M|T|W|F|S/g
const CODE_DAYS: Record<string, Day> = { M: 'Mon', T: 'Tue', W: 'Wed', TH: 'Thu', F: 'Fri', S: 'Sat', SA: 'Sat', SU: 'Sun' }

/** Days in a code such as "MWF", "TTh" or "MTWThF", or null when the word isn't one. */
function parseDayCode(word: string): Day[] | null {
  if (word.length > 10 || !DAY_CODE.test(word)) return null
  return (word.match(DAY_CODE_PIECE) ?? []).map((piece) => CODE_DAYS[piece.toUpperCase()])
}

function toMinutes24(hour: number, minute: number, meridiem: string | undefined): number {
  const h = hour % 12
  return (meridiem?.toLowerCase() === 'p' ? h + 12 : h) * 60 + minute
}

/** A guess for a time written without AM/PM: classes rarely start before 7 AM or after 7 PM. */
function guessMinutes(hour: number, minute: number): number {
  if (hour > 12) return hour * 60 + minute
  return toMinutes24(hour, minute, hour >= 7 && hour < 12 ? 'a' : 'p')
}

function parseTimeRange(match: RegExpMatchArray): { start: number; end: number } | null {
  const [, sh, sm = '00', sap, eh, em = '00', eap] = match
  // A colon on at least one side, so room numbers like "201-203" aren't read as times.
  if (match[2] === undefined && match[5] === undefined) return null
  const nums = [Number(sh), Number(sm), Number(eh), Number(em)]
  if (nums[0] > 23 || nums[2] > 24 || nums[1] > 59 || nums[3] > 59) return null

  let end = eap ? toMinutes24(nums[2], nums[3], eap) : guessMinutes(nums[2], nums[3])
  let start = sap ? toMinutes24(nums[0], nums[1], sap) : eap ? toMinutes24(nums[0], nums[1], eap) : guessMinutes(nums[0], nums[1])
  // "11:00-1:00 PM": the start can't be after the end, so it was in the morning.
  if (!sap && start >= end && start >= 12 * 60) start -= 12 * 60
  if (!eap && end <= start && end < 12 * 60) end += 12 * 60
  if (end <= start || end > 24 * 60) return null
  return { start, end }
}

const pad = (n: number) => String(n).padStart(2, '0')
const hhmm = (minutes: number) => `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`

export function parseScheduleText(text: string): ImportedItem[] {
  const items: ImportedItem[] = []
  for (const rawLine of text.split('\n')) {
    const line = rawLine.replace(/\s+/g, ' ').trim()
    const match = line.match(TIME_RANGE)
    if (!match || match.index === undefined) continue
    const range = parseTimeRange(match)
    if (!range) continue

    const rest = `${line.slice(0, match.index)} ${line.slice(match.index + match[0].length)}`
    const days = new Set<Day>()
    const titleWords: string[] = []
    let location: string | null = null
    for (const word of rest.split(' ')) {
      // Room codes are letters, a dash, then a number ("CL-3", "R-204"); course codes have a space instead.
      if (/^[A-Za-z]{1,5}-\d{1,4}[A-Za-z]?$/.test(word)) {
        location = word
        continue
      }
      const clean = word.replace(/[^A-Za-z]/g, '')
      const named = DAY_WORDS[clean.toLowerCase()]
      // Allow separators inside or after a code ("M/W/F", "TTh,") but nothing else.
      const coded = /^[A-Za-z,/]+$/.test(word) ? parseDayCode(clean) : null
      if (named) days.add(named)
      else if (coded) coded.forEach((d) => days.add(d))
      else if (word) titleWords.push(word)
    }
    if (days.size === 0) continue

    const title = titleWords.join(' ').replace(/^[\s|:;,.-]+|[\s|:;,.-]+$/g, '').slice(0, 200) || 'Class'
    const types: ItemType[] = /\blab(oratory)?\b|\d+L\b/i.test(title) ? ['lab'] : ['lecture']
    items.push({
      title,
      days: DAY_ORDER.filter((d) => days.has(d)),
      start_time: hhmm(range.start),
      end_time: hhmm(range.end),
      types,
      location,
      instructor: null,
    })
  }
  return items.slice(0, 50)
}
