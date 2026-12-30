import { neon } from '@neondatabase/serverless';
import 'dotenv/config';

const sql = neon(process.env.DATABASE_URL);

const releases = await sql`
  SELECT COUNT(*)::int AS total
  FROM "Release"
  WHERE "type"::text = 'VIDEO'
`;

const assets = await sql`
  SELECT COUNT(*)::int AS total
  FROM "Asset"
  WHERE "kind"::text = 'VIDEO'
`;

console.log('Video releases:', releases[0].total);
console.log('Video assets:', assets[0].total);
