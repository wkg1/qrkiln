import assert from 'node:assert/strict'
import test from 'node:test'
import {
  dateAt, fromCSV, minutes, monday, overnight, parseShift, toCalendar, toCSV, validate,
  type Person, type Plan,
} from '../src/rota/model'

const week = '2026-12-28'
const header = 'name,Mon,Tue,Wed,Thu,Fri,Sat,Sun'
const now = new Date('2026-12-23T03:18:07.985Z')

test('Excel CSV drops only fully blank rows, including formatted trailing rows', () => {
  const data = header + '\r\n,,,,,,,\r\nMira,07:00-15:00,,,,,,\r\n' + ',,,,,,,\r\n'.repeat(19)
  assert.deepEqual(fromCSV(data,week,1).staff.map(p=>p.name),['Mira'])
  assert.throws(()=>fromCSV(data+',07:00-15:00,,,,,,',week,1),/name/i)
  assert.throws(()=>fromCSV(data+',,,,,,',week,1),/seven/i)
  assert.throws(()=>fromCSV(header+'\n,,,,,,,',week,1),/1 to 20/i)
})

function person(changes: Partial<Person> = {}): Person {
  return { id: 'p1', name: 'Ari', days: ['08:15-12:30', '', '', '', '', '', '22:00-06:30'], ...changes }
}
function plan(...staff: Person[]): Plan {
  return { week, revision: 4, staff: staff.length ? staff : [person()] }
}

test('local week starts on Monday, including either side of midnight and New Year', () => {
  assert.equal(monday(new Date(2027, 0, 3, 23, 59)), week)
  assert.equal(monday(new Date(2027, 0, 4, 0, 0)), '2027-01-04')
  assert.equal(monday(new Date(2026, 11, 28, 0, 0)), week)
  assert.equal(dateAt(week, 7), '2027-01-04')
  assert.equal(dateAt('2024-03-01', -1), '2024-02-29')
  assert.equal(dateAt('2026-03-02', 7), '2026-03-09')
  assert.equal(dateAt('2026-10-26', 7), '2026-11-02')
  assert.throws(() => monday(new Date(NaN)))
  for (const invalid of ['2025-02-29', '0000-01-01', '2019-13-01', '2026-01-00', '2032-6-2', '']) {
    assert.throws(() => dateAt(invalid, 0))
  }
  for (const invalid of [0.1, NaN, Infinity, Number.MAX_SAFE_INTEGER]) {
    assert.throws(() => dateAt(week, invalid))
  }
})

test('shift shorthand is distinct from the canonical stored representation', () => {
  assert.equal(parseShift('8-16'), '08:00-16:00')
  assert.equal(parseShift(' 8:30–17:00 '), '08:30-17:00')
  assert.equal(parseShift('２２：３０ 至 ０：００'), '22:30-00:00')
  for (const off of ['', '   ', '休', ' 休息', 'off', 'OFF ']) assert.equal(parseShift(off), '')
  for (const invalid of ['9', '9-9', '00:00-0', '5:3-9', '0-24', '8-09:60', '8am-4pm',
    '10-11,12-15', '12-18\n19-20', '-4-5', '25:00-26:00', '8-10x']) {
    assert.throws(() => parseShift(invalid))
  }
  for (const invalid of ['8-16', '08:00–16:00', '10:15-10:15', '24:00-12:00']) {
    assert.throws(() => minutes(invalid))
    assert.throws(() => overnight(invalid))
  }
  assert.equal(overnight(''), false)
  assert.equal(minutes(''), 0)
})

test('every possible start minute works with short, long, and midnight-spanning shifts', () => {
  function clock(n: number) {
    return String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0')
  }
  for (let start = 0; start < 1440; start++) {
    for (const length of [1, 30, 480, 1439]) {
      const end = start + length
      const shift = clock(start) + '-' + clock(end % 1440)
      assert.equal(minutes(shift), length)
      assert.equal(overnight(shift), end >= 1440)
      assert.equal(parseShift(shift), shift)
    }
  }
})

