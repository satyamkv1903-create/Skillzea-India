// Server-side import adapter for an authorized/licensed job-data endpoint.
// It never sends student data or Supabase credentials to the provider.
const DEFAULT_SUPABASE_URL='https://eyfvjclwqtkjclxmsvhh.supabase.co';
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
const config=()=>({supabaseUrl:process.env.SUPABASE_URL||DEFAULT_SUPABASE_URL,
 // A publishable key is sufficient; never use the service-role key to check a user.
 supabaseKey:process.env.SUPABASE_ANON_KEY||process.env.SUPABASE_PUBLISHABLE_KEY,
 providerUrl:process.env.LINKEDIN_JOB_DATA_URL,providerKey:process.env.LINKEDIN_JOB_DATA_TOKEN});
const reply=(statusCode,payload)=>({statusCode,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'},body:JSON.stringify(payload)});
async function handle(event,cfg=config(),request=fetch){
 if(event.httpMethod!=='POST')return reply(405,{error:'Use POST.'});
 const authorization=event.headers?.authorization||event.headers?.Authorization||'';
 if(!/^Bearer [A-Za-z0-9._-]+$/.test(authorization)||authorization.length>12000)return reply(401,{error:'Log in as an administrator.'});
 if(!cfg.supabaseKey)return reply(503,{error:'Automatic import is not configured yet. Enter the details manually.'});
 let body;
 try{if(typeof event.body!=='string'||event.body.length>2500||event.isBase64Encoded)throw new Error();body=JSON.parse(event.body);}catch{return reply(400,{error:'Invalid request.'});}
 const job=linkedinJob(body?.url);
 if(!job)return reply(400,{error:'Use a full HTTPS LinkedIn job listing URL.'});
 const authHeaders={apikey:cfg.supabaseKey,Authorization:authorization,'Content-Type':'application/json'};
 try{
  // The Auth service validates the token; the database role is checked by is_admin()
  // with that same user's token. No user-editable metadata or client role is trusted.
  const base=cfg.supabaseUrl.replace(/\/$/,'');
  const user=await request(base+'/auth/v1/user',{headers:authHeaders,redirect:'error',signal:AbortSignal.timeout(5000)});
  if(!user.ok)return reply(401,{error:'Log in as an administrator.'});
  const role=await request(base+'/rest/v1/rpc/is_admin',{method:'POST',headers:authHeaders,body:'{}',redirect:'error',signal:AbortSignal.timeout(5000)});
  if(!role.ok||await role.json()!==true)return reply(403,{error:'Only administrators can import listings.'});
  const endpoint=httpsUrl(cfg.providerUrl);
  if(!endpoint||!cfg.providerKey)return reply(503,{error:'An authorized LinkedIn job-data source has not been connected. Enter details manually for now.'});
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
