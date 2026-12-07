const names = [
  'entry_view',
  'cafe_select',
  'auth_start',
  'auth_success',
  'auth_fail',
  'chat_start',
  'book_draft_created',
  'book_publish',
  'book_read',
  'guestbook_submit',
  'share_click',
  'shared_link_visit',
  'return_visit',
] as const
export type EventName = (typeof names)[number]
const seen = new Set<string>()
export const measurements: {
  event: EventName
  minute: number
  test: true
  revision: 1
}[] = []
export function measure(
  event: EventName,
  request = crypto.randomUUID() as string,
) {
  if (!names.includes(event) || seen.has(request)) return
  seen.add(request)
  measurements.push({
    event,
    minute: Math.floor(Date.now() / 60000),
    test: true,
    revision: 1,
  })
  if (measurements.length > 512) {
    measurements.shift()
    seen.delete(seen.values().next().value!)
  }
}
