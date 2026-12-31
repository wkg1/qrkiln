export type Person = { id: string, name: string, days: string[] }
export type Plan = { week: string, revision: number, staff: Person[] }

const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const header = ['name', ...days].join(',')
const maxPeople = 20
const invalidName = /[\p{Cc}\p{Cs}\u200b\u2028-\u202e\u2066-\u2069\ufeff\ufffd]/u

// Only the initial choice of "today" uses local time. Work with calendar
// dates in UTC afterwards so that a DST change never moves a shift.
function isoDate(date: Date): string {
  const value = date.toISOString().slice(0, 10)
  if (!/^\d{4}-/.test(value) || value.startsWith('0000-')) throw new Error('Date out of range.')
  return value
}

function calendarDate(value: string): Date {
  const date = new Date(value + 'T00:00:00Z')
  if (!Number.isFinite(date.getTime()) || isoDate(date) !== value) {
    throw new Error('Use a valid calendar date in YYYY-MM-DD format.')
  }
  return date
}

export function monday(date: Date): string {
  const local = new Date(0)
  local.setUTCFullYear(date.getFullYear(), date.getMonth(), date.getDate() - (date.getDay() + 6) % 7)
  return isoDate(local)
}

export function dateAt(week: string, offset: number): string {
  const date = calendarDate(week)
  if (!Number.isSafeInteger(offset)) throw new Error('Use a whole number of days.')
  date.setUTCDate(date.getUTCDate() + offset)
  return isoDate(date)
}

function interval(shift: string): [number, number] {
  const m = /^([01]\d|2[0-3]):([0-5]\d)-([01]\d|2[0-3]):([0-5]\d)$/.exec(shift)
  if (!m) throw new Error('Use HH:MM-HH:MM with times from 00:00 to 23:59.')
  const start = 60 * Number(m[1]) + Number(m[2])
  const end = 60 * Number(m[3]) + Number(m[4])
  if (start === end) throw new Error('Start and end times must be different.')
  return [start, end]
}

/** Wall-clock minutes. A shift is charged in full to the date it starts. */
export function minutes(shift: string): number {
  if (shift === '') return 0
  const [start, end] = interval(shift)
  return (end - start + 1440) % 1440
}

export function overnight(shift: string): boolean {
  if (shift === '') return false
  const [start, end] = interval(shift)
  return end < start
}

/** Accept shortcuts only at the input boundary, never in saved schedules. */
export function parseShift(raw: string): string {
  const value = raw.normalize('NFKC').trim()
  if (/^(off|休|休息)?$/i.test(value)) return ''
  const m = /^(\d{1,2})(?::(\d\d))? *[-–—−~至] *(\d{1,2})(?::(\d\d))?$/.exec(value)
  if (!m) throw new Error('Enter a single time range such as 8:30-17:00 or leave it blank.')
  const shift = m[1].padStart(2, '0') + ':' + (m[2] ?? '00') + '-' +
    m[3].padStart(2, '0') + ':' + (m[4] ?? '00')
  interval(shift)
  return shift
}

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

/** Build fresh records so private or unsupported fields never travel with
 * a validated plan. An overnight checks only the next day in this week. */
export function validate(plan: unknown): Plan {
  if (!record(plan)) throw new Error('Expected a weekly schedule.')
  const { week, revision, staff } = plan
  if (typeof week !== 'string' || calendarDate(week).getUTCDay() !== 1) {
    throw new Error('The week must begin on a Monday.')
  }
  dateAt(week, 7) // Sunday night must be able to end on the following Monday.
  if (typeof revision !== 'number' || !Number.isInteger(revision) || revision < 1 || revision > 9999) {
    throw new Error('Revision must be a whole number from 1 to 9999.')
  }
  if (!Array.isArray(staff) || staff.length < 1 || staff.length > maxPeople) {
    throw new Error('Include 1 to 20 staff members.')
  }
  const ids = new Set<string>(), names = new Set<string>()
  const people: Person[] = Array.from(staff, (person: unknown, i) => {
    const row = 'Staff row ' + (i + 1) + '. '
    if (!record(person) || typeof person.id !== 'string' || !/^[a-zA-Z0-9-]+$/.test(person.id)) {
      throw new Error(row + 'Invalid staff ID.')
    }
    if (ids.has(person.id)) throw new Error(row + 'Duplicate staff ID.')
    ids.add(person.id)
    const name = typeof person.name === 'string' ? person.name.trim().normalize('NFC') : ''
    if (!/[^\p{Z}\p{Cf}\p{M}]/u.test(name) || invalidName.test(name) || [...name].length > 24) {
      throw new Error(row + 'Use a name with 1 to 24 visible characters.')
    }
    const key = name.toLowerCase()
    if (names.has(key)) throw new Error(row + 'Duplicate name. Use a distinct name for each person.')
    names.add(key)
    if (!Array.isArray(person.days) || person.days.length !== 7) {
      throw new Error(row + 'Expected seven days, Monday to Sunday.')
    }
    let busyUntil = 0
    const shifts = Array.from(person.days, (shift: unknown, day) => {
      if (shift === '') return ''
      const where = row + days[day] + '. '
      if (typeof shift !== 'string') throw new Error(where + 'Expected a time range or blank.')
      try {
        const [start, end] = interval(shift)
        if (day * 1440 + start < busyUntil) throw new Error('Overlaps the previous overnight shift.')
        busyUntil = day * 1440 + end + (end < start ? 1440 : 0)
      } catch (error) {
        throw new Error(where + (error as Error).message)
      }
      return shift
    })
    return { id: person.id, name, days: shifts }
  })
  return { week, revision, staff: people }
}

