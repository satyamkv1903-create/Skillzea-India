// External internship workflow. LinkedIn is the application destination,
// not a SkillZea recruiter: no CV is uploaded and no application is fabricated.
function linkedinJob(value) {
 try {
  const url=new URL(String(value||'').trim());
  if(url.protocol!=='https:'||url.username||url.password||url.port||!/(^|\.)linkedin\.com$/i.test(url.hostname))return null;
  const match=url.pathname.match(/^\/jobs\/view\/(?:[a-z0-9-]*-)?([0-9]{6,20})\/?$/i);
  if(!match)return null;
  return {id:match[1],url:'https://www.linkedin.com/jobs/view/'+match[1]+'/'};
 }catch{return null;}
}
function careerJob(value) {
 try {
  const u=new URL(String(value||'').trim());
  if(u.protocol!=='https:'||u.username||u.password||u.port)return null;
  const board='([a-zA-Z0-9_-]{1,100})';
  let m;
  if(['boards.greenhouse.io','job-boards.greenhouse.io'].includes(u.hostname)){
   m=u.pathname.match(new RegExp('^/'+board+'/jobs/([0-9]{1,20})/?$'));
   if(m)return {provider:'greenhouse',board:m[1],id:m[2],url:'https://job-boards.greenhouse.io/'+m[1]+'/jobs/'+m[2]};
  }
  if(u.hostname==='careers.smartrecruiters.com'||u.hostname==='jobs.smartrecruiters.com'){
   m=u.pathname.match(new RegExp('^/'+board+'/([0-9]{1,25})(?:-[a-zA-Z0-9_-]+)?/?$'));
   if(m)return {provider:'smartrecruiters',board:m[1],id:m[2],url:'https://jobs.smartrecruiters.com/'+m[1]+'/'+m[2]};
  }
 }catch{}
 return null;
}
function externalJob(value){const linked=linkedinJob(value);if(linked)return linked;const c=careerJob(value);return c?{...c,id:c.provider+':'+c.board+':'+c.id}:null;}
function isCareerOpportunity(item){return item?.source==='employer'&&!!careerJob(item.apply_link);}
function isExternalJDOpportunity(item){return isLinkedInOpportunity(item)||isCareerOpportunity(item);}
// A descriptive share URL can suggest a title/company; a numeric URL contains
// no job data. Never treat URL-derived suggestions as verified listing facts.
function linkedinSlugDetails(value){
 if(!linkedinJob(value))return {};
 const path=new URL(value).pathname;
 const match=path.match(/^\/jobs\/view\/(.+)-at-(.+)-[0-9]{6,20}\/?$/i);
 if(!match)return {};
 const clean=s=>s.replace(/-/g,' ').replace(/\b\w/g,c=>c.toUpperCase()).slice(0,200);
 return {title:clean(match[1]),company:clean(match[2])};
}
// Only the text/image metadata explicitly supplied by the administrator is
// parsed. No fetch, login cookies, browser permissions, or background crawling.
function parseLinkedInPaste(text,html='',url=''){
 const lines=String(text||'').slice(0,40000).replace(/\r\n?/g,'\n').replace(/\u00a0/g,' ').split('\n').map(s=>s.trim());
 const details=linkedinSlugDetails(url);
 const limits={title:200,company:200,location:200,duration:100,stipend:150,logo_url:2048};
 const labels={'job title':'title','role title':'title','title':'title','role':'title','company':'company','company name':'company','location':'location','duration':'duration','internship duration':'duration','stipend':'stipend','salary':'stipend','compensation':'stipend','company logo':'logo_url','company logo url':'logo_url','logo url':'logo_url','work mode':'work_mode','workplace type':'work_mode','pay type':'pay_type','posted date':'posted_at'};
 let bodyStart=-1,firstBody='',headerEnd=lines.length;
 const footer=/^(show more|show less|see more|see less|similar jobs|more jobs|people also viewed|meet the hiring team|about the company|job alert|set alert|sign in to apply|apply now|apply|easy apply|save)$/i;
 const jd=/^(?:about the job|about the role|job description|role description|job summary|internship description|responsibilities|key responsibilities|what you.ll do)(?:\s*[:：]\s*(.*))?$/i;
 const noise=/^(?:linkedin|jobs|share|save|apply|easy apply|show more options|promoted(?: by hirer)?|reposted|actively hiring|see who .+ has hired for this role|\d+\s+(?:applicants?|people clicked apply)|\d+\s+(?:hours?|days?|weeks?|months?)\s+ago)$/i;
 const assigned=new Set();
 const put=(key,value)=>{
  if(!value)return;
  if(key==='logo_url'){const logo=linkedinLogo(value);if(logo)details.logo_url=logo;return;}
  if(key==='work_mode'){const m=value.match(/^(remote|hybrid|on[- ]?site|work from home)$/i);if(m)details.work_mode=/^hybrid$/i.test(m[1])?'Hybrid':/^(remote|work from home)$/i.test(m[1])?'Remote':'On-site';return;}
  if(key==='pay_type'){const p=['Paid','Stipend','Unpaid'].find(x=>x.toLowerCase()===value.toLowerCase());if(p)details.pay_type=p;return;}
  if(key==='posted_at'){if(/^\d{4}-\d{2}-\d{2}$/.test(value)){const date=new Date(value+'T00:00:00Z');if(!isNaN(date)&&date.toISOString().slice(0,10)===value)details.posted_at=value;}return;}
  details[key]=value.slice(0,limits[key]);assigned.add(key);
 };
 // Explicit labels and a recognizable JD heading are preferred.
 for(let i=0;i<lines.length;i++){
  const line=lines[i],heading=line.match(jd);
  if(heading){bodyStart=i+1;headerEnd=i;firstBody=heading[1]||'';if(/responsibilities|what you/i.test(line))firstBody=line;break;}
  const label=line.match(/^([^:：]{1,30})\s*[:：]\s*(.+)$/);
  if(label&&labels[label[1].toLowerCase().trim()])put(labels[label[1].toLowerCase().trim()],label[2].trim());
 }
 // The common copied job header lists role, company, and location before
 // "About the job"; use only a short, recognizable header, never the JD.
 if(bodyStart>=0){
  const header=lines.slice(0,headerEnd).filter(l=>l&&!noise.test(l)&&!l.includes('https://')&&!/^.{1,30}[:：]/.test(l)&&l.length<=200);
  const explicitLogo=header.find(l=>/\slogo$/i.test(l)&&l.length<100);
  const roleIndex=header.findIndex(l=>/\b(intern(?:ship)?|trainee|apprentice|associate|analyst|developer|designer|engineer)\b/i.test(l)&&!(/\slogo$/i.test(l))&&!(/[.?!]$/.test(l)));
  if(!assigned.has('title')&&roleIndex>=0)put('title',header[roleIndex]);
  if(!assigned.has('company')){
   if(explicitLogo)put('company',explicitLogo.replace(/\slogo$/i,''));
   else if(roleIndex>=0){
    const companyLine=header[roleIndex+1]?.split(/\s*[·•]\s*/)[0];
    if(companyLine&&!/\b(?:ago|applicants?|remote|hybrid|on.site|internship)\b/i.test(companyLine)&&!companyLine.includes(',')&&!/[.?!]$/.test(companyLine))put('company',companyLine);
   }
  }
  const locationLine=header.map(l=>l.split(/\s*[·•]\s*/)).flat().find(l=>l.includes(',')&&!/\b(?:applicants?|ago|hired)\b/i.test(l)&&l.length<=120);
  if(!details.location&&locationLine)put('location',locationLine);
  if(!details.work_mode){const mode=header.map(l=>l.split(/\s*[·•]\s*/)).flat().find(l=>/^(remote|hybrid|on[- ]?site|work from home)$/i.test(l));if(mode)put('work_mode',mode);}
  let end=lines.findIndex((l,i)=>i>=bodyStart&&footer.test(l));if(end<0)end=lines.length;
  details.job_description=[firstBody,...lines.slice(bodyStart,end)].join('\n').trim().slice(0,20000);
  for(const line of lines.slice(bodyStart,end)){
   const label=line.match(/^([^:：]{1,30})\s*[:：]\s*(.+)$/);
   const key=label&&labels[label[1].toLowerCase().trim()];
   if(['duration','stipend','pay_type','work_mode'].includes(key)&&!details[key])put(key,label[2].trim());
  }
 }else{
  // Plain original summary without a JD heading: strip only known metadata;
  // do not guess a role/company from unrestricted prose.
  details.job_description=lines.filter(l=>{const m=l.match(/^([^:：]{1,30})\s*[:：]/);return !m||!labels[m[1].toLowerCase().trim()];}).join('\n').trim().slice(0,20000);
 }
 // A rich-text clipboard may contain the employer logo, but only accept
 // explicitly company-matched logo alt metadata. No HTML is rendered or loaded.
 if(!details.logo_url&&details.company&&html){
  const company=details.company.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,'');
  const tags=String(html).slice(0,200000).match(/<img\b[^>]{0,4096}>/gi)||[];
  for(const tag of tags){
   const attr=name=>tag.match(new RegExp('(?:^|\\s)'+name+'\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\')','i'))?.slice(1).find(v=>v!==undefined);
   const alt=attr('alt')||'';
   if(company&&/\blogo\b/i.test(alt)&&alt.toLowerCase().replace(/\blogo\b/g,'').replace(/[^\p{L}\p{N}]+/gu,'')===company){
    const logo=linkedinLogo((attr('src')||'').replace(/&amp;/g,'&'));if(logo){details.logo_url=logo;break;}
   }
  }
 }
 return details;
}
function isLinkedInOpportunity(item){return item?.source==='linkedin'&&!!linkedinJob(item.apply_link);}
function linkedinLogo(value){
 try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port?u.href:'';}catch{return '';}
}
function linkedinLogoMarkup(item){
 const logo=linkedinLogo(item.logo_url);
 return `<span class="li-company-logo">${logo?`<img src="${esc(logo)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.hidden=true;this.nextElementSibling.hidden=false"><span hidden>${ini(item.company)}</span>`:`<span>${ini(item.company)}</span>`}</span>`;
}
function linkedinFacts(item){
 return [item.location,item.work_mode,item.duration,item.pay_type,item.stipend].filter(x=>x&&x!=='Not specified');
}
function linkedinCard(item){
 const age=Date.now()-new Date(item.posted_at||item.created_at).getTime();
 const recent=age>=0&&age<604800000;
 return `<article class="li-opportunity-card">
  <div class="li-card-top">${linkedinLogoMarkup(item)}<div class="li-card-name"><b>${esc(item.title)}</b><div class="mut">${esc(item.company)}</div></div>${recent?'<span class="li-new">New</span>':''}</div>
  <div class="li-facts">${linkedinFacts(item).map(f=>`<span>${esc(f)}</span>`).join('')||'<span>Details in listing</span>'}</div>
  <div class="li-card-foot"><span class="li-source">${ic(isCareerOpportunity(item)?'briefcase':'linkedin')} ${isCareerOpportunity(item)?'Employer listing':'LinkedIn listing'}</span><button class="btn sm" type="button" onclick="applyOpen('${esc(item.id)}')">Apply ${ic('arrow')}</button></div>
 </article>`;
}
function openLinkedInJD(item){
 const job=externalJob(item.apply_link);
 if(!job)return toast('This job link is unavailable.');
 const isCareer=isCareerOpportunity(item);
 const facts=linkedinFacts(item);
 const dialog=registrationDialog(item.title,`<section class="li-details">
  <div class="li-card-top">${linkedinLogoMarkup(item)}<div><strong>${esc(item.company)}</strong><div class="li-source">${ic('linkedin')} External opportunity</div></div></div>
  <div class="li-facts">${facts.map(f=>`<span>${esc(f)}</span>`).join('')||'<span>Additional details not provided</span>'}</div>
  ${item.source_url?`<a class="text-button" href="${esc(careerJob(item.source_url)?.url||job.url)}" target="_blank" rel="noopener noreferrer">Employer description source ↗</a>`:''}
  <h3>Job description</h3><div class="li-jd">${esc(item.job_description||'Read the latest description on the original listing.')}</div>
  <div class="li-apply-actions"><p class="mut">You'll finish applying ${isCareer?'on the employer site':'on LinkedIn'}. SkillZea does not submit your CV or track the hiring decision for external applications.</p>
  <a class="btn li-apply" href="${job.url}" target="_blank" rel="noopener noreferrer">${ic(isCareer?'briefcase':'linkedin')} Apply ${isCareer?'on employer site':'through LinkedIn'} ${ic('arrow')}</a></div>
 </section>`);
 dialog.classList.add('li-detail-dialog');
}
function linkedinAdminMarkup(){return `<section class="sec li-import-panel">
 <div class="li-import-heading"><span class="li-import-icon">${ic('linkedin')}</span><div><h3>Import internship</h3><p>Paste a LinkedIn, Greenhouse or SmartRecruiters job link. Employer feeds are free to query.</p></div></div>
 <form id="linkedin-link-form" class="li-link-form" onsubmit="event.preventDefault();previewLinkedIn(this)">
  <label for="linkedin-url">Internship listing URL</label><div class="li-link-input"><input id="linkedin-url" name="url" type="url" oninput="onLinkedInUrlInput(this,event)" required maxlength="2000" placeholder="Paste a job link…" autocomplete="off"><button class="btn" type="submit">Fetch details</button></div>
  <div class="li-import-help"><p id="linkedin-feedback" role="status" aria-live="polite">Paste a supported job link to start. Fetch details is also available to retry.</p><button id="linkedin-manual" class="text-button" type="button" onclick="manualLinkedIn()">Enter details manually</button></div>
 </form>
 <div id="career-source-panel" class="li-smart-paste" hidden>
  <div class="li-smart-heading"><div><strong>Free employer lookup</strong><p>If LinkedIn details are unavailable, paste the matching Greenhouse or SmartRecruiters posting. Students will still apply through your LinkedIn link.</p></div></div>
  <label for="career-source-url">Matching employer posting URL</label>
  <div class="li-link-input"><input type="url" id="career-source-url" maxlength="2000" placeholder="https://job-boards.greenhouse.io/company/jobs/…" autocomplete="off" oninput="onCareerSourceInput(this,event)"><button type="button" class="btn" onclick="fetchCareerSource()">Fetch employer details</button></div>
 </div>
 <div id="linkedin-smart-paste" class="li-smart-paste">
  <div class="li-smart-heading"><div><strong>Smart Paste</strong><p>Copy the job details you can share from the original listing or employer and paste them once. We’ll fill the fields for you.</p></div><a id="linkedin-original-link" class="text-button" target="_blank" rel="noopener noreferrer" hidden>Open original listing ↗</a></div>
  <label for="linkedin-paste" class="sr-only">Job details</label>
  <textarea id="linkedin-paste" rows="5" maxlength="40000" placeholder="Paste role, company, location and the job description or your summary…" onpaste="captureLinkedInPaste(event)" oninput="updateLinkedInPaste(this)"></textarea>
  <div class="li-smart-actions"><button class="btn" type="button" onclick="smartPasteLinkedIn()">Autofill details</button><small class="mut">No API or LinkedIn login needed. Review before publishing.</small></div>
 </div><div id="linkedin-preview" hidden></div>
 </section>`;}