test('validation copies a known schema and enforces the limits of a weekly schedule', () => {
  const original = { ...plan(), memo: 'private', staff: [{ ...person({ name: '  Ame\u0301lie ' }), phone: 123 }] }
  const value = validate(original)
  assert.deepEqual(value, plan(person({ name: 'Amélie' })))
  value.staff[0].days[0] = ''
  assert.equal(original.staff[0].days[0], '08:15-12:30')
  const staff = Array.from({ length: 20 }, (_, i) => person({ id: 'ID-' + i, name: '同事' + i }))
  assert.equal(validate({ ...plan(...staff), revision: 9999 }).staff.length, 20)
  for (const revision of [0, 2.5, NaN, 10000, '1', null]) {
    assert.throws(() => validate({ ...plan(), revision }), /Revision/)
  }
  for (const invalid of [undefined, null, [], {}, { ...plan(), week: '2026-12-29' },
    { ...plan(), week: '2026-12-28T00:00:00Z' }, { ...plan(), staff: [] },
    { ...plan(), staff: [null] }, { ...plan(), staff: new Array(2) },
    plan(...staff, person()), plan(person({ days: [] })), plan(person({ days: new Array(7) }))]) {
    assert.throws(() => validate(invalid))
  }
  for (const id of ['', 'A_B', '李', 'id#4', 'a b', '23\n']) {
    assert.throws(() => validate(plan(person({ id }))), /staff ID/)
  }
  assert.throws(() => validate(plan(person(), person({ name: 'Other' }))), /Duplicate staff ID/)
  assert.throws(() => validate(plan(person(), person({ id: 'b', name: ' arI ' }))), /Duplicate name/)
  assert.throws(() => validate(plan(person({ name: 'é' }), person({ id: 'b', name: 'e\u0301' }))), /Duplicate name/)
  for (const name of ['', ' \n', '\u200d', '\u0301', 'A\u202e1', 'a\r\nb', 'a\0b', '🤝'.repeat(25), '\ud800']) {
    assert.throws(() => validate(plan(person({ name }))), /name/)
  }
  const unicode = '🤝'.repeat(24)
  assert.equal(validate(plan(person({ name: unicode }))).staff[0].name, unicode)
})

test('only real adjacent day overlaps fail, including Saturday to Sunday', () => {
  for (let i = 0; i < 6; i++) {
    const p = person({ days: Array(7).fill('') })
    p.days[i] = '21:00-01:01'
    p.days[i + 1] = '01:00-09:00'
    assert.throws(() => validate(plan(p)), /Overlaps/)
    p.days[i + 1] = '01:01-09:00'
    assert.deepEqual(validate(plan(p)), plan(p))
    p.days[i] = '21:00-00:00'
    p.days[i + 1] = '00:00-00:01'
    assert.doesNotThrow(() => validate(plan(p)))
    p.days[i + 1] = 'off'
    assert.throws(() => validate(plan(p)))
  }
  const p = person()
  p.days[0] = '00:00-08:00'
  assert.doesNotThrow(() => validate(plan(p))) // Following Monday is outside this week.
})

test('CSV reads Chinese weekday headings, optional BOM, quoted commas, doubled quotes and off days', () => {
  const text = '\uFEFF姓名,周一,星期二,週三,周四,周五,周六,星期天\r\n' +
    '"李, ""小""",8:15-12:30,休息,OFF,,,休,22-6:30\r\n\r\n' +
    '明明,,,,,,,\r\n'
  const data = fromCSV(text, week, 3)
  assert.deepEqual(data, {
    week, revision: 3,
    staff: [person({ name: '李, "小"' }), person({ name: '明明', id: 'p2', days: Array(7).fill('') })],
  })
  const exported = toCSV(data)
  assert.ok(exported.startsWith('\uFEFF' + header + '\r\n"李, ""小""",08:15-12:30,'))
  assert.deepEqual(fromCSV(exported, week, 3), data)
})

