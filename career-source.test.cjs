const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {careerJob,normalizeCareer,plainHtml}=require('./netlify/lib/career-source');
const {handle}=require('./netlify/functions/linkedin-import');
const career='https://job-boards.greenhouse.io/freshprints/jobs/6130499004',linkedin='https://www.linkedin.com/jobs/view/4493491457/';
const cfg={supabaseUrl:'https://project.supabase.co',supabaseKey:'public-key'};
const gh={id:6130499004,company_name:'Example Employer',title:'Intern',internal_job_id:42,first_published:'2026-12-20T00:00:00Z',location:{name:'India'},content:'&lt;p&gt;Example description.&lt;/p&gt;&lt;ul&gt;&lt;li&gt;Task A&lt;/li&gt;&lt;li&gt;Task B&lt;/li&gt;&lt;/ul&gt;',company_logo_url:'https://example.test/brand.png'};
const res=(obj,status=200)=>new Response(JSON.stringify(obj),{status});
function mocked(data=gh,active=true,status=200){
 const calls=[];return {calls,request:async(url,opts)=>{calls.push([url,opts]);if(url.endsWith('/auth/v1/user'))return res({id:'admin'});if(url.endsWith('/rpc/is_admin'))return res(active);return res(data,status);}};
}
const event=(url,career_url)=>({httpMethod:'POST',headers:{authorization:'Bearer user.jwt.token'},body:JSON.stringify({url,career_url})});
test('Strict fixed provider URLs only, de-track and identify exact post',()=>{
 const job=careerJob(career+'?gh_src=x');assert.equal(job.url,career);assert.equal(job.id,'6130499004');
 assert.equal(careerJob('https://boards.greenhouse.io/freshprints/jobs/6130499004').url,career);
 for(const u of ['https://job-boards.greenhouse.io.evil.test/freshprints/jobs/1','https://evil.test/','http://boards.greenhouse.io/abc/jobs/1','https://abc@boards.greenhouse.io/abc/jobs/1','https://boards.greenhouse.io/abc/jobs/1/foo','https://boards.greenhouse.io:8420/abc/jobs/1'])assert.equal(careerJob(u),null);
});
test('Read Greenhouse plain JD not HTML, preserve typography, logo and unknown facts',()=>{
 const data=normalizeCareer(gh,careerJob(career));
 assert.match(data.job_description,/Example description\.\n+• Task A\n+• Task B/);assert.equal(data.company,'Example Employer');assert.equal(data.logo_url,gh.company_logo_url);assert.equal(data.duration,null);
 assert.equal(normalizeCareer({...gh,id:3},careerJob(career)),null);
 assert.equal(normalizeCareer({...gh,internal_job_id:null},careerJob(career)),null);
 assert.equal(normalizeCareer({...gh,application_deadline:'2000-01-01'},careerJob(career)),null);
 assert.throws(()=>normalizeCareer({...gh,content:'z'.repeat(20001)},careerJob(career)));
 assert.equal(plainHtml('<script>alert(1)</script><p>Safe &amp; sound</p>'),'Safe & sound');
});
test('SmartRecruiters identity and job section normalization',()=>{
 const j=careerJob('https://jobs.smartrecruiters.com/Acme/12345-intern');
 const r={id:'12345',name:'Intern',company:{name:'Acme',identifier:'Acme'},location:{city:'Delhi',country:'India',remote:true},jobAd:{sections:{jobDescription:{title:'Role',text:'<p>Design apps</p>'},qualifications:{title:'Requirements',text:'HTML'}}}};
 const data=normalizeCareer(r,j);assert.equal(data.company,'Acme');assert.match(data.job_description,/Role\nDesign apps\n\nRequirements\nHTML/);assert.equal(data.work_mode,'Remote');assert.equal(data.logo_url,null);
 assert.equal(normalizeCareer({...r,company:{name:'Other',identifier:'Other'}},j),null);
});
test('Receiver authenticates admin and calls only documented source API without credentials',async()=>{
 const m=mocked();const response=await handle(event(career),cfg,m.request);
 assert.equal(response.statusCode,200);const out=JSON.parse(response.body);assert.equal(out.job.source_url,career);assert.equal(out.job.linkedin_job_id,null);
 assert.equal(m.calls[2][0],'https://boards-api.greenhouse.io/v1/boards/freshprints/jobs/6130499004');assert.equal(m.calls[2][1].headers.Authorization,undefined);assert.equal(m.calls[2][1].redirect,'error');
 const no=mocked(gh,false);assert.equal((await handle(event(career),cfg,no.request)).statusCode,403);assert.equal(no.calls.length,2);
 const wrong=mocked();assert.equal((await handle(event(linkedin,'https://evil.test'),cfg,wrong.request)).statusCode,400);assert.equal(wrong.calls.length,0);
 const closed=mocked({},true,404);assert.equal((await handle(event(career),cfg,closed.request)).statusCode,404);
});
test('LinkedIn destination stays exact, official employer details identified, unsupported LinkedIn stays clear',async()=>{
 const m=mocked();const response=await handle(event(linkedin,career),cfg,m.request);
 assert.equal(response.statusCode,200);const out=JSON.parse(response.body);assert.equal(out.job.linkedin_job_id,'4493491457');assert.equal(out.job.source_url,career);assert.equal(out.source,'employer');
 const empty=mocked();assert.equal((await handle(event(linkedin),cfg,empty.request)).statusCode,503);assert.equal(empty.calls.length,2);
});
test('Student sees JD then external employer apply, no CV or fake application',()=>{
 let html='';const ctx=vm.createContext({URL,Date,esc:s=>String(s??'').replace(/[<>&"]/g,'-'),ini:()=>'',ic:()=>'',registrationDialog:(t,h)=>{html=h;return {classList:{add(){}}}},toast:()=>{}});
 vm.runInContext(fs.readFileSync('linkedin-opportunities.js','utf8')+'\nresult={openLinkedInJD,externalJob}',ctx);
 const item={source:'employer',apply_link:career,source_url:career,company:'Example',title:'Intern',job_description:'Review role'};
 ctx.result.openLinkedInJD(item);assert.match(html,/Review role/);assert.match(html,/Apply on employer site/);assert.match(html,/Employer description source/);assert.doesNotMatch(html,/name="cv"|Submit application/);
 ctx.result.openLinkedInJD({...item,source:'linkedin',apply_link:linkedin});assert.match(html,/Apply through LinkedIn/);assert.ok(html.includes(linkedin));
});
test('Employer draft requires explicit permission and stores exact source; LinkedIn destination stays exact',async()=>{
 const saved=[],preview={hidden:true,innerHTML:''},input={value:career},status={textContent:''},button={disabled:false};
 const ctx=vm.createContext({URL,Date,esc:s=>String(s??''),ini:()=>'',ic:()=>'',me:{role:'admin'},A:{o:[]},
  $:s=>({'#linkedin-preview':preview,'#linkedin-url':input})[s],toast(){},adminView(){},sb:{from:()=>({insert:async v=>{saved.push(v);return {error:null}}})}});
 vm.runInContext(fs.readFileSync('linkedin-opportunities.js','utf8')+'\nresult={externalJob,renderLinkedInPreview,publishLinkedIn}',ctx);
 const data=normalizeCareer(gh,careerJob(career));
 const job=ctx.result.externalJob(career);
 ctx.result.renderLinkedInPreview(job,data);
 assert.match(preview.innerHTML,/source_confirm/);assert.match(preview.innerHTML,/Publish employer opportunity/);
 const fields={title:'Intern',company:'Example Employer',job_description:'Example',logo_url:'',location:'India',duration:'',work_mode:'',pay_type:'Not specified',stipend:'',posted_at:''};
 const elements=Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,{value:v}]));elements.source_confirm={checked:false};
 const form={dataset:{jobId:job.id,sourceUrl:career,editId:''},elements,isConnected:true,querySelector:s=>s.includes('feedback')?status:button};
 await ctx.result.publishLinkedIn(form);assert.equal(saved.length,0);assert.match(status.textContent,/Confirm permission/);
 elements.source_confirm.checked=true;await ctx.result.publishLinkedIn(form);assert.equal(saved.length,1);assert.equal(saved[0].source,'employer');assert.equal(saved[0].apply_link,career);assert.equal(saved[0].linkedin_job_id,null);
 input.value=linkedin;form.dataset.jobId='4493491457';await ctx.result.publishLinkedIn(form);assert.equal(saved.length,2);assert.equal(saved[1].source,'linkedin');assert.equal(saved[1].apply_link,linkedin);assert.equal(saved[1].source_url,career);
});
