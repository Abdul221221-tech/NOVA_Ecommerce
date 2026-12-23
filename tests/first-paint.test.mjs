import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import ts from 'typescript'

const require = createRequire(import.meta.url)

// Exercise the actual TSX components without a browser or hydration.
function loadComponent(path, name) {
  const source = readFileSync(new URL(path, import.meta.url), 'utf8')
  const result = ts.transpileModule(source, {
    compilerOptions: {
      jsx: ts.JsxEmit.ReactJSX,
      module: ts.ModuleKind.CommonJS,
      esModuleInterop: true,
    },
    reportDiagnostics: true,
  })
  assert.equal(result.diagnostics.length, 0)
  const module = { exports: {} }
  new Function('require', 'module', 'exports', result.outputText)(require, module, module.exports)
  return module.exports[name]
}

test('storefront content is visible in server HTML before hydration', () => {
  const PageTransition = loadComponent('../components/shared/PageTransition.tsx', 'PageTransition')
  const markup = renderToStaticMarkup(React.createElement(PageTransition, null,
    React.createElement('main', null, 'NOVA storefront')))
  assert.match(markup, /<main>NOVA storefront<\/main>/)
  assert.doesNotMatch(markup, /opacity:\s*0(?:[;"\s]|$)|visibility:hidden|display:none/)
})

test('storefront section headings are readable before hydration', () => {
  const ScrollReveal = loadComponent('../components/ui/ScrollReveal.tsx', 'ScrollReveal')
  const markup = renderToStaticMarkup(React.createElement(ScrollReveal, null, 'Shop by Category'))
  assert.match(markup, /Shop/)
  assert.match(markup, /Category/)
  assert.doesNotMatch(markup, /opacity:\s*0(?:[;"\s]|$)|visibility:hidden|display:none|translateY\(100%\)/)
})
