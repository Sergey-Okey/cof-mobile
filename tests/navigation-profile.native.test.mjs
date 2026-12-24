import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import test from 'node:test'

const hooks = registerHooks({ resolve(specifier, context, next) {
  if ((specifier === './product' || specifier === './analytics') &&
      /\/lib\/(profileMetrics|analytics)\.ts$/.test(context.parentURL ?? '')) {
    return next(specifier + '.ts', context)
  }
  return next(specifier, context)
}})
const { plural } = await import('../lib/product.ts')
const { profileMetrics, fitProfileHeatmap, profileHeatmap, groupProfileBadges } = await import('../lib/profileMetrics.ts')
const { sectionForSlug, slugForSection, settingsRoutes } = await import('../lib/settingsNavigation.ts')
const { shouldCaptureBackSwipe, shouldCompleteBackSwipe } = await import('../lib/swipeBack.ts')
hooks.deregister()
const source = path => readFileSync(new URL(path, import.meta.url), 'utf8')

test('Hermes profile does not require the missing Intl.PluralRules constructor', () => {
  const one = 'выполнение', few = 'выполнения', many = 'выполнений'
  for (const [count, expected] of [[0,many],[1,one],[2,few],[4,few],[5,many],[11,many],[12,many],[14,many],[21,one],[22,few],[25,many],[101,one],[111,many]]) {
    assert.equal(plural(count, one, few, many), expected)
  }
  assert.doesNotMatch(source('../app/profile.tsx'), /new Intl\.PluralRules/)
  assert.match(source('../app/profile.tsx'), /plural\(activity\.yearTotal/)
  const activity = profileMetrics(null, new Date('2026-12-23T12:00:00'))
  assert.equal(activity.yearTotal, 0)
  assert.equal(activity.badges.length, 33)
  const heat = fitProfileHeatmap(activity.cells, 280)
  assert.ok(heat.columns >= 1 && heat.columns <= heat.yearWeeks)
  assert.ok(heat.columns * heat.size + (heat.columns - 1) * heat.gap <= 280.0001)
})

test('settings details are actual stack destinations with safe round-trip slugs', () => {
  for (const [slug, label] of Object.entries(settingsRoutes)) {
    assert.equal(sectionForSlug(slug), label)
    assert.equal(slugForSection(label), slug)
  }
  for (const invalid of ['', 'constructor', '__proto__', undefined, ['tags']]) assert.equal(sectionForSlug(invalid), null)
  const root = source('../app/_layout.tsx')
  assert.match(root, /gestureEnabled:\s*true/)
  assert.match(root, /gestureDirection:\s*'horizontal'/)
  assert.match(root, /fullScreenGestureEnabled:\s*false/)
  assert.match(root, /name="settings\/\[section\]" options=\{nativeBackOptions\}/)
  assert.match(source('../app/(tabs)/more.tsx'), /router\.push\(\{ pathname: '\/settings\/\[section\]'/)
  assert.match(source('../app/settings/[section].tsx'), /if \(router\.canGoBack\(\)\) router\.back\(\)/)
})

test('in-place fallback captures only intentional inward left-edge back swipes', () => {
  const swipe = (x0, dx, dy, vx = 0) => ({x0, dx, dy, vx})
  assert.equal(shouldCaptureBackSwipe(swipe(4, 20, 2)), true)
  assert.equal(shouldCompleteBackSwipe(swipe(4, 70, 5)), true)
  assert.equal(shouldCompleteBackSwipe(swipe(8, 28, 1, 0.6)), true)
  assert.equal(shouldCompleteBackSwipe(swipe(8, 28, 1, 0.1)), false)
  assert.equal(shouldCompleteBackSwipe(swipe(5, 2, 1)), false)
  assert.equal(shouldCaptureBackSwipe(swipe(5, -75, 0)), false)
  assert.equal(shouldCaptureBackSwipe(swipe(36, 90, 1)), false)
  assert.equal(shouldCaptureBackSwipe(swipe(390, -80, 0)), false)
  assert.equal(shouldCaptureBackSwipe(swipe(4, 15, 75)), false)
})

test('profile draft uses the shared bottom editor and does not change the main identity before saving', () => {
  const profile = source('../app/profile.tsx')
  assert.match(profile, /const profile = account/)
  assert.match(profile, /\{draft && <EditorSheet title="Редактирование профиля"/)
  assert.match(profile, /footer=\{<EditorActions cancel=\{closeEditor\} submit=/)
  assert.match(profile, /<EditorField value=\{draft\.email\}[^\n]*editable=\{false\}/)
  assert.match(profile, /function closeEditor\(\) \{\s*if \(busy \|\| picking\) return\s*setDraft\(null\)/)
  assert.match(profile, /setDraft\(current => current \? \{ \.\.\.current, avatar: '' \} : current\)/)
  assert.doesNotMatch(profile, /draft \? <GlassCard/)
  const editor = source('../components/forms/EditorSheet.tsx')
  assert.match(editor, /justifyContent: 'flex-end'/)
})
test('all 33 achievements are categorized once and the heatmap preserves every date at readable cell size', () => {
  for (const date of ['2026-01-01T12:00:00','2026-12-23T12:00:00','2028-02-29T12:00:00']) {
    const metrics = profileMetrics(null, new Date(date))
    const groups = groupProfileBadges(metrics.badges)
    assert.equal(groups.length, 5)
    assert.equal(new Set(groups.flatMap(group => group.items.map(item => item.id))).size, 33)
    assert.equal(groups.reduce((sum, group) => sum + group.items.length, 0), 33)
    assert.equal(groups.reduce((sum, group) => sum + group.earned, 0), metrics.badges.filter(item => item.earned).length)
    const heat = profileHeatmap(metrics.cells, date.slice(0,10), 280)
    assert.equal(heat.weeks.flat().length, metrics.cells.length)
    assert.equal(heat.size,14)
    assert.equal(heat.contentWidth, heat.weeks.length * 18 - 4)
    assert.ok(heat.initialOffset <= heat.todayWeek * 18)
    assert.ok(heat.initialOffset + 280 >= heat.todayWeek * 18 + 14)
  }
  const screen = source('../app/profile.tsx')
  assert.match(screen, /avatarButton: \{ width: '100%', aspectRatio: 1, borderRadius: radius.card/)
  assert.match(screen, /<ScrollView horizontal ref=\{heatScroll\}/)
  assert.match(screen, /expanded && <View testID=/)
})