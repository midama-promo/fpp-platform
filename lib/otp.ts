import { createHash, randomInt } from 'node:crypto';
import { Resend } from 'resend';
import { prisma } from '@/lib/prisma';

const hash = (value: string) => createHash('sha256').update(`${process.env.SESSION_SECRET}:${value}`).digest('hex');

export async function sendLoginCode(email: string) {
  const normalized = email.trim().toLowerCase();
  const recent = await prisma.otpCode.count({ where: { email: normalized, createdAt: { gte: new Date(Date.now() - 15 * 60_000) } } });
  if (recent >= 5) throw new Error('Too many login codes requested. Please try again later.');
  const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
  await prisma.otpCode.create({ data: { email: normalized, codeHash: hash(code), expiresAt: new Date(Date.now() + 10 * 60_000) } });
  if (!process.env.RESEND_API_KEY || !process.env.EMAIL_FROM) throw new Error('Email service is not configured.');
  const resend = new Resend(process.env.RESEND_API_KEY);
  const result = await resend.emails.send({
    from: process.env.EMAIL_FROM,
    to: normalized,
    subject: 'Your FPP sign-in code',
    text: `Your Further Processing Project sign-in code is ${code}. It expires in 10 minutes. If you did not request this, you can ignore this email.`,
  });
  if (result.error) throw new Error('Unable to send login email.');
}

export async function verifyLoginCode(email: string, code: string) {
  const normalized = email.trim().toLowerCase();
  const record = await prisma.otpCode.findFirst({ where: { email: normalized, usedAt: null, expiresAt: { gt: new Date() } }, orderBy: { createdAt: 'desc' } });
  if (!record || record.attempts >= 5) return false;
  const valid = record.codeHash === hash(code);
  await prisma.otpCode.update({ where: { id: record.id }, data: valid ? { usedAt: new Date() } : { attempts: { increment: 1 } } });
  return valid;
}
