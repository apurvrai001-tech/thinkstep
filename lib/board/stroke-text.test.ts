import assert from 'node:assert/strict'
import { test } from 'vitest'
import { drawStrokeText, measureStrokeText } from './stroke-text'

test('lays out tutor writing as measurable vector strokes', () => {
  const short = measureStrokeText('mid', 20)
  const long = measureStrokeText('mid = 4', 20)

  assert.ok(short.width > 0)
  assert.ok(short.height > 0)
  assert.ok(long.width > short.width)
})

test('normalizes binary-search math symbols to drawable stroke glyphs', () => {
  const math = measureStrokeText('⌊4 ÷ 2⌋', 22)
  const normalized = measureStrokeText('[4 / 2]', 22)

  assert.deepEqual(math, normalized)
})

test('keeps handwriting upright in the canvas coordinate system', () => {
  const moves: Array<{ kind: 'move' | 'line'; x: number; y: number }> = []
  const context = {
    save() {},
    restore() {},
    beginPath() {},
    stroke() {},
    moveTo(x: number, y: number) {
      moves.push({ kind: 'move', x, y })
    },
    lineTo(x: number, y: number) {
      moves.push({ kind: 'line', x, y })
    },
    set lineCap(_value: CanvasLineCap) {},
    set lineJoin(_value: CanvasLineJoin) {},
    set strokeStyle(_value: string) {},
    set globalAlpha(_value: number) {},
    set lineWidth(_value: number) {},
  } as unknown as CanvasRenderingContext2D

  drawStrokeText(context, 'F', {
    x: 0,
    y: 0,
    size: 21,
    color: '#000',
    progress: 1,
  })

  const firstMove = moves.find((command) => command.kind === 'move')
  const firstLine = moves.find((command) => command.kind === 'line')
  assert.ok(firstMove)
  assert.ok(firstLine)
  assert.ok(firstMove.y < firstLine.y, 'the F stem must begin at the top and draw downward')
})
