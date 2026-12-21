/* SPDX-License-Identifier: GPL-3.0-only
 * Licensing grant applied 2026-12-21 by owner approval.
 */
import characterNumbers from 'hershey/lib/characterNumbers.js'
import encodedRomanSimplex from 'hershey/lib/rowmans.js'

type VectorPoint = readonly [number, number]

type CharacterDescriptor = {
  left: number
  right: number
  paths: VectorPoint[][]
}

type StrokeTextLayout = {
  bounds: {
    minX: number
    maxX: number
    minY: number
    maxY: number
  }
  paths: Array<{
    points: VectorPoint[]
    length: number
    travelLength: number
  }>
  totalLength: number
}

type DrawStrokeTextOptions = {
  x: number
  y: number
  size: number
  color: string
  progress: number
  align?: CanvasTextAlign
  width?: number
}

const descriptorCache = new Map<number, CharacterDescriptor>()
const layoutCache = new Map<string, StrokeTextLayout>()
const importedCharacterMap = characterNumbers as Record<string, number> & {
  default?: Record<string, number>
}
const characterMap =
  typeof importedCharacterMap.default === 'object'
    ? importedCharacterMap.default
    : importedCharacterMap
const fontData =
  typeof encodedRomanSimplex === 'string' ? encodedRomanSimplex : encodedRomanSimplex.default

const normalizeText = (text: string) =>
  text
    .replaceAll('⌊', '[')
    .replaceAll('⌋', ']')
    .replaceAll('÷', '/')
    .replaceAll('·', ':')
    .replaceAll('—', '-')
    .replaceAll('–', '-')
    .replaceAll('’', "'")
    .replaceAll('“', '"')
    .replaceAll('”', '"')

const parseDescriptors = () => {
  if (descriptorCache.size) return
  const decoded = globalThis.atob(fontData)
  const origin = 'R'.charCodeAt(0)

  decoded.split('\n').forEach((line) => {
    if (!line.trim()) return
    const number = Number.parseInt(line.slice(0, 5), 10)
    const left = line.charCodeAt(8) - origin
    const right = line.charCodeAt(9) - origin
    const vertexCount = Number.parseInt(line.slice(5, 8), 10) - 1
    const paths: VectorPoint[][] = [[]]

    for (let index = 0; index < vertexCount; index += 1) {
      const x = line.charCodeAt(10 + index * 2) - origin
      const y = line.charCodeAt(11 + index * 2) - origin
      if (x === -50 && y === 0) {
        paths.push([])
      } else {
        paths.at(-1)?.push([x, y])
      }
    }
    descriptorCache.set(number, { left, right, paths })
  })
}

const distance = (start: VectorPoint, end: VectorPoint) =>
  Math.hypot(end[0] - start[0], end[1] - start[1])

const getStrokeTextLayout = (value: string) => {
  const text = normalizeText(value)
  const cached = layoutCache.get(text)
  if (cached) return cached
  parseDescriptors()

  const descriptors = [...text].map((character) => {
    const characterNumber = characterMap[character] ?? characterMap[' ']
    return descriptorCache.get(characterNumber) ?? descriptorCache.get(characterMap[' '])!
  })
  const width = descriptors.reduce(
    (total, descriptor) => total + descriptor.right - descriptor.left,
    0,
  )
  let cursorX = -width / 2
  let minY = Number.POSITIVE_INFINITY
  let maxY = Number.NEGATIVE_INFINITY
  const paths: StrokeTextLayout['paths'] = []
  let previousPoint: VectorPoint | null = null

  descriptors.forEach((descriptor) => {
    descriptor.paths.forEach((sourcePoints) => {
      const points = sourcePoints.map(([x, y]) => [cursorX - descriptor.left + x, y] as VectorPoint)
      if (points.length < 2) return
      let length = 0
      for (let index = 1; index < points.length; index += 1) {
        length += distance(points[index - 1], points[index])
      }
      points.forEach(([, y]) => {
        minY = Math.min(minY, y)
        maxY = Math.max(maxY, y)
      })
      const travelLength = previousPoint ? distance(previousPoint, points[0]) * 0.28 : 0
      paths.push({ points, length, travelLength })
      previousPoint = points.at(-1) ?? previousPoint
    })
    cursorX += descriptor.right - descriptor.left
  })

  const layout = {
    bounds: {
      minX: -width / 2,
      maxX: width / 2,
      minY: Number.isFinite(minY) ? minY : 0,
      maxY: Number.isFinite(maxY) ? maxY : 0,
    },
    paths,
    totalLength: paths.reduce((total, path) => total + path.length + path.travelLength, 0),
  }
  layoutCache.set(text, layout)
  return layout
}

