import { writeFile } from 'node:fs/promises';

const API = 'https://api.resend.com';
const key = process.env.RESEND_API_KEY;
const from = process.env.EMAIL_FROM;
if (!key || !from) {
  console.error('Set RESEND_API_KEY and EMAIL_FROM in this PowerShell session first. No values are stored in this project.');
  process.exit(1);
}

const base = (preheader, heading, body, cta = 'Open FPP') => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark"></head>
<body style="margin:0;padding:0;background:#070a10;font-family:Arial,Helvetica,sans-serif;color:#f4f6fa">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${preheader}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#070a10;padding:32px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:620px;background:#111827;border:1px solid #293449;border-radius:18px;overflow:hidden">
<tr><td style="padding:28px 34px 20px;border-bottom:1px solid #293449">
<div style="font-size:13px;letter-spacing:3px;font-weight:700;color:#b8d0f2">FPP <span style="color:#8e9bb0;font-weight:400;letter-spacing:1px">/ MID-AMA PROMO</span></div>
</td></tr>
<tr><td style="padding:34px">
<div style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#9aa6b8;margin-bottom:12px">Further Processing Project</div>
<h1 style="font-size:26px;line-height:1.25;margin:0 0 20px;color:#f4f6fa">${heading}</h1>
<div style="font-size:15px;line-height:1.75;color:#c5cfdd">${body}</div>
<div style="margin-top:30px"><a href="{{APP_URL}}" style="display:inline-block;background:#b8d0f2;color:#07101e;text-decoration:none;font-weight:700;font-size:14px;padding:13px 20px;border-radius:9px">${cta}</a></div>
</td></tr>
<tr><td style="padding:20px 34px;border-top:1px solid #293449;color:#8390a4;font-size:12px;line-height:1.6">This is an automated notification from FPP, operated by Mid-Ama Promo.<br>If you need assistance, please contact Mid-Ama Promo through your usual support channel.</td></tr>
</table>
<div style="max-width:620px;padding:16px 8px;color:#647187;font-size:11px;text-align:center">© Mid-Ama Promo · Further Processing Project</div>
</td></tr></table></body></html>`;

const defs = [
  {
    name: 'FPP — Verification Code', alias: 'fpp-verification-code',
    subject: '{{PURPOSE}} — Your FPP verification code',
    vars: ['CLIENT_NAME','CODE','EXPIRY_MINUTES','PURPOSE','APP_URL'],
    heading: 'Verify your account',
    body: `<p>Hello {{CLIENT_NAME}},</p><p>Use the verification code below to {{PURPOSE}}.</p><div style="margin:24px 0;padding:18px;text-align:center;background:#0b1220;border:1px solid #34445e;border-radius:12px"><span style="font-size:32px;letter-spacing:9px;font-weight:700;color:#f4f6fa">{{CODE}}</span></div><p>This code expires in {{EXPIRY_MINUTES}} minutes. If you did not request it, you can safely ignore this email.</p>`,
    text: 'Hello {{CLIENT_NAME}}, your FPP verification code is {{CODE}}. It expires in {{EXPIRY_MINUTES}} minutes. If you did not request it, ignore this email.'
  },
  {
    name: 'FPP — Client Welcome', alias: 'fpp-client-welcome',
    subject: 'Your FPP workspace is ready',
    vars: ['CLIENT_NAME','CLIENT_EMAIL','APP_URL'],
    heading: 'Welcome to FPP',
    body: `<p>Hello {{CLIENT_NAME}},</p><p>Your Further Processing Project workspace has been created by Mid-Ama Promo.</p><p>You can sign in using <strong style="color:#f4f6fa">{{CLIENT_EMAIL}}</strong> and a one-time verification code. From your workspace, you can follow release progress and submit audio releases.</p>`,
    text: 'Hello {{CLIENT_NAME}}, your FPP workspace has been created. Sign in using {{CLIENT_EMAIL}} and a one-time verification code at {{APP_URL}}.'
  },
  {
    name: 'FPP — Release Submitted', alias: 'fpp-release-submitted',
    subject: 'FPP received your release: {{RELEASE_TITLE}}',
    vars: ['CLIENT_NAME','RELEASE_TITLE','RELEASE_TYPE','APP_URL'],
    heading: 'Your release has been submitted',
    body: `<p>Hello {{CLIENT_NAME}},</p><p>We have received <strong style="color:#f4f6fa">{{RELEASE_TITLE}}</strong> ({{RELEASE_TYPE}}).</p><p>Your release is now awaiting review. You can sign in to FPP to follow its progress.</p>`,
    text: 'Hello {{CLIENT_NAME}}, your release {{RELEASE_TITLE}} ({{RELEASE_TYPE}}) has been submitted and is awaiting review. Track it at {{APP_URL}}.'
  },
  {
    name: 'FPP — Release Status Update', alias: 'fpp-release-status',
    subject: 'FPP release update: {{RELEASE_TITLE}}',
    vars: ['CLIENT_NAME','RELEASE_TITLE','RELEASE_STATUS','STATUS_MESSAGE','REASON','RESOURCE_LINK_LABEL','RESOURCE_LINK_URL','APP_URL'],
    heading: 'Release status update',
    body: `<p>Hello {{CLIENT_NAME}},</p><p>The status of <strong style="color:#f4f6fa">{{RELEASE_TITLE}}</strong> has been updated.</p><div style="margin:20px 0;padding:16px;background:#0b1220;border:1px solid #34445e;border-radius:10px"><div style="font-size:11px;color:#9aa6b8;letter-spacing:1.5px;text-transform:uppercase">Current status</div><div style="margin-top:6px;color:#b8d0f2;font-size:18px;font-weight:700">{{RELEASE_STATUS}}</div></div><p>{{STATUS_MESSAGE}}</p><p><strong style="color:#f4f6fa">Additional information:</strong><br>{{REASON}}</p><p><a href="{{RESOURCE_LINK_URL}}" style="color:#b8d0f2">{{RESOURCE_LINK_LABEL}}</a></p>`,
    text: 'Hello {{CLIENT_NAME}}, {{RELEASE_TITLE}} is now {{RELEASE_STATUS}}. {{STATUS_MESSAGE}} Additional information: {{REASON}}. {{RESOURCE_LINK_LABEL}}: {{RESOURCE_LINK_URL}}'
  },
  {
    name: 'FPP — Takedown Request Alert (Admin)', alias: 'fpp-takedown-admin',
    subject: 'FPP action required: takedown requested — {{RELEASE_TITLE}}',
    vars: ['CLIENT_NAME','CLIENT_EMAIL','RELEASE_TITLE','REASON','APP_URL'],
    heading: 'Takedown request received',
    body: `<p>A client has requested a takedown.</p><p><strong style="color:#f4f6fa">Release:</strong> {{RELEASE_TITLE}}<br><strong style="color:#f4f6fa">Client:</strong> {{CLIENT_NAME}} ({{CLIENT_EMAIL}})</p><p><strong style="color:#f4f6fa">Reason provided:</strong><br>{{REASON}}</p><p>Please review the request in the FPP admin workspace.</p>`,
    text: 'Takedown requested for {{RELEASE_TITLE}} by {{CLIENT_NAME}} ({{CLIENT_EMAIL}}). Reason: {{REASON}}. Review in FPP: {{APP_URL}}',
    cta: 'Open Admin Workspace'
  },
  {
    name: 'FPP — OAC Request Alert (Admin)', alias: 'fpp-oac-admin',
    subject: 'FPP action required: YouTube OAC request from {{CLIENT_NAME}}',
    vars: ['CLIENT_NAME','CLIENT_EMAIL','MAIN_CHANNEL_URL','FOLLOWER_COUNT','TOPIC_CHANNEL_COUNT','APP_URL'],
    heading: 'YouTube OAC request received',
    body: `<p>A client has submitted a YouTube Official Artist Channel request.</p><p><strong style="color:#f4f6fa">Client:</strong> {{CLIENT_NAME}} ({{CLIENT_EMAIL}})<br><strong style="color:#f4f6fa">Main channel:</strong> <a href="{{MAIN_CHANNEL_URL}}" style="color:#b8d0f2">{{MAIN_CHANNEL_URL}}</a><br><strong style="color:#f4f6fa">Subscribers reported:</strong> {{FOLLOWER_COUNT}}<br><strong style="color:#f4f6fa">Topic channels:</strong> {{TOPIC_CHANNEL_COUNT}}</p><p>Please review the request in FPP.</p>`,
    text: 'OAC request from {{CLIENT_NAME}} ({{CLIENT_EMAIL}}). Main channel: {{MAIN_CHANNEL_URL}}. Subscribers: {{FOLLOWER_COUNT}}. Topic channels: {{TOPIC_CHANNEL_COUNT}}. Review: {{APP_URL}}',
    cta: 'Open Admin Workspace'
  },
  {
    name: 'FPP — OAC Status Update', alias: 'fpp-oac-status',
    subject: 'FPP update: your YouTube OAC request',
    vars: ['CLIENT_NAME','STATUS','STATUS_MESSAGE','ADMIN_NOTE','APP_URL'],
    heading: 'Your OAC request has been updated',
    body: `<p>Hello {{CLIENT_NAME}},</p><p>Your YouTube Official Artist Channel request is now <strong style="color:#b8d0f2">{{STATUS}}</strong>.</p><p>{{STATUS_MESSAGE}}</p><p><strong style="color:#f4f6fa">Note from Mid-Ama Promo:</strong><br>{{ADMIN_NOTE}}</p>`,
    text: 'Hello {{CLIENT_NAME}}, your OAC request is now {{STATUS}}. {{STATUS_MESSAGE}} Note: {{ADMIN_NOTE}}. Open FPP: {{APP_URL}}'
  },
  {
    name: 'FPP — Withdrawal Request Alert (Admin)', alias: 'fpp-withdrawal-admin',
    subject: 'FPP action required: withdrawal request received',
    vars: ['CLIENT_NAME','CLIENT_EMAIL','AMOUNT','CURRENCY','PAYOUT_NAME','PAYOUT_METHOD','APP_URL'],
    heading: 'Withdrawal request received',
    body: `<p>A client has submitted a withdrawal request.</p><p><strong style="color:#f4f6fa">Client:</strong> {{CLIENT_NAME}} ({{CLIENT_EMAIL}})<br><strong style="color:#f4f6fa">Amount:</strong> {{CURRENCY}} {{AMOUNT}}<br><strong style="color:#f4f6fa">Payout name:</strong> {{PAYOUT_NAME}}<br><strong style="color:#f4f6fa">Method:</strong> {{PAYOUT_METHOD}}</p><p>For security, bank account details are not included in email. View the encrypted payout information inside the authenticated FPP admin workspace.</p>`,
    text: 'Withdrawal request from {{CLIENT_NAME}} ({{CLIENT_EMAIL}}): {{CURRENCY}} {{AMOUNT}}. Payout name: {{PAYOUT_NAME}}. Method: {{PAYOUT_METHOD}}. Bank details are not included in email. Review securely in FPP: {{APP_URL}}',
    cta: 'Open Admin Workspace'
  },
  {
    name: 'FPP — Withdrawal Status Update', alias: 'fpp-withdrawal-status',
    subject: 'FPP update: your withdrawal request',
    vars: ['CLIENT_NAME','STATUS','AMOUNT','CURRENCY','ADMIN_NOTE','APP_URL'],
    heading: 'Your withdrawal request has been updated',
    body: `<p>Hello {{CLIENT_NAME}},</p><p>Your withdrawal request for <strong style="color:#f4f6fa">{{CURRENCY}} {{AMOUNT}}</strong> is now <strong style="color:#b8d0f2">{{STATUS}}</strong>.</p><p>{{ADMIN_NOTE}}</p><p>You can view the latest details in your FPP workspace.</p>`,
    text: 'Hello {{CLIENT_NAME}}, your withdrawal request for {{CURRENCY}} {{AMOUNT}} is now {{STATUS}}. {{ADMIN_NOTE}} View FPP: {{APP_URL}}'
  }
];

const variables = (keys) => keys.map((key) => ({ key, type: 'string' }));
async function request(path, method = 'GET', body) {
  const response = await fetch(`${API}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
      'User-Agent': 'FPP-Template-Setup/1.0',
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`${method} ${path} failed (${response.status}): ${JSON.stringify(data)}`);
  return data;
}

