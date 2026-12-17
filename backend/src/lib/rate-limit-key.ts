// Une adresse IPv6 seule ne désigne pas une personne : un fournisseur en donne un bloc /64 entier à chaque abonné.
// Les limites d'essais comptent donc par bloc /64, sinon chaque adresse du bloc repartait de zéro.
export function rateLimitKey(ip: string): string {
  if (!ip.includes(':') || ip.toLowerCase().startsWith('::ffff:')) return ip
  const [head, tail = ''] = ip.split('%')[0].toLowerCase().split('::')
  const headParts = head ? head.split(':') : []
  const tailParts = ip.includes('::') && tail ? tail.split(':') : []
  const groups = ip.includes('::')
    ? [...headParts, ...Array(8 - headParts.length - tailParts.length).fill('0'), ...tailParts]
    : headParts
  return `${groups.slice(0, 4).map((group) => group.replace(/^0+(?=.)/, '')).join(':')}::/64`
}
