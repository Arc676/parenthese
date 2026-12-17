import { useEffect, useRef, useState } from 'react'

export function useRevealedFields(filled) {
  const [shown, setShown] = useState(() => new Set(Object.keys(filled).filter((key) => filled[key])))
  const [focusKey, setFocusKey] = useState(null)
  const nodes = useRef({})
  useEffect(() => { if (focusKey) nodes.current[focusKey]?.focus() }, [focusKey])
  return {
    isShown: (key) => shown.has(key),
    reveal: (key) => {
      setShown((current) => new Set(current).add(key))
      setFocusKey(key)
    },
    focusRef: (key) => (node) => { nodes.current[key] = node },
  }
}
