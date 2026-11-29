type HeadNode = { tag: string; value: string; children: HeadNode[] }

const KNOWN_SOFTWARE: Array<[RegExp, string]> = [
  [/geneanet/i, 'geneanet'],
  [/heredis/i, 'heredis'],
  [/ancestris/i, 'ancestris'],
  [/gramps/i, 'gramps'],
  [/myheritage|family ?tree ?builder/i, 'myheritage'],
  [/ancestry/i, 'ancestry'],
  [/family ?tree ?maker|\bftm\b/i, 'ftm'],
  [/rootsmagic/i, 'rootsmagic'],
  [/legacy/i, 'legacy'],
  [/geneatique/i, 'geneatique'],
  [/familysearch/i, 'familysearch'],
  [/macfamilytree/i, 'macfamilytree'],
  [/webtrees/i, 'webtrees'],
  [/geni\b/i, 'geni'],
  [/parenth[eè]se/i, 'parenthese'],
]

// Seul le nom du logiciel sort du fichier, ramené à une liste fermée : jamais de texte libre de l'arbre
export function gedcomSoftware(roots: HeadNode[]): string {
  const sour = roots.find((node) => node.tag === 'HEAD')?.children.find((node) => node.tag === 'SOUR')
  if (!sour) return 'inconnu'
  const names = [sour.value, ...sour.children.filter((node) => node.tag === 'NAME' || node.tag === 'CORP').map((node) => node.value)].join(' ')
  return KNOWN_SOFTWARE.find(([pattern]) => pattern.test(names))?.[1] || 'autre'
}
