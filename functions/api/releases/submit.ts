import { currentUser, db, json, type Env } from '../../_lib/auth';
export const onRequestPost = async ({request,env}:{request:Request;env:Env}) => {
 try {
  const user=await currentUser(request,env); if(!user)return json({error:'Please sign in.'},401);
  const b=await request.json() as {releaseId?:string}; if(!b.releaseId)return json({error:'Release ID is required.'},400);
  const sql=db(env); const r=await sql`SELECT "id","title","status" FROM "Release" WHERE "id"=${b.releaseId} AND "ownerId"=${user.id} LIMIT 1`;
  if(!r.length)return json({error:'Release not found.'},404);
  if(!['DRAFT','CORRECTIONS_REQUIRED'].includes(String(r[0].status)))return json({error:'This release cannot be submitted in its current status.'},409);
  const tracks=await sql`SELECT t."id",t."title",t."instrumental",a."id" AS "verifiedAudioAssetId" FROM "Track" t LEFT JOIN "Asset" a ON a."id"=t."audioAssetId" AND a."releaseId"=t."releaseId" AND a."kind"='AUDIO' WHERE t."releaseId"=${b.releaseId} ORDER BY t."trackNumber"`;
  const art=await sql`SELECT "id" FROM "Asset" WHERE "releaseId"=${b.releaseId} AND "kind"='COVER_ART' LIMIT 1`;
  const missingAudio=tracks.filter((t:any)=>!t.verifiedAudioAssetId).map((t:any)=>String(t.title||'Untitled track'));
  if(!tracks.length)return json({error:'This release has no tracks. Return to the submission form and add at least one track.'},400);
  if(!art.length||missingAudio.length)return json({error:[!art.length?'Cover artwork has not been verified.':'',missingAudio.length?`Audio is missing or unverified for: ${missingAudio.join(', ')}.`:''].filter(Boolean).join(' ')},400);
  const rights=await sql`SELECT "rightsConfirmedAt" FROM "Release" WHERE "id"=${b.releaseId} LIMIT 1`;
  if(!rights[0]?.rightsConfirmedAt)return json({error:'Confirm the release rights declaration before submitting.'},400);
  for(const t of tracks){const primaryArtists=await sql`SELECT COUNT(*)::int AS n FROM "TrackArtist" WHERE "trackId"=${t.id} AND "role"='PRIMARY'`;if(Number(primaryArtists[0]?.n||0)<1)return json({error:`Choose at least one primary artist for ${t.title}.`},400);const credits=await sql`SELECT "role","firstName","lastName" FROM "TrackCredit" WHERE "trackId"=${t.id}`;const complete=(role:string)=>credits.some((c:any)=>c.role===role&&String(c.firstName||'').trim()&&String(c.lastName||'').trim());if(!complete('COMPOSER')||!complete('PRODUCER')||!complete('PERFORMER')||(!t.instrumental&&!complete('LYRICIST')))return json({error:`Track ${t.title} needs composer, producer and performer credits${t.instrumental?'':', plus a lyricist credit'}.`},400);}
  await sql`UPDATE "Release" SET "status"='SUBMITTED',"correctionReason"=NULL,"correctionFields"=NULL,"updatedAt"=NOW() WHERE "id"=${b.releaseId}`;
  try { await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:`Bearer ${env.RESEND_API_KEY}`,'Content-Type':'application/json'},body:JSON.stringify({from:env.EMAIL_FROM,to:[user.email],subject:`FPP received: ${r[0].title}`,text:`Your release "${r[0].title}" has been submitted successfully and is awaiting review. Sign in at ${env.APP_URL || 'https://fpp-platform.pages.dev'} to track its status.`})}); } catch(e){console.error('Submission email failed',e);}
  return json({ok:true,status:'SUBMITTED'});
 }catch(e){console.error(e);return json({error:'Could not submit this release.'},500);}
};