const existing = await request('/templates?limit=100');
const byAlias = new Map((existing.data || []).map((item) => [item.alias, item]));
const results = [];

for (const item of defs) {
  const html = base(
    `${item.name} — FPP / Mid-Ama Promo`,
    item.heading,
    item.body,
    item.cta || 'Open FPP',
  );
  const payload = {
    name: item.name,
    alias: item.alias,
    from,
    subject: item.subject,
    html,
    text: `${item.text}\n\nFPP: {{APP_URL}}\nMid-Ama Promo`,
    variables: variables([...item.vars, ...(item.vars.includes('APP_URL') ? [] : ['APP_URL'])]),
  };
  const old = byAlias.get(item.alias);
  let result;
  if (old) {
    result = await request(`/templates/${old.id}`, 'PATCH', payload);
    result.id = old.id;
    result.object = 'template';
    console.log(`Updated ${item.alias}`);
  } else {
    result = await request('/templates', 'POST', payload);
    console.log(`Created ${item.alias}`);
  }
  await request(`/templates/${result.id}/publish`, 'POST', {});
  results.push({ name: item.name, alias: item.alias, id: result.id, status: 'published' });
}

await writeFile(new URL('../resend-template-ids.json', import.meta.url), JSON.stringify(results, null, 2));
console.log('\nAll FPP templates are published. IDs saved to resend-template-ids.json');
console.table(results);
