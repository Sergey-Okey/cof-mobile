import test from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
const hook = registerHooks({ resolve(specifier, context, next) {
  if (specifier === './product' && context.parentURL?.endsWith('/lib/habitDailyCompletion.ts')) return next('./product.ts', context)
  return next(specifier, context)
} })
const { habitCompletedOnDate, habitDailyCompletion, isFinalHabitMark, latestHabitCompletion } = await import('../lib/habitDailyCompletion.ts')
hook.deregister()
const today = '2026-12-24', yesterday = '2026-12-23'
const now = new Date(today + 'T12:30:00').getTime()
const task = (id, fields = {}) => ({ id, type: 'HABIT', title: id, done: false, tagIds: [], createdAt: now, ...fields })
const mark = (taskId, day = today, at = now) => ({ id: taskId + day, at, dateKey: day, taskId, type: 'HABIT', title: taskId })

test('backdated marks cannot become a completion today via recording timestamp', () => {
  const a = task('a', { lastCompletedAt: now })
  assert.equal(habitCompletedOnDate(a, [mark('a', yesterday)], today), false)
  assert.equal(habitCompletedOnDate(a, [mark('a', yesterday)], yesterday), true)
  assert.equal(habitCompletedOnDate(a, [], today), true) // legacy marker only, no journal
  assert.equal(habitCompletedOnDate(a, [{ ...mark('a'), dateKey: undefined }], today), true)
})
test('all-complete counts every active habit, ignores task and archive, excludes empty lists', () => {
  const all = [task('a'), task('b'), task('archived', { archivedAt: now }), task('normal', { type: 'TASK_DAY' })]
  assert.deepEqual(habitDailyCompletion(all, [mark('a')], today), { total: 2, complete: 1, allComplete: false })
  assert.deepEqual(habitDailyCompletion(all, [mark('a'), mark('b')], today), { total: 2, complete: 2, allComplete: true })
  assert.equal(habitDailyCompletion([], [], today).allComplete, false)
})
test('only the final new mark today qualifies, never an old date, duplicate or deleted/archived habit', () => {
  const all = [task('a'), task('b'), task('archived', { archivedAt: now })]
  assert.equal(isFinalHabitMark(all, [], 'b', today, today), false)
  assert.equal(isFinalHabitMark(all, [mark('a')], 'b', today, today), true)
  assert.equal(isFinalHabitMark(all, [mark('a')], 'b', yesterday, today), false)
  assert.equal(isFinalHabitMark(all, [mark('a'), mark('b')], 'b', today, today), false)
  assert.equal(isFinalHabitMark(all, [mark('a'), mark('b')], 'archived', today, today), false)
  assert.equal(isFinalHabitMark(all, [mark('a')], 'removed', today, today), false)
  assert.equal(isFinalHabitMark([task('single')], [], 'single', today, today), true)
})
test('past date updates actual completion timestamp without replacing a later completed day', () => {
  assert.equal(latestHabitCompletion(undefined, yesterday, now), new Date(yesterday + 'T12:00:00').getTime())
  assert.equal(latestHabitCompletion(now, yesterday, now), now)
  assert.equal(latestHabitCompletion(undefined, today, now), now)
})
