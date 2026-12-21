const {careerJob,getCareer}=require('../lib/career-source.js');
// Server-side import adapter for an authorized/licensed job-data endpoint.
// It never sends student data or Supabase credentials to the provider.
const DEFAULT_SUPABASE_URL='https://eyfvjclwqtkjclxmsvhh.supabase.co';
// Same public anon key already served in app.js; not a service-role credential.
const DEFAULT_SUPABASE_PUBLIC_KEY='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImV5ZnZqY2x3cXRramNseG1zdmhoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTIxMjU5MzksImV4cCI6MjEwNzcwMTkzOX0._tct5s95gNwn_U59VP1uY5l8qVm1y7NmV8h747Wczxo';
function linkedinJob(value){
 try{
  const u=new URL(String(value||'').trim());
  if(u.protocol!=='https:'||u.username||u.password||u.port||!/(^|\.)linkedin\.com$/i.test(u.hostname))return null;
  const m=u.pathname.match(/^\/jobs\/view\/(?:[a-z0-9-]*-)?([0-9]{6,20})\/?$/i);
  return m?{id:m[1],url:'https://www.linkedin.com/jobs/view/'+m[1]+'/'}:null;
 }catch{return null;}
}
const text=(v,max)=>typeof v==='string'?v.trim().slice(0,max):'';
function httpsUrl(v){try{const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port?u.href:'';}catch{return '';}}
function normalizeDetails(raw,job){
 if(!raw||String(raw.linkedin_job_id)!==job.id)throw new Error('Provider returned a different job.');
 const title=text(raw.title,200),company=text(raw.company,200),job_description=text(raw.job_description,20000);
 if(!title||!company||!job_description)throw new Error('Provider did not return the company, title and job description.');
 // Provider contract is plain text, not HTML; renderers escape all fields.
 const posted=text(raw.posted_at,10);
 const posted_at=/^\d{4}-\d{2}-\d{2}$/.test(posted)&&!isNaN(Date.parse(posted))&&new Date(posted).toISOString().slice(0,10)===posted?posted:null;
 return {linkedin_job_id:job.id, title,company,job_description,logo_url:httpsUrl(raw.logo_url)||null,
  location:text(raw.location,200)||null,duration:text(raw.duration,100)||null,
  pay_type:['Paid','Stipend','Unpaid'].includes(raw.pay_type)?raw.pay_type:'Not specified',
  work_mode:['Remote','Hybrid','On-site'].includes(raw.work_mode)?raw.work_mode:null,
  stipend:text(raw.stipend,150)||null,posted_at};
}
// JobsPipe's documented ID lookup uses the posting's own source ID. Match
// the returned LinkedIn source URL as well so cross-source dedupe never imports
// a similar or unrelated job. Ignore recruiter/individual metadata.
function normalizeJobsPipe(payload,job){
 if(!Array.isArray(payload?.data))throw new Error('Invalid source response.');
 const exact=payload.data.find(row=>row&&String(row.id)===job.id&&
  [row.source_url,row.url,...(Array.isArray(row.sources)?row.sources.filter(s=>s?.provider==='linkedin').map(s=>s.url):[])].some(url=>linkedinJob(url)?.id===job.id));
 if(!exact||exact.status!=='active')return null;
 if(typeof exact.description!=='string'||!exact.description.trim())throw new Error('Description missing.');
 // Do not silently discard long descriptions or guess a stipend/work mode.
 if(exact.description.trim().length>20000)throw new Error('Description exceeds listing limit.');
 const salary=typeof exact.salary_string==='string'?exact.salary_string:'';
 const mode=exact.hybrid===true?'Hybrid':exact.remote===true?'Remote':null;
 return normalizeDetails({linkedin_job_id:job.id,title:exact.job_title,company:exact.company,
  job_description:exact.description,logo_url:exact.company_object?.logo,
  location:exact.location||exact.long_location,work_mode:mode,
  stipend:salary,pay_type:salary?'Paid':'Not specified',
  posted_at:typeof exact.date_posted==='string'?exact.date_posted.slice(0,10):null},job);
}
const config=()=>({supabaseUrl:process.env.SUPABASE_URL||DEFAULT_SUPABASE_URL,
 // A publishable key is sufficient; never use the service-role key to check a user.
 supabaseKey:process.env.SUPABASE_ANON_KEY||process.env.SUPABASE_PUBLISHABLE_KEY||((!process.env.SUPABASE_URL||process.env.SUPABASE_URL.replace(/\/$/,'')===DEFAULT_SUPABASE_URL)?DEFAULT_SUPABASE_PUBLIC_KEY:undefined),
 providerUrl:process.env.LINKEDIN_JOB_DATA_URL,providerKey:process.env.LINKEDIN_JOB_DATA_TOKEN,jobsPipeKey:process.env.JOBSPIPE_API_KEY});
