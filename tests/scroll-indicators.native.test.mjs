import assert from 'node:assert/strict'
import test from 'node:test'
import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import ts from 'typescript'

const root = fileURLToPath(new URL('../', import.meta.url))
const names = new Set(['ScrollView','FlatList','SectionList','FlashList','VirtualizedList','KeyboardAwareScrollView','WebView'])
const props = ['showsHorizontalScrollIndicator','showsVerticalScrollIndicator']
function* sources(dir) {
  for (const entry of readdirSync(dir,{withFileTypes:true})) {
    const p = path.join(dir,entry.name)
    if (entry.isDirectory()) yield* sources(p)
    else if (p.endsWith('.tsx')) yield p
  }
}
test('all native scrollable regions have both indicators off', () => {
  let count = 0
  for (const dir of ['app','components','lib']) for (const file of sources(path.join(root,dir))) {
    const src = ts.createSourceFile(file,readFileSync(file,'utf8'),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX)
    function visit(n) {
      if ((ts.isJsxOpeningElement(n)||ts.isJsxSelfClosingElement(n)) && names.has(n.tagName.getText(src).split('.').pop())) {
        count++
        for (const name of props) {
          const attr = n.attributes.properties.find(a=>ts.isJsxAttribute(a)&&a.name.getText(src)===name)
          assert.equal(attr?.initializer?.getText(src),'{false}',path.relative(root,file)+': '+name)
        }
      }
      ts.forEachChild(n,visit)
    }
    visit(src)
  }
  assert.ok(count > 0)
})

test('notification scroll clips at the real outer glass boundary, not a padded viewport', () => {
  const sheet = readFileSync(path.join(root,'components/navigation/HeaderGlassSheet.tsx'),'utf8')
  const header = readFileSync(path.join(root,'components/navigation/AppHeader.tsx'),'utf8')
  const glass = readFileSync(path.join(root,'components/ui/GlassSurface.tsx'),'utf8')
  assert.match(sheet,/styles.panel, \{ maxHeight: limit, borderRadius: cornerRadius \}/)
  assert.match(sheet,/panel: \{[^}]*overflow: 'hidden'/)
  assert.match(header,/contentContainerStyle=\{styles.listInner\} bounces=\{false\} overScrollMode="never"/)
  assert.match(header,/popoverSurface: \{ padding: space\[4\], paddingBottom: 0 \}/)
  assert.match(glass,/preserveLiquid = true, recordingFocus = false/)
})
