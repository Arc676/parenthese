import { createResetLink } from '../lib/password-reset.js'
import { prisma } from '../lib/prisma.js'

const email = (process.argv[2] ?? '').trim().toLowerCase()

try {
  if (!email) {
    console.error('Usage : npm run account:reset-link -- adresse@exemple.fr')
    process.exitCode = 1
  } else {
    const user = await prisma.user.findUnique({ where: { email }, select: { id: true, firstName: true } })
    if (!user) {
      console.error(`Aucun compte pour ${email}.`)
      process.exitCode = 1
    } else {
      const link = await createResetLink(prisma, user.id)
      console.log(`Lien pour ${user.firstName || email}, valable 30 minutes, une seule fois :`)
      console.log(link)
    }
  }
} finally {
  await prisma.$disconnect()
}
