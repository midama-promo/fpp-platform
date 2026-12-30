import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();
const email = (process.env.FPP_ADMIN_EMAIL || 'business.remo1@gmail.com').trim().toLowerCase();
try {
  await prisma.user.upsert({
    where: { email },
    update: { role: 'ADMIN', isActive: true },
    create: { email, role: 'ADMIN', isActive: true, name: 'FPP Administrator' },
  });
  console.log(`FPP admin account provisioned: ${email}`);
} finally {
  await prisma.$disconnect();
}
