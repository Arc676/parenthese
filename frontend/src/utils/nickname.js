// Surnom affiché sous le nom dans l'arbre : coupé avec … au-delà de maxW (px du canevas).
// Le texte complet reste visible dans la fiche de la personne.
export function fitNickname(ctx, text, maxW) {
  if (ctx.measureText(text).width <= maxW) return text
  let out = text
  while (out.length > 1 && ctx.measureText(`${out}…`).width > maxW) out = out.slice(0, -1)
  return `${out.trimEnd()}…`
}

export function wrapSurname(ctx, text, maxW) {
  if (ctx.measureText(text).width <= maxW) return [text]
  let best = null
  for (let i = 1; i < text.length; i++) {
    if (text[i - 1] !== '-' && text[i] !== ' ') continue
    const head = text.slice(0, i).trimEnd()
    const tail = text.slice(i).trimStart()
    const headW = ctx.measureText(head).width
    if (!head || !tail || headW > maxW) continue
    const atHyphen = text[i - 1] === '-'
    const widest = Math.max(headW, ctx.measureText(tail).width)
    if (!best || (atHyphen && !best.atHyphen) || (atHyphen === best.atHyphen && widest < best.widest)) best = { head, tail, widest, atHyphen }
  }
  return best ? [best.head, fitNickname(ctx, best.tail, maxW)] : [fitNickname(ctx, text, maxW)]
}
