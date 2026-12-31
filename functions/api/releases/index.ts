import { currentUser, db, json, type Env } from '../../_lib/auth';

const workTypes = ['ORIGINAL','COVER','AI_ASSISTED','FULLY_AI_GENERATED'];
const releaseTypes = ['SINGLE','EP','ALBUM'];

export const onRequestGet = async ({ request, env }: { request: Request; env: Env }) => {
  try {
    const user = await currentUser(request, env);
    if (!user) return json({ error: 'Please sign in.' }, 401);
    const sql = db(env);
    const rows = await sql`SELECT r."id", r."title", COALESCE((SELECT STRING_AGG(DISTINCT a."name", ', ') FROM "TrackArtist" ta JOIN "Artist" a ON a."id"=ta."artistId" JOIN "Track" tx ON tx."id"=ta."trackId" WHERE tx."releaseId"=r."id" AND ta."role"='PRIMARY'),r."primaryArtistName") AS "primaryArtistName", r."type", r."status", EXISTS (SELECT 1 FROM "TakedownRequest" td WHERE td."releaseId"=r."id") AS "hasTakedown", r."releaseDate", r."genre", r."correctionReason", r."rejectionReason", r."catalogueNumber", r."smartlinkUrl", r."presaveUrl", r."royaltyCount", r."streamCount", r."createdAt", COUNT(t."id")::int AS "trackCount" FROM "Release" r LEFT JOIN "Track" t ON t."releaseId"=r."id" WHERE r."ownerId"=${user.id} GROUP BY r."id" ORDER BY r."createdAt" DESC`;
    return json({ releases: rows });
  } catch (e) { console.error(e); return json({ error: 'Could not load releases.' }, 500); }
};

