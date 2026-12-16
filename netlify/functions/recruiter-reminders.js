// Netlify scheduled worker. Requires server-side environment variables.
// Never place service-role or Resend credentials in the browser.
const config = () => ({
  url: process.env.SUPABASE_URL || 'https://eyfvjclwqtkjclxmsvhh.supabase.co',
  serviceKey: process.env.SUPABASE_SERVICE_ROLE_KEY,
  emailKey: process.env.RESEND_API_KEY,
  from: process.env.RECRUITER_REMINDER_FROM
});
async function rpc(cfg,name,body) {
  const response = await fetch(cfg.url.replace(/\/$/,'')+'/rest/v1/rpc/'+name,{
    method:'POST',headers:{apikey:cfg.serviceKey,Authorization:'Bearer '+cfg.serviceKey,'Content-Type':'application/json'},
    body:JSON.stringify(body),signal:AbortSignal.timeout(10000)
  });
  if(!response.ok) throw new Error('Database RPC '+name+' failed: '+response.status);
  return response.status===204 ? null : response.json();
}
async function sendReminder(cfg,job) {
  // No applicant data is sent by email; link requires verified recruiter access.
  const text = `Hello,

There are ${job.pending_count} application(s) awaiting a decision for ${job.title || 'your opportunity'} at ${job.company || 'your company'} on SkillZea.

Please review applications and mark each candidate as Under review, Shortlisted or Rejected. Candidates can see their status in their dashboard. Please provide a final decision as soon as feasible.

Open your company dashboard: https://skillzea.in/?portal=company

Thank you for helping us prevent candidate ghosting.
SkillZea`;
  const response = await fetch('https://api.resend.com/emails',{
    method:'POST',headers:{Authorization:'Bearer '+cfg.emailKey,'Content-Type':'application/json','Idempotency-Key':'skillzea-recruiter-'+job.job_id},
    body:JSON.stringify({from:cfg.from,to:[job.recruiter_email],subject:'Action needed: review pending SkillZea applications',text}),
    signal:AbortSignal.timeout(10000)
  });
  if(!response.ok) throw new Error('Email provider returned '+response.status);
}
async function run(cfg=config()) {
  if(!cfg.serviceKey || !cfg.emailKey || !cfg.from) {
    console.warn('Recruiter reminders are not configured. Set server-side credentials and sender.');
    return {configured:false,sent:0,failed:0};
  }
  const jobs=await rpc(cfg,'claim_recruiter_reminders',{batch_size:20}); // bounded per run
  let sent=0,failed=0;
  // Process up to five concurrent emails; idempotency prevents retry duplication.
  for(let i=0;i<jobs.length;i+=5) {
    await Promise.all(jobs.slice(i,i+5).map(async job=>{
      try {
        if(!await rpc(cfg,'recruiter_reminder_still_due',{claim_id:job.job_id})) return;
        await sendReminder(cfg,job);
        await rpc(cfg,'complete_recruiter_reminder',{claim_id:job.job_id});
        sent++;
      } catch(error) {failed++;console.error('Recruiter reminder failed:',error.message);}
    }));
  }
  return {configured:true,sent,failed};
}
exports.handler=async ()=>{
  try {
    const result=await run();
    return {statusCode:result.configured && !result.failed ? 200 : 503,body:JSON.stringify(result)};
  } catch(error) {console.error('Recruiter reminder worker:',error.message);return {statusCode:503,body:'Reminder run failed'};}
};
exports.run=run;
