// Reçoit un placement exporté par l'app ouverte en local et l'écrit dans out/.
// Usage : node recevoir.mjs [port=5878], puis dans la page :
//   fetch('http://localhost:5878', { method: 'POST', body: JSON.stringify(window.parenthesePlacement()) })
import { createServer } from 'node:http'
import { mkdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const OUT = fileURLToPath(new URL('./out/', import.meta.url))
mkdirSync(OUT, { recursive: true })
const port = Number(process.argv[2] || 5878)
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' }

createServer((req, res) => {
  if (req.method !== 'POST') { res.writeHead(204, cors); return res.end() }
  let body = ''
  req.on('data', (c) => { body += c })
  req.on('end', () => {
    const snap = JSON.parse(body)
    const file = `${OUT}placement-${snap.focusPersonId ?? 'arbre'}.json`
    writeFileSync(file, body)
    console.log(file)
    res.writeHead(200, cors)
    res.end(file)
  })
}).listen(port, () => console.log(`en écoute sur ${port}`))