const reply=(statusCode,payload)=>({statusCode,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'},body:JSON.stringify(payload)});
async function handle(event,cfg=config(),request=fetch){
 if(event.httpMethod!=='POST')return reply(405,{error:'Use POST.'});
 const authorization=event.headers?.authorization||event.headers?.Authorization||'';
 if(!/^Bearer [A-Za-z0-9._-]+$/.test(authorization)||authorization.length>12000)return reply(401,{error:'Log in as an administrator.'});
 if(!cfg.supabaseKey)return reply(503,{error:'Automatic import is not configured yet. Enter the details manually.'});
 let body;
 try{if(typeof event.body!=='string'||event.body.length>4500||event.isBase64Encoded)throw new Error();body=JSON.parse(event.body);}catch{return reply(400,{error:'Invalid request.'});}
 const job=linkedinJob(body?.url),career=careerJob(body?.career_url||body?.url);
 if(!job&&!career)return reply(400,{error:'Use a full HTTPS LinkedIn, Greenhouse or SmartRecruiters job listing URL.'});
 if(body?.career_url&&(!job||!career))return reply(400,{error:'Use a supported employer career URL.'});
 const authHeaders={apikey:cfg.supabaseKey,Authorization:authorization,'Content-Type':'application/json'};
 try{
  // The Auth service validates the token; the database role is checked by is_admin()
  // with that same user's token. No user-editable metadata or client role is trusted.
  const base=cfg.supabaseUrl.replace(/\/$/,'');
  const user=await request(base+'/auth/v1/user',{headers:authHeaders,redirect:'error',signal:AbortSignal.timeout(5000)});
  if(!user.ok)return reply(401,{error:'Log in as an administrator.'});
  const role=await request(base+'/rest/v1/rpc/is_admin',{method:'POST',headers:authHeaders,body:'{}',redirect:'error',signal:AbortSignal.timeout(5000)});
  if(!role.ok||await role.json()!==true)return reply(403,{error:'Only administrators can import listings.'});
  if(career){
   const result=await getCareer(career,request);
   if(result.status!==200)return reply(result.status,{error:result.error});
   return reply(200,{job:{...result.details,linkedin_job_id:job?.id||null},source:'employer'});
  }
  if(cfg.jobsPipeKey){
   // The free plan has a hard quota. Exactly one ID lookup, no broad queries,
   // no retries or scraping. The key and user token never leave their own services.
   const response=await request('https://api.jobspipe.dev/v1/jobs/search',{
    method:'POST',headers:{Authorization:'Bearer '+cfg.jobsPipeKey,'Content-Type':'application/json','Accept':'application/json'},
    body:JSON.stringify({job_ids:[job.id],source_or:['linkedin'],limit:1}),
    redirect:'error',signal:AbortSignal.timeout(10000)});
   if(response.status===402||response.status===429)return reply(429,{error:'Job provider limit reached. Check the provider quota before retrying.'});
   if(response.status===401||response.status===403)return reply(503,{error:'Job provider connection needs attention. Contact the SkillZea administrator.'});
   if(!response.ok)return reply(502,{error:'Job provider could not complete the lookup. Try again later.'});
   const raw=await response.text();
   if(raw.length>150000)return reply(502,{error:'The source response was too large.'});
   try{
    const details=normalizeJobsPipe(JSON.parse(raw),job);
    if(!details)return reply(404,{error:'This exact LinkedIn job is not indexed or is no longer active. No listing has been imported.'});
    return reply(200,{job:details});
   }catch{return reply(502,{error:'The provider did not return a complete matching description. No listing has been imported.'});}
  }
  const endpoint=httpsUrl(cfg.providerUrl);
  if(!endpoint||!cfg.providerKey)return reply(503,{error:'LinkedIn ID lookup is unavailable. Paste the matching employer career link below to import its details free, or use Smart Paste.'});
  // Fixed server-configured endpoint; the supplied URL is only JSON data, never a fetch target.
  const response=await request(endpoint,{method:'POST',headers:{Authorization:'Bearer '+cfg.providerKey,'Content-Type':'application/json','Accept':'application/json'},body:JSON.stringify({url:job.url,linkedin_job_id:job.id}),redirect:'error',signal:AbortSignal.timeout(7000)});
  if(!response.ok)return reply(response.status===404||response.status===410?404:502,{error:'The source could not retrieve this job. It may be expired or restricted; enter details manually.'});
  const rawText=await response.text();
  if(rawText.length>150000)return reply(502,{error:'The source response was too large.'});
  try{return reply(200,{job:normalizeDetails(JSON.parse(rawText),job)});}
  catch{return reply(502,{error:'The source did not provide a matching complete listing. Enter details manually.'});}
 }catch{return reply(502,{error:'Job data is temporarily unavailable. Enter details manually or retry later.'});}
}
exports.handler=event=>handle(event);
exports.handle=handle;
exports.linkedinJob=linkedinJob;
exports.normalizeDetails=normalizeDetails;
exports.normalizeJobsPipe=normalizeJobsPipe;