test('CSV escapes formula prefixes and leading apostrophes without changing names on a round trip', () => {
  const names = ['=1+2', '-4+7', '+1', '@员工', '＝HYPERLINK("url","name")', '＋7',
    '－4', '＠用户', '\u200d=2', "'=2", "'A", 'x;=1+2', '末尾"']
  const data = plan(...names.map((name, i) => person({ id: 'p' + (i + 1), name })))
  const csv = toCSV(data)
  const lines = csv.split('\r\n').slice(1)
  for (const line of lines.slice(0, 11)) assert.match(line, /^"?'/)
  assert.ok(lines[11].startsWith('"x;=1+2",'))
  assert.deepEqual(fromCSV(csv, week, data.revision), data)
})

test('CSV rejects broken records and swapped days, highlighting line and weekday of a bad time', () => {
  for (const invalid of ['', header, header.replace('Mon,Tue', 'Tue,Mon') + '\nA,,,,,,,',
    header + '\nA,,,,,,', header + '\nA,,,,,,,,', header + '\n"A"b,,,,,,,',
    header + '\nA"b,,,,,,,', header + '\n"a\nb",,,,,,,', header + '\n"A,,,,,,,',
    header + '\nA,,,,,,,\nA,,,,,,,', header + '\nA,22-6,5-8,,,,,',
    header + '\nA,,,,,,,' + ' '.repeat(65536),
    header + '\n' + ' '.repeat(64000) + '"A,,,,,,,']) {
    assert.throws(() => fromCSV(invalid, week, 1))
  }
  assert.throws(() => fromCSV(header + '\n\nA,,,9-9,,,,', week, 1), /Line 3, Wed/)
})

test('calendar contains only selected shifts, floating wall times and a UTC creation stamp', () => {
  const data = plan(person(), person({ id: 'p2', name: '王木', days: Array(7).fill('10:15-10:25') }))
  const ics = toCalendar(data, data.staff[0], true, now)
  assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n'))
  assert.ok(ics.endsWith('END:VEVENT\r\nEND:VCALENDAR\r\n'))
  assert.equal(ics.match(/BEGIN:VEVENT/g)?.length, 2)
  assert.equal(ics.match(/DTSTAMP:20261223T031807Z\r\nSEQUENCE:4/g)?.length, 2)
  assert.ok(ics.includes('DTSTART:20261228T081500\r\nDTEND:20261228T123000\r\nSUMMARY:上班\r\n'))
  assert.ok(ics.includes('DTSTART:20270103T220000\r\nDTEND:20270104T063000\r\nSUMMARY:上班\r\n'))
  assert.doesNotMatch(ics, /Ari|王木|101500|TZID|ATTENDEE|ORGANIZER/)
  assert.throws(() => toCalendar(data, person({ id: 'p3' }), false), /not found/)
  const free = person({ days: Array(7).fill('') })
  assert.throws(() => toCalendar(plan(free), free, false), /no shifts/)
})

test('calendar UID survives revised times, name edits and translations but differs across people and days', () => {
  function uids(p: Person, revision: number, zh: boolean) {
    const ics = toCalendar({ ...plan(p), revision }, p, zh, now)
    for (const line of ics.split('\r\n')) assert.ok(Buffer.byteLength(line) <= 75)
    assert.ok(ics.includes('SEQUENCE:' + revision + '\r\n'))
    return ics.replaceAll('\r\n ', '').match(/^UID:.*$/gm)!
  }
  const p = person({ id: 'staff-9'.repeat(8) })
  const original = uids(p, 1, false)
  assert.equal(new Set(original).size, 2)
  p.name = '改名'
  p.days[0] = '09:30-12:30'
  assert.deepEqual(uids(p, 2, true), original)
  assert.notDeepEqual(uids(person(), 2, true), original)
})
