import { describe, expect, it } from 'vitest'
import { createDialogStack, nextFocus } from './dialogStack.js'

const fakeBody = () => ({ style: { overflow: 'auto' } })

describe('la pile des fenêtres', () => {
  it('seule la fenêtre du dessus répond, la parente reprend la main quand elle se ferme', () => {
    const stack = createDialogStack(fakeBody)
    const parent = {}
    const child = {}
    stack.push(parent)
    stack.push(child)
    expect(stack.isTop(child)).toBe(true)
    expect(stack.isTop(parent)).toBe(false)
    stack.remove(child)
    expect(stack.isTop(parent)).toBe(true)
  })

  it('bloque le défilement de la page à la première fenêtre et le rend à la dernière', () => {
    const body = fakeBody()
    const stack = createDialogStack(() => body)
    const parent = {}
    const child = {}
    stack.push(parent)
    expect(body.style.overflow).toBe('hidden')
    stack.push(child)
    stack.remove(child)
    expect(body.style.overflow).toBe('hidden')
    stack.remove(parent)
    expect(body.style.overflow).toBe('auto')
    expect(stack.size).toBe(0)
  })

  it('une fenêtre fermée deux fois ne retire pas sa voisine', () => {
    const stack = createDialogStack(fakeBody)
    const a = {}
    const b = {}
    stack.push(a)
    stack.push(b)
    stack.remove(b)
    stack.remove(b)
    expect(stack.isTop(a)).toBe(true)
    expect(stack.size).toBe(1)
  })
})

describe('le clavier reste dans la fenêtre', () => {
  const el = () => ({ getClientRects: () => [1] })
  const box = (items) => ({ querySelectorAll: () => items, contains: (node) => items.includes(node) })

  it('Tab sur le dernier champ revient au premier, Maj+Tab sur le premier va au dernier', () => {
    const [first, middle, last] = [el(), el(), el()]
    const container = box([first, middle, last])
    expect(nextFocus(container, last, false)).toBe(first)
    expect(nextFocus(container, first, true)).toBe(last)
    expect(nextFocus(container, middle, false)).toBe(null)
  })

  it('un focus resté hors de la fenêtre y revient', () => {
    const [first, last] = [el(), el()]
    const outside = el()
    expect(nextFocus(box([first, last]), outside, false)).toBe(first)
    expect(nextFocus(box([first, last]), outside, true)).toBe(last)
  })

  it('une fenêtre sans champ garde le focus sur elle-même', () => {
    const container = box([])
    expect(nextFocus(container, null, false)).toBe(container)
  })
})