let linkedinPreviewRequest=0;
let linkedinAutoFetchTimer;
let careerAutoFetchTimer;
let linkedinClipboard={html:'',text:''};
function updateLinkedInOriginal(input){
 const link=$('#linkedin-original-link'),job=externalJob(input.value);
 const panel=$('#career-source-panel');if(panel)panel.hidden=!linkedinJob(input.value);
 const manual=$('#linkedin-manual'),paste=$('#linkedin-smart-paste');if(manual)manual.hidden=!!job?.provider;if(paste)paste.hidden=!!job?.provider;
 if(link){link.hidden=!job;if(job)link.href=job.url;else link.removeAttribute('href');}
}
function onLinkedInUrlInput(input,event){
 updateLinkedInOriginal(input);
 ++linkedinPreviewRequest;
 const old=$('#linkedin-preview');if(old){old.hidden=true;old.replaceChildren();}
 const feedbackBefore=$('#linkedin-feedback');if(feedbackBefore)feedbackBefore.textContent='Paste a supported job link to start.';
 const secondary=$('#career-source-url');if(secondary)secondary.value='';
 const btn=input.form?.querySelector?.('[type=submit]');if(btn){btn.disabled=false;btn.textContent='Fetch details';}
 clearTimeout(linkedinAutoFetchTimer);clearTimeout(careerAutoFetchTimer);
 // Debounce completed URLs for paste, autofill and keyboard entry. Some
 // browsers report paste as insertText; never require a particular inputType.
 const jobCandidate=externalJob(input.value);
 if(!jobCandidate)return;
 const feedback=$('#linkedin-feedback');if(feedback)feedback.textContent='Checking listing link…';
 const form=input.form,job=externalJob(input.value);
 linkedinAutoFetchTimer=setTimeout(()=>{
  if(form?.isConnected&&externalJob(input.value)?.id===job.id)previewLinkedIn(form);
 },event?.inputType==='insertFromPaste'?300:850);
}
function onCareerSourceInput(input,event){
 ++linkedinPreviewRequest;
 const old=$('#linkedin-preview');if(old){old.hidden=true;old.replaceChildren();}
 const button=$('#linkedin-link-form')?.querySelector('[type=submit]');if(button){button.disabled=false;button.textContent='Fetch details';}
 clearTimeout(careerAutoFetchTimer);
 const career=careerJob(input.value);if(career)careerAutoFetchTimer=setTimeout(()=>{if(input.isConnected&&careerJob(input.value)?.url===career.url)fetchCareerSource();},event?.inputType==='insertFromPaste'?300:850);
}
function fetchCareerSource(){clearTimeout(careerAutoFetchTimer);const form=$('#linkedin-link-form'),value=$('#career-source-url')?.value,feedback=$('#linkedin-feedback');if(!form||!linkedinJob(form.elements.url.value)||!careerJob(value)){if(feedback)feedback.textContent='Enter both the LinkedIn job and supported matching employer job link.';return;}previewLinkedIn(form,value);}
function captureLinkedInPaste(event){
 linkedinClipboard={html:event.clipboardData?.getData('text/html')||'',text:event.clipboardData?.getData('text/plain')||''};
}
function updateLinkedInPaste(input){
 if(input.value.trim()!==linkedinClipboard.text.trim())linkedinClipboard={html:'',text:''};
}
function smartPasteLinkedIn(){
 const input=$('#linkedin-url'),paste=$('#linkedin-paste'),feedback=$('#linkedin-feedback');
 const job=linkedinJob(input?.value);
 if(!job){feedback.textContent='Use a full HTTPS LinkedIn job listing URL.';return;}
 if(linkedinDuplicate(job.id)){feedback.textContent='This LinkedIn job is already listed.';return;}
 if(!paste?.value.trim()){feedback.textContent='Paste job details or your summary into Smart Paste first.';paste?.focus();return;}
 ++linkedinPreviewRequest;
 const details=parseLinkedInPaste(paste.value,linkedinClipboard.text.trim()===paste.value.trim()?linkedinClipboard.html:'',input.value);
 feedback.textContent='Draft autofilled from your paste. Confirm the original listing, fill missing fields, and review before publishing.';
 renderLinkedInPreview(job,details);
}
function linkedinDuplicate(id,exceptId){return (A.o||[]).some(o=>o.id!==exceptId&&String(o.linkedin_job_id||externalJob(o.apply_link)?.id||'')===id);}
function renderLinkedInPreview(job,details={},editId=''){
 const target=$('#linkedin-preview');if(!target)return;
 const pay=['Paid','Stipend','Unpaid','Not specified'].includes(details.pay_type)?details.pay_type:'Not specified';
 target.hidden=false;
 target.innerHTML=`<form class="workspace-form li-preview" data-job-id="${esc(job.id)}" data-source-url="${esc(careerJob(details.source_url)?.url||'')}" data-edit-id="${esc(editId)}" onsubmit="event.preventDefault();publishLinkedIn(this)">
 <div class="li-preview-banner"><strong>${editId?'Edit listing':'Review and publish'}</strong><a href="${job.url}" target="_blank" rel="noopener noreferrer">Original listing ↗</a></div>
 <label>Role title<input name="title" required maxlength="200" value="${esc(details.title)}"></label>
 <label>Company name<input name="company" required maxlength="200" value="${esc(details.company)}" oninput="updateLinkedInLogo(this.form)"></label>
 <label>Company logo URL <span class="mut">(optional)</span><input name="logo_url" type="url" maxlength="2048" value="${esc(details.logo_url)}" placeholder="https://…" oninput="updateLinkedInLogo(this.form)"></label>
 <div id="linkedin-logo-preview">${linkedinLogoMarkup(details)}</div>
 <label>Location<input name="location" maxlength="200" value="${esc(details.location)}" placeholder="Not specified"></label>
 <label>Work mode<select name="work_mode">${['','Remote','Hybrid','On-site'].map(x=>`<option value="${x}" ${x===(details.work_mode||'')?'selected':''}>${x||'Not specified'}</option>`).join('')}</select></label>
 <label>Duration<input name="duration" maxlength="100" value="${esc(details.duration)}" placeholder="Not specified"></label>
 <label>Pay type<select name="pay_type">${['Not specified','Paid','Stipend','Unpaid'].map(x=>`<option ${x===pay?'selected':''}>${x}</option>`).join('')}</select></label>
 <label>Stipend / salary <span class="mut">(optional)</span><input name="stipend" maxlength="150" value="${esc(details.stipend)}" placeholder="e.g. ₹10,000/month (only if stated)"></label>
 <label>Posted date <span class="mut">(optional)</span><input name="posted_at" type="date" value="${esc(String(details.posted_at||'').slice(0,10))}"></label>
 <label class="li-full">Job description<textarea name="job_description" rows="10" required maxlength="20000" placeholder="Enter the authorized job description or your own summary.">${esc(details.job_description)}</textarea></label>
 ${details.source_url?`<label class="li-full recruiter-toggle"><input name="source_confirm" type="checkbox" required> I have permission to share these details and branding${job.provider?'':' and verified the employer posting matches the LinkedIn opportunity'}.</label>`:''}
 <div class="li-full"><button type="submit" class="btn">${editId?'Save changes':job.provider?'Publish employer opportunity':'Publish LinkedIn opportunity'}</button> <p role="status" class="mut li-publish-feedback"></p></div>
 </form>`;
}
function updateLinkedInLogo(form){const box=$('#linkedin-logo-preview');if(box)box.innerHTML=linkedinLogoMarkup({company:form.elements.company.value,logo_url:form.elements.logo_url.value});}
function editLinkedIn(id){
 const item=(A.o||[]).find(o=>o.id===id&&isExternalJDOpportunity(o));
 const job=externalJob(item?.apply_link),input=$('#linkedin-url'),feedback=$('#linkedin-feedback');
 if(!job||!input||!feedback)return;
 ++linkedinPreviewRequest;input.value=job.url;updateLinkedInOriginal(input);feedback.textContent='Update the details below and save changes.';
 renderLinkedInPreview(job,item,item.id);input.scrollIntoView({block:'center',behavior:'smooth'});input.focus({preventScroll:true});
}
function manualLinkedIn(){
 const job=linkedinJob($('#linkedin-url')?.value), feedback=$('#linkedin-feedback');
 if(!job){if(feedback)feedback.textContent='Use a full HTTPS LinkedIn job listing URL.';return;}
 if(linkedinDuplicate(job.id)){feedback.textContent='This LinkedIn job is already listed.';return;}
 ++linkedinPreviewRequest;feedback.textContent='Enter the details below. You can open the original listing for reference.';renderLinkedInPreview(job,linkedinSlugDetails($('#linkedin-url')?.value));
}
async function previewLinkedIn(form,careerUrl=''){
 clearTimeout(linkedinAutoFetchTimer);
 const feedback=$('#linkedin-feedback'),job=externalJob(form.elements.url.value),button=form.querySelector('[type=submit]'),preview=$('#linkedin-preview');
 const request=++linkedinPreviewRequest;preview.hidden=true;preview.replaceChildren();
 if(!job){feedback.textContent='Use a full HTTPS LinkedIn, Greenhouse or SmartRecruiters job listing URL.';return;}
 if(linkedinDuplicate(job.id)){feedback.textContent='This job is already listed.';return;}
 button.disabled=true;button.textContent='Fetching…';feedback.textContent='Checking job details…';
 try{
  const {data,error}=await sb.auth.getSession();if(error||!data.session?.access_token)throw new Error('Please log in again.');
  const response=await fetch('/.netlify/functions/linkedin-import',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+data.session.access_token},body:JSON.stringify({url:job.url,...(careerUrl?{career_url:careerUrl}:{})}),signal:AbortSignal.timeout(23000)});
  const result=await response.json().catch(()=>({error:'Fetch is currently unavailable. Enter details manually.'}));
  if(!response.ok){const failure=new Error(result.error||'Import currently unavailable.');failure.importStatus=response.status;throw failure;}
  if(request!==linkedinPreviewRequest||!form.isConnected||externalJob(form.elements.url.value)?.id!==job.id)return;
  if(!result.job||(!job.provider&&String(result.job.linkedin_job_id)!==job.id)||(result.source==='employer'&&careerJob(result.job.source_url)?.url!==careerJob(careerUrl||job.url)?.url)||(job.provider&&result.source!=='employer'))throw new Error('The returned listing does not match this URL.');
  feedback.textContent=result.source==='employer'?'Employer details fetched from its public posting API. Confirm permission and matching role before publishing.':'Details fetched. Check any missing fields and publish when ready.';renderLinkedInPreview(job,result.job);
 }catch(error){
  if(request!==linkedinPreviewRequest||!form.isConnected||externalJob(form.elements.url.value)?.id!==job.id)return;
  feedback.textContent=error.importStatus?error.message:'Automatic fetch is temporarily unavailable. Try again.';
  if(!job.provider&&!careerUrl)renderLinkedInPreview(job,linkedinSlugDetails(form.elements.url.value));
 }finally{if(form.isConnected&&request===linkedinPreviewRequest){button.disabled=false;button.textContent='Fetch details';}}
}
async function publishLinkedIn(form){
 if(me?.role!=='admin')return;
 const job=externalJob($('#linkedin-url')?.value),status=form.querySelector('.li-publish-feedback'),button=form.querySelector('[type=submit]');
 if(!job||job.id!==form.dataset.jobId){status.textContent='The URL changed. Fetch or preview the new job first.';return;}
 const editId=form.dataset.editId;
 const existing=editId?(A.o||[]).find(o=>o.id===editId&&isExternalJDOpportunity(o)):null;
 if(editId&&(!existing||externalJob(existing.apply_link)?.id!==job.id)){status.textContent='The original listing changed. Open it again.';return;}
 if(linkedinDuplicate(job.id,editId)){status.textContent='This job already exists.';return;}
 const field=name=>form.elements[name].value.trim();
 const logo=linkedinLogo(field('logo_url'));
 if(!field('title')||!field('company')||!field('job_description')||(field('logo_url')&&!logo)){status.textContent='Enter a title, company, job description and valid HTTPS logo URL if provided.';return;}
 button.disabled=true;status.textContent=editId?'Saving…':'Publishing…';
 try{
  const source=job.provider?'employer':'linkedin';
  const sourceUrl=careerJob(form.dataset.sourceUrl)?.url||null;
  if(sourceUrl&&!form.elements.source_confirm?.checked){status.textContent='Confirm permission and match before publishing.';return;}
  if(job.provider&&sourceUrl!==job.url){status.textContent='Fetch the matching employer job first.';return;}
  const listing={source,linkedin_job_id:job.provider?null:job.id,apply_link:job.url,...(sourceUrl?{source_url:sourceUrl}:{}),title:field('title'),company:field('company'),logo_url:logo||null,location:field('location')||null,duration:field('duration')||null,pay_type:field('pay_type'),work_mode:field('work_mode')||null,stipend:field('stipend')||null,posted_at:field('posted_at')||null,job_description:field('job_description'),application_question:null};
  const query=sb.from('opportunities');
  const {error}=editId?await query.update(listing).eq('id',editId).eq('source',source).select('id').single():await query.insert(listing);
  if(error)throw error;
  toast(editId?'Opportunity updated':'Opportunity published');await adminView('opps');
 }catch(error){status.textContent=error.code==='23505'?'This job already exists.':'Could not publish. '+(error.message||'Try again.');}
 finally{if(form.isConnected)button.disabled=false;}
}
