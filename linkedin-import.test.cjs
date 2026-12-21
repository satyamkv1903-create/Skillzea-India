const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {handle,linkedinJob,normalizeDetails}=require('./netlify/functions/linkedin-import.js');
const sample='https://www.linkedin.com/jobs/view/4493491457/';
const job=linkedinJob(sample);
const fixture={linkedin_job_id:'4493491457',title:'Social Media Marketing Intern',company:'Snapdeal',location:'Gurugram, Haryana, India',job_description:'Support content planning, social media campaigns, and analytics; suitable for students with an interest in marketing.',logo_url:'https://example.test/logo.png'};
const cfg={supabaseUrl:'https://project.supabase.co',supabaseKey:'public-key',providerUrl:'https://provider.example.test/job',providerKey:'private-token'};
const event=(url=sample)=>({httpMethod:'POST',headers:{authorization:'Bearer user.jwt.signature'},body:JSON.stringify({url})});
const response=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json'}});
function mock({admin=true,result=fixture,providerStatus=200,login=200}={}){
 const calls=[];
 const fetcher=async (url,opts)=>{
  calls.push({url,opts});
  if(url.endsWith('/auth/v1/user'))return response({id:'user'},login);
  if(url.endsWith('/rpc/is_admin'))return response(admin);
  if(url===cfg.providerUrl)return response(result,providerStatus);
  throw Error('Unexpected fetch target');
 };
 return {calls,fetcher};
}
test('URL normalized with query tracking removed; slug and regional hostname allowed',()=>{
 assert.deepEqual(job,{id:'4493491457',url:sample});
 assert.deepEqual(linkedinJob('https://in.linkedin.com/jobs/view/social-media-intern-at-snapdeal-4493491457/?trk=abc'),job);
 for(const bad of ['http://linkedin.com/jobs/view/4493491457','https://linkedin.com.evil.test/jobs/view/4493491457','https://linkedin.com@evil.test/jobs/view/4493491457','https://www.linkedin.com/jobs/search?q=intern','https://www.linkedin.com:8443/jobs/view/4493491457','https://www.linkedin.com/jobs/view/4493491457/extra','javascript:alert(1)'])assert.equal(linkedinJob(bad),null,bad);
});
test('normalization keeps unknown facts unknown and rejects mismatched/incomplete listings',()=>{
 const data=normalizeDetails(fixture,job);assert.equal(data.company,'Snapdeal');assert.equal(data.pay_type,'Not specified');assert.equal(data.duration,null);assert.match(data.job_description,/content planning/);
 assert.throws(()=>normalizeDetails({...fixture,linkedin_job_id:'1111111'},job));
 assert.throws(()=>normalizeDetails({...fixture,company:''},job));
 assert.equal(normalizeDetails({...fixture,logo_url:'javascript:alert(1)'},job).logo_url,null);
 assert.equal(normalizeDetails({...fixture,posted_at:'2026-02-31'},job).posted_at,null);
});
test('authorized admin imports matching job through fixed source; no student token sent to provider',async()=>{
 const {fetcher,calls}=mock();
 const r=await handle(event(),cfg,fetcher);
 assert.equal(r.statusCode,200);assert.equal(JSON.parse(r.body).job.linkedin_job_id,job.id);
 assert.equal(calls.length,3);assert.equal(calls[2].opts.headers.Authorization,'Bearer private-token');
 assert.equal(JSON.parse(calls[2].opts.body).url,sample);assert.equal(calls[2].opts.redirect,'error');
 assert.doesNotMatch(r.body,/private-token|user.jwt.signature/);
});
test('nonadmin, unauthenticated and malformed links never contact provider',async()=>{
 const a=mock({admin:false});assert.equal((await handle(event(),cfg,a.fetcher)).statusCode,403);assert.equal(a.calls.length,2);
 const b=mock({login:401});assert.equal((await handle(event(),cfg,b.fetcher)).statusCode,401);assert.equal(b.calls.length,1);
 const c=mock();assert.equal((await handle({...event(),headers:{}},cfg,c.fetcher)).statusCode,401);
 assert.equal((await handle(event('https://evil.test'),cfg,c.fetcher)).statusCode,400);assert.equal(c.calls.length,0);
});
test('missing provider, expired posting and invalid provider payload are explicit',async()=>{
 const a=mock();assert.equal((await handle(event(),{...cfg,providerKey:''},a.fetcher)).statusCode,503);assert.equal(a.calls.length,2);
 const b=mock({providerStatus:410});assert.equal((await handle(event(),cfg,b.fetcher)).statusCode,404);
 const c=mock({result:{...fixture,linkedin_job_id:'2222222'}});assert.equal((await handle(event(),cfg,c.fetcher)).statusCode,502);
});
test('student preview escapes JD, contains the exact original link and never records a native application',()=>{
 let captured={};
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const context=vm.createContext({URL,Date,esc,ini:()=> 'S',ic:()=>'',registrationDialog:(title,html)=>{captured={title,html};return {classList:{add(){}}}},toast:()=>{}});
 vm.runInContext(fs.readFileSync('linkedin-opportunities.js','utf8')+'\nresult={linkedinJob,isLinkedInOpportunity,linkedinCard,openLinkedInJD}',context);
 const {linkedinJob:clientJob,openLinkedInJD,linkedinCard}=context.result;
 assert.equal(clientJob(sample).id,job.id);assert.equal(clientJob('https://evil.test/jobs/view/4493491457'),null);
 const data={...fixture,id:'b123',source:'linkedin',apply_link:sample,job_description:'<img onerror=alert(1)>\nJD text',logo_url:'javascript:alert(1)'};
 assert.match(linkedinCard(data),/LinkedIn listing/);
 openLinkedInJD(data);
 assert.match(captured.html,/&lt;img onerror=alert\(1\)&gt;/);
 assert.match(captured.html,/Apply through LinkedIn/);
 assert.match(captured.html,/https:\/\/www\.linkedin\.com\/jobs\/view\/4493491457\//);
 assert.doesNotMatch(captured.html,/name="cv"|Submit application|javascript:alert/);
});
test('app preserves old apply path while branching to JD for LinkedIn; migration prevents duplicates and false submissions',()=>{
 const app=fs.readFileSync('app.js','utf8'),html=fs.readFileSync('index.html','utf8'),migration=fs.readFileSync('supabase/migrations/20261221170200_linkedin_opportunities.sql','utf8');
 assert.match(app,/if\(isLinkedInOpportunity\(opportunity\)\)return openLinkedInJD\(opportunity\)/);
 assert.match(app,/sb\.from\('applications'\)\.insert/);
 assert.match(app,/linkedinAdminMarkup\(\)/);assert.ok(html.indexOf('/linkedin-opportunities.js')<html.indexOf('/student-dashboard.js'));
 assert.match(migration,/unique index[\s\S]+linkedin_job_id/);assert.match(migration,/o\.source <> 'linkedin'/);
});
test('manual fallback can publish an exact canonical LinkedIn listing without provider or false application record',async()=>{
 const saved=[],messages=[];const linkInput={value:sample};const preview={hidden:true,innerHTML:''},feedback={textContent:''};
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const context=vm.createContext({URL,Date,esc,ini:s=>String(s||'?')[0],ic:()=>'',me:{role:'admin'},A:{o:[]},
  $:s=>({'#linkedin-url':linkInput,'#linkedin-preview':preview,'#linkedin-feedback':feedback})[s],
  toast:m=>messages.push(m),adminView:async()=>{},
  sb:{from:table=>{assert.equal(table,'opportunities');return {insert:async data=>{saved.push(data);return {error:null}}}}}});
 vm.runInContext(fs.readFileSync('linkedin-opportunities.js','utf8')+'\nresult={manualLinkedIn,publishLinkedIn}',context);
 context.result.manualLinkedIn();
 assert.equal(preview.hidden,false);assert.match(preview.innerHTML,/Review and publish/);
 assert.match(preview.innerHTML,/name="job_description"/);
 const vals={title:'Intern',company:'Example Company',logo_url:'',location:'',duration:'',pay_type:'Not specified',work_mode:'',stipend:'',posted_at:'',job_description:'Original summary'};
 const status={textContent:''},button={disabled:false};
 const form={dataset:{jobId:job.id,editId:''},elements:Object.fromEntries(Object.entries(vals).map(([k,v])=>[k,{value:v}])),isConnected:true,querySelector:s=>s.includes('feedback')?status:button};
 await context.result.publishLinkedIn(form);
 assert.equal(saved.length,1);assert.equal(saved[0].source,'linkedin');assert.equal(saved[0].application_question,null);assert.equal(saved[0].apply_link,sample);assert.equal(saved[0].job_description,'Original summary');
 assert.equal(saved[0].duration,null);assert.equal(button.disabled,false);
 context.A.o.push({...saved[0],id:'test-id'});
 await context.result.publishLinkedIn(form);assert.equal(saved.length,1);assert.match(status.textContent,/already exists/);
 linkInput.value='https://www.linkedin.com/jobs/view/1234567/';
 await context.result.publishLinkedIn(form);assert.equal(saved.length,1);assert.match(status.textContent,/URL changed/);
});

function pasteContext(extra={}){
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const context=vm.createContext({URL,Date,esc,ini:()=> 'S',ic:()=>'',...extra});
 vm.runInContext(fs.readFileSync('linkedin-opportunities.js','utf8')+'\nresult={parseLinkedInPaste,linkedinSlugDetails,smartPasteLinkedIn,linkedinAdminMarkup}',context);
 return context;
}
test('smart paste extracts a typical job header and JD, drops unrelated footer and leaves unknown pay blank',()=>{
 const {parseLinkedInPaste}=pasteContext().result;
 const pasted='Snapdeal logo\nSocial Media Marketing Intern\nSnapdeal\nGurugram, Haryana, India · 2 days ago\nHybrid\nEasy Apply\nAbout the job\nSupport the marketing team.\nCreate original campaign ideas.\nShow more\nSimilar jobs\nDifferent employer';
 const job=parseLinkedInPaste(pasted,'',sample);
 assert.equal(job.title,'Social Media Marketing Intern');assert.equal(job.company,'Snapdeal');
 assert.equal(job.location,'Gurugram, Haryana, India');assert.equal(job.work_mode,'Hybrid');
 assert.equal(job.job_description,'Support the marketing team.\nCreate original campaign ideas.');
 assert.equal(job.stipend,undefined);assert.equal(job.duration,undefined);assert.equal(job.pay_type,undefined);
});
test('smart paste supports labeled details, exact dates and a user-authored description',()=>{
 const {parseLinkedInPaste}=pasteContext().result;
 const job=parseLinkedInPaste('Job title: Design Intern\nCompany name: Example Studio\nLocation: Delhi\nWork mode: Remote\nDuration: 3 months\nStipend: ₹8,000/month\nPay type: Stipend\nPosted date: 2026-12-20\nCompany logo URL: https://example.test/logo.png\nJob description: Help the team with design tasks.','',sample);
 assert.equal(job.title,'Design Intern');assert.equal(job.company,'Example Studio');assert.equal(job.location,'Delhi');
 assert.equal(job.work_mode,'Remote');assert.equal(job.duration,'3 months');assert.equal(job.stipend,'₹8,000/month');
 assert.equal(job.pay_type,'Stipend');assert.equal(job.posted_at,'2026-12-20');assert.equal(job.logo_url,'https://example.test/logo.png');
 assert.equal(job.job_description,'Help the team with design tasks.');
});
test('slug is only a draft suggestion, numeric job URLs and unstructured text do not invent metadata',()=>{
 const {parseLinkedInPaste,linkedinSlugDetails}=pasteContext().result;
 const slug='https://in.linkedin.com/jobs/view/social-media-marketing-intern-at-snapdeal-4493491457/';
 const draft=linkedinSlugDetails(slug);assert.equal(draft.title,'Social Media Marketing Intern');assert.equal(draft.company,'Snapdeal');
 assert.equal(linkedinSlugDetails(sample).title,undefined);
 assert.equal(linkedinSlugDetails('https://evil.test/jobs/view/intern-at-test-4493491457').company,undefined);
 const data=parseLinkedInPaste('A role involving writing and editing.','',sample);
 assert.equal(data.title,undefined);assert.equal(data.company,undefined);assert.equal(data.stipend,undefined);
 assert.equal(data.job_description,'A role involving writing and editing.');
});
test('rich clipboard picks only a matching company logo; unsafe and unrelated images are ignored',()=>{
 const {parseLinkedInPaste}=pasteContext().result;
 const pasted='Title: Intern\nCompany: Example Studio\nJob description: Original summary.';
 const html='<img alt="Recruiter portrait" src="https://example.test/person.png"><img alt="Other company logo" src="https://example.test/other.png"><img alt="Example Studio logo" src="https://example.test/logo.png?a=1&amp;b=2">';
 assert.equal(parseLinkedInPaste(pasted,html,sample).logo_url,'https://example.test/logo.png?a=1&b=2');
 assert.equal(parseLinkedInPaste(pasted,'<img alt="Example Studio logo" src="javascript:alert(1)">',sample).logo_url,undefined);
 assert.equal(parseLinkedInPaste(pasted,'<img alt="Other company logo" src="https://example.test/other.png">',sample).logo_url,undefined);
 assert.equal(parseLinkedInPaste('Company: Example Studio\nLogo URL: data:image/svg+xml,evil\nJob description: Summary.','',sample).logo_url,undefined);
});
test('smart paste produces editable draft without a provider, rejects duplicate and invalid URLs',()=>{
 const link={value:sample},paste={value:'Title: Intern\nCompany: Example Studio\nJob description: Original summary.'},feedback={textContent:''},preview={hidden:true,innerHTML:''};
 const context=pasteContext({A:{o:[]},$:s=>({'#linkedin-url':link,'#linkedin-paste':paste,'#linkedin-feedback':feedback,'#linkedin-preview':preview})[s]});
 const {smartPasteLinkedIn,linkedinAdminMarkup}=context.result;
 assert.match(linkedinAdminMarkup(),/Autofill details/);
 smartPasteLinkedIn();assert.equal(preview.hidden,false);assert.match(preview.innerHTML,/value="Example Studio"/);assert.match(preview.innerHTML,/Original summary\./);
 assert.match(feedback.textContent,/review before publishing/);
 context.A.o.push({id:'existing-job',linkedin_job_id:'4493491457'});smartPasteLinkedIn();assert.match(feedback.textContent,/already listed/);
 link.value='https://example.test/jobs/view/4493491457/';smartPasteLinkedIn();assert.match(feedback.textContent,/full HTTPS LinkedIn/);
});

const jobsPipeFixture={data:[{id:4493491457,status:'active',job_title:'Social Media Marketing Intern',company:'Snapdeal',source_url:sample,url:sample,sources:[{provider:'linkedin',url:sample}],description:'A\n\nB\n• C',company_object:{logo:'https://example.test/logo.png'},location:'Gurugram, Haryana, India',salary_string:null,date_posted:'2026-12-20T00:00:00Z',hybrid:true}]};
test('JobsPipe maps only the exact active LinkedIn posting, retaining full text and logo',()=>{
 const {normalizeJobsPipe}=require('./netlify/functions/linkedin-import.js');
 const result=normalizeJobsPipe(jobsPipeFixture,job);
 assert.equal(result.linkedin_job_id,job.id);assert.equal(result.company,'Snapdeal');assert.equal(result.logo_url,'https://example.test/logo.png');
 assert.equal(result.job_description,'A\n\nB\n• C');assert.equal(result.work_mode,'Hybrid');assert.equal(result.posted_at,'2026-12-20');assert.equal(result.pay_type,'Not specified');
 for(const row of [{...jobsPipeFixture.data[0],id:1234567},{...jobsPipeFixture.data[0],status:'closed'},{...jobsPipeFixture.data[0],url:'https://example.test',source_url:null,sources:[]}]){
  assert.equal(normalizeJobsPipe({data:[row]},job),null);
 }
 assert.throws(()=>normalizeJobsPipe({data:[{...jobsPipeFixture.data[0],description:''}]},job));
 assert.throws(()=>normalizeJobsPipe({data:[{...jobsPipeFixture.data[0],description:'a'.repeat(20001)}]},job));
});
test('JobsPipe API uses a single documented source ID lookup, forwards no admin token and handles quota',async()=>{
 const calls=[];const fetcher=async(url,opts)=>{
  calls.push({url,opts});if(url.endsWith('/auth/v1/user'))return response({id:'user'});
  if(url.endsWith('/rpc/is_admin'))return response(true);
  return response(jobsPipeFixture);
 };
 const res=await handle(event(),{...cfg,jobsPipeKey:'jp_live_test'},fetcher);
 assert.equal(res.statusCode,200);assert.equal(calls.length,3);
 assert.equal(calls[2].url,'https://api.jobspipe.dev/v1/jobs/search');
 assert.deepEqual(JSON.parse(calls[2].opts.body),{job_ids:['4493491457'],source_or:['linkedin'],limit:1});
 assert.equal(calls[2].opts.headers.Authorization,'Bearer jp_live_test');
 assert.equal(calls[2].opts.redirect,'error');assert.doesNotMatch(res.body,/jp_live_test|user.jwt.signature/);
 const quota=async(url,opts)=>url.includes('jobspipe.dev')?response({error:'quota'},402):fetcher(url,opts);
 assert.equal((await handle(event(),{...cfg,jobsPipeKey:'jp_live_test'},quota)).statusCode,429);
 const empty=async(url,opts)=>url.includes('jobspipe.dev')?response({data:[]}):fetcher(url,opts);
 assert.equal((await handle(event(),{...cfg,jobsPipeKey:'jp_live_test'},empty)).statusCode,404);
 const admin=mock({admin:false});assert.equal((await handle(event(),{...cfg,jobsPipeKey:'jp_live_test'},admin.fetcher)).statusCode,403);assert.equal(admin.calls.length,2);
});
test('complete URL triggers debounced automatic fetch; malformed and replaced URLs never trigger',()=>{
 const timers=[];let errors=0;
 const context=vm.createContext({URL,Date,esc:s=>String(s??''),ini:()=>'',ic:()=>'',A:{o:[]},$:()=>null,
 clearTimeout(){},setTimeout:fn=>{timers.push(fn);return timers.length}});
 vm.runInContext(fs.readFileSync('linkedin-opportunities.js','utf8')+'\npreviewLinkedIn=form=>form.test++; result={onLinkedInUrlInput}',context);
 const form={isConnected:true,test:0},input={form,value:sample};
 context.result.onLinkedInUrlInput(input,{inputType:'insertText'});assert.equal(timers.length,1);timers.pop()();assert.equal(form.test,1);form.test=0;
 context.result.onLinkedInUrlInput(input,{inputType:'insertFromPaste'});assert.equal(timers.length,1);timers.pop()();assert.equal(form.test,1);
 input.value='https://evil.test/jobs/view/4493491457';context.result.onLinkedInUrlInput(input,{inputType:'insertFromPaste'});assert.equal(timers.length,0);
 input.value=sample;context.result.onLinkedInUrlInput(input,{inputType:'insertFromPaste'});input.value='https://www.linkedin.com/jobs/view/1234567/';timers.pop()();assert.equal(form.test,1);
});