// Quoting alone does not stop spreadsheet formula evaluation. Escape an
// actual leading apostrophe too, so our own exports round-trip exactly.
const risky = /^[\p{Z}\p{Cf}]*['=+\-@＝＋－＠]/u
function csvName(name: string): string {
  const text = risky.test(name) ? "'" + name : name
  return /[,;"]/.test(text) ? '"' + text.replaceAll('"', '""') + '"' : text
}

export function toCSV(plan: Plan): string {
  const rows = validate(plan).staff.map(p => [csvName(p.name), ...p.days].join(','))
  return '\uFEFF' + [header, ...rows].join('\r\n') + '\r\n'
}

// Every allowed cell is a single line. Reject broken quotes, extra columns,
// and missing trailing days instead of silently moving a shift to another day.
function cells(line: string, row: number): string[] {
  const fields: string[] = []
  const field = /(?:"((?:[^"]|"")*)"[ \t]*|([^",]*))(,|$)/y
  for (;;) {
    while (line[field.lastIndex] === ' ' || line[field.lastIndex] === '\t') field.lastIndex++
    const match = field.exec(line)
    if (!match) throw new Error('Invalid CSV quoting on line ' + row + '.')
    fields.push((match[1]?.replaceAll('""', '"') ?? match[2]).trim())
    if (!match[3] || fields.length > 8) break
  }
  if (fields.length !== 8) throw new Error('Expected a name and seven shifts on line ' + row + '.')
  return fields
}

function checkHeader(fields: string[]) {
  const weekdays = fields.slice(1).every((value, i) =>
    value.toLowerCase() === days[i].toLowerCase() ||
    /^(周|週|星期)/.test(value) && value.replace(/^(周|週|星期)/, '').replace(/^天$/, '日') === '一二三四五六日'[i])
  if (!/^(name|姓名|名字|员工|員工)$/i.test(fields[0]) || !weekdays) {
    throw new Error('Expected CSV header ' + header + '.')
  }
}

/** IDs are deliberately absent from CSV. When updating an existing week,
 * reconcile these temporary IDs by name before publishing a new revision. */
export function fromCSV(text: string, week: string, revision: number): Plan {
  if (text.length > 64 * 1024) throw new Error('CSV exceeds 65,536 characters.')
  const staff: Person[] = []
  let hasHeader = false
  for (const [index, line] of text.replace(/^\uFEFF/, '').split(/\r\n?|\n/).entries()) {
    if (!line.trim()) continue
    const row = index + 1
    const fields = cells(line, row)
    if (!hasHeader) {
      checkHeader(fields)
      hasHeader = true
      continue
    }
    // Formatted but unused rows survive an Excel CSV export as seven commas.
    if (fields.every(value => !value)) continue
    if (staff.length >= maxPeople) throw new Error('Include no more than 20 staff members.')
    const first = fields[0]
    const name = first.startsWith("'") && risky.test(first.slice(1)) ? first.slice(1) : first
    const shifts = fields.slice(1).map((value, day) => {
      try { return parseShift(value) }
      catch (error) { throw new Error('Line ' + row + ', ' + days[day] + '. ' + (error as Error).message) }
    })
    staff.push({ id: 'p' + (staff.length + 1), name, days: shifts })
  }
  if (!hasHeader) throw new Error('Expected CSV header ' + header + '.')
  return validate({ week, revision, staff })
}

/** Event start and end are floating local times. Only DTSTAMP is UTC.
 * Retain the event UID across edits to that person's shift on the same date. */
export function toCalendar(plan: Plan, person: Person, zh: boolean, now = new Date()): string {
  const data = validate(plan)
  const member = data.staff.find(p => p.id === person.id)
  if (!member) throw new Error('Person not found in this schedule.')
  if (!member.days.some(Boolean)) throw new Error('This person has no shifts to export.')
  const stamp = now.toISOString().slice(0, 19).replace(/[-:]/g, '') + 'Z'
  const id = Array.from(member.id, c => c.charCodeAt(0).toString(16)).join('')
  const date = (day: number) => dateAt(data.week, day).replaceAll('-', '')
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//QRKiln//Rota//EN', 'CALSCALE:GREGORIAN']
  member.days.forEach((shift, day) => {
    if (!shift) return
    const [start, end] = shift.replaceAll(':', '').split('-')
    // Only UID can exceed 75 octets. It is ASCII, so fold on byte boundaries.
    const uid = 'UID:' + date(day) + '-' + id + '@rota.local'
    lines.push('BEGIN:VEVENT', uid.replace(/(.{74})(?=.)/g, '$1\r\n '),
      'DTSTAMP:' + stamp, 'SEQUENCE:' + data.revision,
      'DTSTART:' + date(day) + 'T' + start + '00',
      'DTEND:' + date(day + Number(overnight(shift))) + 'T' + end + '00',
      'SUMMARY:' + (zh ? '上班' : 'Work shift'), 'END:VEVENT')
  })
  return [...lines, 'END:VCALENDAR', ''].join('\r\n')
}