export const onRequestPost = async ({ request, env }: { request: Request; env: Env }) => {
  const user = await currentUser(request, env);
  if (!user) return json({ error: 'Please sign in.' }, 401);
  let b: any;
  try { b = await request.json(); } catch { return json({ error: 'Invalid request.' }, 400); }
  if (typeof b.title !== 'string' || !b.title.trim() || !releaseTypes.includes(b.type) || !Array.isArray(b.tracks) || b.tracks.length < 1 || b.tracks.length > 40) return json({ error: 'Enter a release title, type and between 1 and 40 tracks.' }, 400);
  if (b.type === 'SINGLE' && b.tracks.length !== 1) return json({ error: 'A Single must contain exactly one track.' }, 400);
  if (!b.saveAsDraft && (typeof b.releaseDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(b.releaseDate))) return json({ error: 'Choose a valid release date.' }, 400);
  const southAfricaToday = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Johannesburg' }).format(new Date());
  const minDate = new Date(`${southAfricaToday}T00:00:00.000Z`); minDate.setUTCDate(minDate.getUTCDate() + 2);
  if (!b.saveAsDraft && b.releaseDate < minDate.toISOString().slice(0, 10)) return json({ error: 'Release dates must be at least two days from today.' }, 400);
  if (!b.saveAsDraft && b.rightsConfirmed !== true) return json({ error: 'Confirm that you own or have permission to distribute this release.' }, 400);
  if (!b.saveAsDraft && b.youtubeContentId && b.youtubeExclusiveRights !== true) return json({ error: 'YouTube Content ID requires confirmation of 100% exclusive rights.' }, 400);
  if (!b.saveAsDraft && (!Array.isArray(b.stores) || (!b.stores.includes('ALL_STORES') && !String(b.storeNotes || '').trim()))) return json({ error: 'Specify the stores you want when All Stores is switched off.' }, 400);
  if (!b.saveAsDraft && !(Array.isArray(b.territories) && b.territories.includes('WORLDWIDE')) && !(b.territories && typeof b.territories === 'object' && String(b.territories.notes || '').trim())) return json({ error: 'Specify the territories when Worldwide is switched off.' }, 400);
  if (b.upc && !/^\d{12,13}$/.test(String(b.upc))) return json({ error: 'UPC/EAN must contain 12 or 13 digits.' }, 400);
  if (b.tracks.some((t: any) => typeof t.title !== 'string' || !t.title.trim() || !workTypes.includes(t.workType || 'ORIGINAL'))) return json({ error: 'Every track needs a title and valid work type.' }, 400);


  const sql = db(env); const releaseId = crypto.randomUUID(); const catalogueNumber = `FPP-${new Date().getFullYear()}-${crypto.randomUUID().replaceAll('-','').slice(0,8).toUpperCase()}`;
  try {
    const explicitPrimary: string[] = Array.isArray(b.primaryArtistIds)
      ? Array.from(new Set<string>(b.primaryArtistIds.map((v: unknown) => String(v)).filter(Boolean)))
      : [];
    const trackPrimaryCollected: string[] = b.tracks.flatMap((t: any) =>
      Array.isArray(t.primaryArtistIds) ? t.primaryArtistIds.map((v: unknown) => String(v)).filter(Boolean) : []
    );
    const primaryIds: string[] = Array.from(new Set<string>([...explicitPrimary, ...trackPrimaryCollected]));
    if (primaryIds.length) {
      const owned = await sql`SELECT "id" FROM "Artist" WHERE "ownerId"=${user.id} AND "id" = ANY(${primaryIds}::text[])`;
      if (owned.length !== primaryIds.length) return json({ error: 'One or more selected primary artists are invalid.' }, 400);
    }
    await sql`INSERT INTO "Release" ("id","ownerId","title","primaryArtistName","type","status","catalogueNumber","upc","releaseDate","genre","lyricsLanguage","instrumental","label","copyrightYear","copyrightHolder","phonogramYear","phonogramHolder","storeSelection","territories","storeNotes","youtubeContentId","metaRightsManager","soundcloudMonetization","versionLine","licenseType","itunesAlbumPricing","itunesTrackPricing","rightsConfirmedAt","youtubeExclusiveRightsConfirmedAt","createdAt","updatedAt") VALUES (${releaseId},${user.id},${b.title.trim()},${String(b.primaryArtistName || '').trim() || null},${b.type},'DRAFT',${catalogueNumber},${b.upc || null},${b.releaseDate || null},${b.genre || null},${b.lyricsLanguage || null},${!!b.instrumental},${b.label || 'Mid-Ama Promo'},${b.copyrightYear ? Number(b.copyrightYear) : null},${b.copyrightHolder || b.label || 'Mid-Ama Promo'},${b.phonogramYear ? Number(b.phonogramYear) : null},${b.phonogramHolder || b.label || 'Mid-Ama Promo'},${JSON.stringify(Array.isArray(b.stores) ? b.stores : ['ALL_STORES'])}::jsonb,${JSON.stringify(b.territories ?? ['WORLDWIDE'])}::jsonb,${b.storeNotes || null},${!!b.youtubeContentId},${!!b.metaRightsManager},${!!b.soundcloudMonetization},${b.versionLine || null},${b.licenseType === 'CREATIVE_COMMONS' ? 'CREATIVE_COMMONS' : 'COPYRIGHT'},${b.itunesAlbumPricing || 'Digital 45 ($1.99)'},${b.itunesTrackPricing || 'Front ($1.29)'},CASE WHEN ${b.rightsConfirmed===true} THEN NOW() ELSE NULL END,CASE WHEN ${!!b.youtubeContentId && b.youtubeExclusiveRights===true} THEN NOW() ELSE NULL END,NOW(),NOW())`;
    // Persist the release-level artist selections as well as the display name.
    for (const artistId of primaryIds) {
      await sql`INSERT INTO "_PrimaryArtists" ("A","B") VALUES (${artistId},${releaseId}) ON CONFLICT DO NOTHING`;
    }
    const created = [];
    for (let i=0;i<b.tracks.length;i++) {
      const t=b.tracks[i]; const trackId=crypto.randomUUID();
      const tiktokMs = Number.isInteger(t.tiktokStartMs) && t.tiktokStartMs >= 0 ? t.tiktokStartMs : null;
      await sql`INSERT INTO "Track" ("id","releaseId","title","trackNumber","explicit","workType","instrumental","isrc","iswc","lyrics","tiktokStartMs","trackPricing","createdAt","updatedAt") VALUES (${trackId},${releaseId},${t.title.trim()},${i+1},${!!t.explicit},${t.workType || 'ORIGINAL'},${!!t.instrumental},${t.isrc || null},${t.iswc || null},${t.instrumental ? null : (t.lyrics || null)},${tiktokMs},${b.itunesTrackPricing || 'Front ($1.29)'},NOW(),NOW())`;
      const trackPrimary: string[] = Array.isArray(t.primaryArtistIds) ? Array.from(new Set<string>((t.primaryArtistIds as unknown[]).map((value: unknown) => String(value)))) : primaryIds;
      const featured: string[] = Array.isArray(t.featuredArtistIds) ? Array.from(new Set<string>((t.featuredArtistIds as unknown[]).map((value: unknown) => String(value)))) : [];
      const artistIds = [...new Set([...trackPrimary, ...featured])];
      if (artistIds.length) {
        const owned = await sql`SELECT "id" FROM "Artist" WHERE "ownerId"=${user.id} AND "id" = ANY(${artistIds}::text[])`;
        if (owned.length !== artistIds.length) throw new Error('A selected track artist is not owned by this account.');
        for (const artistId of trackPrimary) await sql`INSERT INTO "TrackArtist" ("trackId","artistId","role") VALUES (${trackId},${artistId},'PRIMARY') ON CONFLICT DO NOTHING`;
        for (const artistId of featured) await sql`INSERT INTO "TrackArtist" ("trackId","artistId","role") VALUES (${trackId},${artistId},'FEATURED') ON CONFLICT DO NOTHING`;
      }
      if (Array.isArray(t.credits)) for (const c of t.credits) {
        const role=String(c.role || '').toUpperCase();
        if (!['COMPOSER','PRODUCER','LYRICIST','PERFORMER'].includes(role)) continue;
        if (role === 'LYRICIST' && t.instrumental) continue;
        if (typeof c.firstName === 'string' && c.firstName.trim() && typeof c.lastName === 'string' && c.lastName.trim()) await sql`INSERT INTO "TrackCredit" ("id","trackId","role","firstName","lastName","instrument") VALUES (${crypto.randomUUID()},${trackId},${role},${c.firstName.trim().slice(0,100)},${c.lastName.trim().slice(0,100)},${String(c.instrument||'').trim().slice(0,100)||null})`;
      }
      created.push({ id: trackId, title: t.title.trim(), trackNumber: i+1 });
    }
    return json({ ok: true, releaseId, tracks: created }, 201);
  } catch (e) {
    console.error('Release creation failed', e);
    try { await sql`DELETE FROM "Release" WHERE "id"=${releaseId} AND "ownerId"=${user.id}`; } catch {}
    return json({ error: 'Could not create the release. Check the release information and try again.' }, 500);
  }
};
