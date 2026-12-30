import { createHash } from 'node:crypto';
import { cookies } from 'next/headers';
import { prisma } from '@/lib/prisma';

export async function getCurrentUser() {
  const cookieStore = await cookies();
  const raw = cookieStore.get('fpp_session')?.value;
  if (!raw) return null;
  const tokenHash = createHash('sha256').update(raw).digest('hex');
  const session = await prisma.session.findUnique({ where: { tokenHash }, include: { user: true } });
  if (!session || session.expiresAt <= new Date() || !session.user.isActive) return null;
  return session.user;
}
