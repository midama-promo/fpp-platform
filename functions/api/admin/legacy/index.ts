import { currentUser, db, json, type Env } from '../../../_lib/auth';
const types = ['SINGLE', 'EP', 'ALBUM'];
const workTypes = ['ORIGINAL', 'COVER', 'AI_ASSISTED', 'FULLY_AI_GENERATED'];
export const onRequestPost = async ({ request, env }: { request: Request; env: Env }) => {
  try {
    const admin = await currentUser(request, env);
    if (!admin) return json({ error: 'Please sign in.' }, 401);
    if (admin.role !== 'ADMIN') return json({ error: 'Administrator access required.' }, 403);
    const body = await request.json() as any;
    const clientId = String(body.clientId || '');
    const title = String(body.title || '').trim();
    const artistName = String(body.primaryArtistName || '').trim();
    const type = String(body.type || 'SINGLE');
    const tracks = Array.isArray(body.tracks) ? body.tracks : [];
    if (!clientId || !title || !artistName || !types.includes(type) || !tracks.length || tracks.length > 40) return json({ error: 'Select a client and enter the release title, primary artist, release type and tracks.' }, 400);
    if (type === 'SINGLE' && tracks.length !== 1) return json({ error: 'A Single must contain exactly one track.' }, 400);
    if (body.upc && !/^\d{12,13}$/.test(String(body.upc))) return json({ error: 'UPC/EAN must contain 12 or 13 digits.' }, 400);
    const royalties = Number(body.royaltyCount || 0); const streams = Number(body.streamCount || 0);
    if (!Number.isFinite(royalties) || royalties < 0 || !Number.isSafeInteger(streams) || streams < 0) return json({ error: 'Royalty and stream values must be zero or greater.' }, 400);
    if (body.allStores === false && !String(body.storeNotes || '').trim()) return json({ error: 'List requested stores or enable All Stores.' }, 400);
    if (body.worldwide === false && !String(body.territoryNotes || '').trim()) return json({ error: 'List requested territories or enable Worldwide.' }, 400);
    if (tracks.some((track: any) => !String(track.title || '').trim() || !workTypes.includes(String(track.workType || 'ORIGINAL')))) return json({ error: 'Every track needs a title and valid work type.' }, 400);
    const sql = db(env);
    const clients = await sql`SELECT "id" FROM "User" WHERE "id"=${clientId} AND "role"='CLIENT' LIMIT 1`;
    if (!clients.length) return json({ error: 'Selected client was not found.' }, 404);
    const validProfile = (value: unknown) => !value || (typeof value === 'string' && /^https:\/\//i.test(value) && value.length < 500);
    if (!validProfile(body.spotifyUrl) || !validProfile(body.appleMusicUrl)) return json({ error: 'Artist profile links must be valid HTTPS URLs.' }, 400);
    if (body.rightsConfirmed !== true) return json({ error: 'Confirm that the client owns or has permission to distribute this legacy release.' }, 400);
    if (body.youtubeContentId && body.youtubeExclusiveRights !== true) return json({ error: 'YouTube Content ID requires confirmation of 100% exclusive rights.' }, 400);
    const existingArtist = await sql`SELECT "id" FROM "Artist" WHERE "ownerId"=${clientId} AND LOWER("name")=LOWER(${artistName}) LIMIT 1`;
    const artistId = existingArtist.length ? String(existingArtist[0].id) : crypto.randomUUID();
    if (!existingArtist.length) await sql`INSERT INTO "Artist" ("id","ownerId","name","spotifyUrl","appleMusicUrl","profileRequest","profileRequestStatus","createdAt") VALUES (${artistId},${clientId},${artistName},${body.spotifyUrl || null},${body.appleMusicUrl || null},${!!body.profileRequest},${body.profileRequest ? 'SUBMITTED' : null},NOW())`;
    else if (body.profileRequest) await sql`UPDATE "Artist" SET "profileRequest"=TRUE,"profileRequestStatus"='SUBMITTED' WHERE "id"=${artistId}`;
    const releaseId = crypto.randomUUID(); const catalogueNumber=`FPP-${new Date().getFullYear()}-${crypto.randomUUID().replaceAll('-','').slice(0,8).toUpperCase()}`;
    await sql`INSERT INTO "Release" ("id","ownerId","title","primaryArtistName","type","status","catalogueNumber","upc","releaseDate","genre","lyricsLanguage","instrumental","label","copyrightYear","copyrightHolder","phonogramYear","phonogramHolder","storeSelection","storeNotes","territories","youtubeContentId","metaRightsManager","soundcloudMonetization","versionLine","licenseType","itunesAlbumPricing","itunesTrackPricing","presaveUrl","royaltyCount","streamCount","isLegacyCatalogue","rightsConfirmedAt","youtubeExclusiveRightsConfirmedAt","createdAt","updatedAt") VALUES (${releaseId},${clientId},${title},${artistName},${type},'DRAFT',${catalogueNumber},${body.upc || null},${body.releaseDate || null},${body.genre || null},${body.lyricsLanguage || null},${tracks.every((track: any) => !!track.instrumental)},${body.label || 'Mid-Ama Promo'},${body.copyrightYear ? Number(body.copyrightYear) : null},${body.copyrightHolder || artistName},${body.phonogramYear ? Number(body.phonogramYear) : null},${body.phonogramHolder || artistName},${JSON.stringify(body.allStores === false ? [] : ['ALL_STORES'])}::jsonb,${body.allStores === false ? (body.storeNotes || null) : null},${JSON.stringify(body.worldwide === false ? { mode: 'CUSTOM', notes: body.territoryNotes || '' } : ['WORLDWIDE'])}::jsonb,${!!body.youtubeContentId},${!!body.metaRightsManager},${!!body.soundcloudMonetization},${body.versionLine || null},${body.licenseType === 'CREATIVE_COMMONS' ? 'CREATIVE_COMMONS' : 'COPYRIGHT'},${body.itunesAlbumPricing || 'Digital 45 ($1.99)'},${body.itunesTrackPricing || 'Front ($1.29)'},${body.presaveUrl || null},${Number(body.royaltyCount || 0)},${Number(body.streamCount || 0)},TRUE,NOW(),CASE WHEN ${!!body.youtubeContentId} THEN NOW() ELSE NULL END,NOW(),NOW())`;
    await sql`INSERT INTO "_PrimaryArtists" ("A","B") VALUES (${artistId},${releaseId}) ON CONFLICT DO NOTHING`;
    const createdTracks = [];
    for (let i = 0; i < tracks.length; i++) {
      const track = tracks[i];
      const trackId = crypto.randomUUID();
      const instrumental = !!track.instrumental;
      await sql`INSERT INTO "Track" ("id","releaseId","title","trackNumber","explicit","workType","instrumental","isrc","iswc","lyrics","tiktokStartMs","trackPricing","createdAt","updatedAt") VALUES (${trackId},${releaseId},${String(track.title).trim()},${i + 1},${!!track.explicit},${track.workType || 'ORIGINAL'},${instrumental},${track.isrc || null},${track.iswc || null},${instrumental ? null : (track.lyrics || null)},${Number.isInteger(track.tiktokStartMs) ? track.tiktokStartMs : null},${body.itunesTrackPricing || 'Front ($1.29)'},NOW(),NOW())`;
      const primaryIds: string[] = Array.isArray(track.primaryArtistIds) ? Array.from(new Set<string>(track.primaryArtistIds.map((v: unknown) => String(v)))) : [];
      const featuredIds: string[] = Array.isArray(track.featuredArtistIds) ? Array.from(new Set<string>(track.featuredArtistIds.map((v: unknown) => String(v)))) : [];
      const chosenIds = [...new Set([...primaryIds, ...featuredIds])];
      if (chosenIds.length) {
        const ownedArtists = await sql`SELECT "id" FROM "Artist" WHERE "ownerId"=${clientId} AND "id"=ANY(${chosenIds}::text[])`;
        if (ownedArtists.length !== chosenIds.length) return json({error:'A selected track artist does not belong to the chosen client.'},400);
      }
      const trackPrimaryIds = primaryIds.length ? primaryIds : [artistId];
      for (const selectedId of trackPrimaryIds) await sql`INSERT INTO "TrackArtist" ("trackId","artistId","role") VALUES (${trackId},${selectedId},'PRIMARY') ON CONFLICT DO NOTHING`;
      for (const selectedId of featuredIds) await sql`INSERT INTO "TrackArtist" ("trackId","artistId","role") VALUES (${trackId},${selectedId},'FEATURED') ON CONFLICT DO NOTHING`;
      if (Array.isArray(track.credits)) for (const credit of track.credits) {
        const role = String(credit.role || '').toUpperCase();
        if (!['COMPOSER', 'PRODUCER', 'LYRICIST','PERFORMER'].includes(role) || (instrumental && role === 'LYRICIST')) continue;
        if (String(credit.firstName || '').trim() && String(credit.lastName || '').trim()) await sql`INSERT INTO "TrackCredit" ("id","trackId","role","firstName","lastName","instrument") VALUES (${crypto.randomUUID()},${trackId},${role},${String(credit.firstName).trim().slice(0,100)},${String(credit.lastName).trim().slice(0,100)},${String(credit.instrument || "").trim().slice(0,100) || null})`;
      }
      createdTracks.push({ id: trackId, title: String(track.title).trim() });
    }
    return json({ ok: true, releaseId, tracks: createdTracks }, 201);
  } catch (error) {
    console.error('Legacy catalogue registration failed:', error);
    return json({ error: 'Could not register this legacy release.' }, 500);
  }
};
