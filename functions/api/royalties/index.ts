import { currentUser, db, json, type Env } from '../../_lib/auth';
import { displayName, getFppAdminEmails, sendFppTemplate } from '../../_lib/email';

const SCALE = 10000;
const MIN_WITHDRAWAL_AMOUNT = 10;

function toScaled(value: unknown): number {
  const num = Number(value || 0);
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * SCALE);
}

async function encrypt(secret: string, plain: string) {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(secret)
  );
  const key = await crypto.subtle.importKey(
    'raw',
    digest,
    { name: 'AES-GCM' },
    false,
    ['encrypt']
  );
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    new TextEncoder().encode(plain)
  );
  const bytes = new Uint8Array(iv.length + data.byteLength);
  bytes.set(iv);
  bytes.set(new Uint8Array(data), iv.length);
  return btoa(String.fromCharCode(...bytes));
}

export const onRequestGet = async ({
  request,
  env,
}: {
  request: Request;
  env: Env;
}) => {
  try {
    const user = await currentUser(request, env);
    if (!user) return json({ error: 'Please sign in.' }, 401);

    const sql = db(env);
    const [earned, paid, items, releases] = await Promise.all([
      sql`SELECT COALESCE(SUM("royaltyCount"), 0)::numeric AS total FROM "Release" WHERE "ownerId" = ${user.id} AND "royaltyEligible" = TRUE`,
      sql`SELECT COALESCE(SUM("amount"), 0)::numeric AS total FROM "Withdrawal" WHERE "userId" = ${user.id} AND "status" IN ('PENDING', 'PROCESSING', 'COMPLETED')`,
      sql`SELECT "id", "amount", "currency", "payoutName", "payoutMethod", "status", "adminNote", "proofAssetKey", "createdAt", "updatedAt" FROM "Withdrawal" WHERE "userId" = ${user.id} ORDER BY "createdAt" DESC`,
      sql`SELECT "id", "title", "primaryArtistName", "type", "status", "royaltyCount", "streamCount", "releaseDate" FROM "Release" WHERE "ownerId" = ${user.id} AND "royaltyEligible" = TRUE ORDER BY "updatedAt" DESC`,
    ]);

    const earnedScaled = toScaled(earned[0]?.total);
    const withdrawnScaled = toScaled(paid[0]?.total);
    const balanceScaled = Math.max(0, earnedScaled - withdrawnScaled);

    return json({
      totalEarned: earnedScaled / SCALE,
      totalWithdrawn: withdrawnScaled / SCALE,
      balance: balanceScaled / SCALE,
      releases,
      withdrawals: items,
    });
  } catch (error) {
    console.error('Royalties GET failed:', error);
    return json({ error: 'Could not load royalties.' }, 500);
  }
};

export const onRequestPost = async ({
  request,
  env,
}: {
  request: Request;
  env: Env;
}) => {
  try {
    const user = await currentUser(request, env);
    if (!user) return json({ error: 'Please sign in.' }, 401);

    const body = (await request.json()) as Record<string, any>;
    const amount = Number(body.amount);
    const payoutName = String(body.payoutName || '').trim();
    const payoutMethod = String(body.payoutMethod || '').trim();
    const payoutDetails = String(body.payoutDetails || '').trim();

    let bank: Record<string, unknown> | null = null;
    try {
      bank = JSON.parse(payoutDetails);
    } catch {
      bank = null;
    }

    if (Number.isFinite(amount) && amount < MIN_WITHDRAWAL_AMOUNT) {
      return json({ error: 'The minimum withdrawal amount is $10.00 USD.' }, 400);
    }

    if (
      !Number.isFinite(amount) ||
      amount <= 0 ||
      amount > 1000000 ||
      !payoutName ||
      payoutMethod !== 'Bank transfer' ||
      !bank ||
      typeof bank !== 'object' ||
      !String(bank.accountName || '').trim() ||
      !String(bank.bankName || '').trim() ||
      !String(bank.accountNumber || '').trim() ||
      !String(bank.branchCode || '').trim() ||
      !String(bank.country || '').trim() ||
      (bank.swiftCode !== undefined && (typeof bank.swiftCode !== 'string' || bank.swiftCode.length > 50)) ||
      Object.keys(bank).some((key) => !['accountName', 'bankName', 'accountNumber', 'branchCode', 'swiftCode', 'country'].includes(key)) ||
      payoutDetails.length > 2000
    ) {
      return json(
        {
          error:
            'Enter a valid amount and complete bank transfer details. Card numbers and CVVs are not accepted.',
        },
        400
      );
    }

    const sql = db(env);
    const [earned, paid] = await Promise.all([
      sql`SELECT COALESCE(SUM("royaltyCount"), 0)::numeric AS total FROM "Release" WHERE "ownerId" = ${user.id} AND "royaltyEligible" = TRUE`,
      sql`SELECT COALESCE(SUM("amount"), 0)::numeric AS total FROM "Withdrawal" WHERE "userId" = ${user.id} AND "status" IN ('PENDING', 'PROCESSING', 'COMPLETED')`,
    ]);

    const availableScaled = Math.max(
      0,
      toScaled(earned[0]?.total) - toScaled(paid[0]?.total)
    );
    const requestedScaled = toScaled(amount);

    if (requestedScaled <= 0 || requestedScaled > availableScaled) {
      return json(
        {
          error: `Requested amount exceeds your available balance (${(
            availableScaled / SCALE
          ).toFixed(2)}).`,
        },
        400
      );
    }

    const encrypted = await encrypt(env.SESSION_SECRET, payoutDetails);
    const id = crypto.randomUUID();

    await sql`
      INSERT INTO "Withdrawal"
        ("id", "userId", "amount", "currency", "payoutName", "payoutMethod", "payoutDetailsEncrypted", "status", "createdAt", "updatedAt")
      VALUES (
        ${id},
        ${user.id},
        ${requestedScaled / SCALE},
        'USD',
        ${payoutName},
        ${payoutMethod},
        ${encrypted},
        'PENDING',
        NOW(),
        NOW()
      )
    `;

    await sendFppTemplate(env, user.email, 'a794502d-3223-4b45-91fd-7c6636b36546', {
      CLIENT_NAME: displayName(user.name),
      STATUS: 'PENDING',
      AMOUNT: (requestedScaled / SCALE).toFixed(2),
      CURRENCY: 'USD',
      ADMIN_NOTE: 'Your withdrawal request has been received and is awaiting review.',
      APP_URL: env.APP_URL || 'https://fpp.midamapromo.co.za',
    }, `fpp-withdrawal-client:${id}`);

    const admins = await getFppAdminEmails(env);
    if (admins.length) {
      await sendFppTemplate(env, admins, '439fdae5-4c24-4618-8936-12cb9fd74d85', {
        CLIENT_NAME: displayName(user.name),
        CLIENT_EMAIL: user.email,
        AMOUNT: (requestedScaled / SCALE).toFixed(2),
        CURRENCY: 'USD',
        PAYOUT_NAME: payoutName,
        PAYOUT_METHOD: payoutMethod,
        APP_URL: env.APP_URL || 'https://fpp.midamapromo.co.za',
      }, `fpp-withdrawal-admin:${id}`);
    }
    return json({ ok: true, id, status: 'PENDING' }, 201);
  } catch (error) {
    console.error('Royalty withdrawal POST failed:', error);
    return json({ error: 'Could not submit withdrawal request.' }, 500);
  }
};