export const measureStrokeText = (text: string, size: number) => {
  const layout = getStrokeTextLayout(text)
  const scale = size / 21
  return {
    width: (layout.bounds.maxX - layout.bounds.minX) * scale,
    height: (layout.bounds.maxY - layout.bounds.minY) * scale,
  }
}

export const drawStrokeText = (
  context: CanvasRenderingContext2D,
  text: string,
  options: DrawStrokeTextOptions,
): { x: number; y: number; lifted: boolean } | null => {
  const layout = getStrokeTextLayout(text)
  const { x, y, size, color, align = 'left', width = Math.max(1.8, size * 0.09) } = options
  const progress = Math.max(0, Math.min(1, options.progress))
  const scale = size / 21
  const alignedX =
    align === 'center'
      ? x
      : align === 'right'
        ? x - layout.bounds.maxX * scale
        : x - layout.bounds.minX * scale
  const centeredY = y - ((layout.bounds.minY + layout.bounds.maxY) / 2) * scale
  let remaining = layout.totalLength * progress
  let cursor: { x: number; y: number; lifted: boolean } | null = null
  let previousEnd: { x: number; y: number } | null = null

  context.save()
  context.lineCap = 'round'
  context.lineJoin = 'round'
  context.strokeStyle = color
  context.globalAlpha = 0.9

  layout.paths.forEach((path, pathIndex) => {
    if (remaining <= 0) return
    const [firstX, firstY] = path.points[0]
    const first = {
      x: alignedX + firstX * scale,
      y: centeredY + firstY * scale,
    }
    if (previousEnd && path.travelLength > 0) {
      const travelBudget = Math.min(path.travelLength, remaining)
      const travelProgress = travelBudget / path.travelLength
      cursor = {
        x: previousEnd.x + (first.x - previousEnd.x) * travelProgress,
        y: previousEnd.y + (first.y - previousEnd.y) * travelProgress,
        lifted: true,
      }
      remaining -= path.travelLength
      if (travelProgress < 1) return
    }
    if (remaining <= 0) return
    const pathBudget = Math.min(path.length, remaining)
    let consumed = 0
    context.lineWidth = width * (0.92 + (pathIndex % 3) * 0.055)
    context.beginPath()
    context.moveTo(first.x, first.y)

    for (let index = 1; index < path.points.length; index += 1) {
      const start = path.points[index - 1]
      const end = path.points[index]
      const segmentLength = distance(start, end)
      const available = pathBudget - consumed
      if (available <= 0) break
      const segmentProgress = Math.min(1, available / segmentLength)
      const pointX = start[0] + (end[0] - start[0]) * segmentProgress
      const pointY = start[1] + (end[1] - start[1]) * segmentProgress
      const canvasX = alignedX + pointX * scale
      const canvasY = centeredY + pointY * scale
      context.lineTo(canvasX, canvasY)
      cursor = { x: canvasX, y: canvasY, lifted: false }
      consumed += Math.min(segmentLength, available)
      if (segmentProgress < 1) break
    }
    context.stroke()
    remaining -= path.length
    const [lastX, lastY] = path.points.at(-1) ?? path.points[0]
    previousEnd = {
      x: alignedX + lastX * scale,
      y: centeredY + lastY * scale,
    }
  })
  context.restore()

  return cursor
}
