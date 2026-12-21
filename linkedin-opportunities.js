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
  <div class="li-card-foot"><span class="li-source">${ic('linkedin')} LinkedIn listing</span><button class="btn sm" type="button" onclick="applyOpen('${esc(item.id)}')">Apply ${ic('arrow')}</button></div>
 </article>`;
}
function openLinkedInJD(item){
 const job=linkedinJob(item.apply_link);
 if(!job)return toast('This LinkedIn link is unavailable.');
 const facts=linkedinFacts(item);
 const dialog=registrationDialog(item.title,`<section class="li-details">
  <div class="li-card-top">${linkedinLogoMarkup(item)}<div><strong>${esc(item.company)}</strong><div class="li-source">${ic('linkedin')} External opportunity</div></div></div>
  <div class="li-facts">${facts.map(f=>`<span>${esc(f)}</span>`).join('')||'<span>Additional details not provided</span>'}</div>
  <h3>Job description</h3><div class="li-jd">${esc(item.job_description||'Read the latest description on the original listing.')}</div>
  <div class="li-apply-actions"><p class="mut">You'll finish applying on LinkedIn. SkillZea does not submit your CV or track the hiring decision for external applications.</p>
  <a class="btn li-apply" href="${job.url}" target="_blank" rel="noopener noreferrer">${ic('linkedin')} Apply through LinkedIn ${ic('arrow')}</a></div>
 </section>`);
 dialog.classList.add('li-detail-dialog');
}
function linkedinAdminMarkup(){return `<section class="sec li-import-panel">
 <div class="li-import-heading"><span class="li-import-icon">${ic('linkedin')}</span><div><h3>Import from LinkedIn</h3><p>Paste a job URL. Review the listing before it goes live.</p></div></div>
 <form id="linkedin-link-form" class="li-link-form" onsubmit="event.preventDefault();previewLinkedIn(this)">
  <label for="linkedin-url">LinkedIn internship URL</label><div class="li-link-input"><input id="linkedin-url" name="url" type="url" required maxlength="2000" placeholder="https://www.linkedin.com/jobs/view/…" autocomplete="off"><button class="btn" type="submit">Fetch details</button></div>
  <div class="li-import-help"><p id="linkedin-feedback" role="status" aria-live="polite">Fetch details from a connected data source, or enter them manually and publish.</p><button class="text-button" type="button" onclick="manualLinkedIn()">Enter details manually</button></div>
 </form><div id="linkedin-preview" hidden></div>
 </section>`;}
let linkedinPreviewRequest=0;
function linkedinDuplicate(id,exceptId){return (A.o||[]).some(o=>o.id!==exceptId&&String(o.linkedin_job_id||linkedinJob(o.apply_link)?.id||'')===id);}
function renderLinkedInPreview(job,details={},editId=''){
 const target=$('#linkedin-preview');if(!target)return;
 const pay=['Paid','Stipend','Unpaid','Not specified'].includes(details.pay_type)?details.pay_type:'Not specified';
 target.hidden=false;
 target.innerHTML=`<form class="workspace-form li-preview" data-job-id="${job.id}" data-edit-id="${esc(editId)}" onsubmit="event.preventDefault();publishLinkedIn(this)">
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
 <div class="li-full"><button type="submit" class="btn">${editId?'Save changes':'Publish LinkedIn opportunity'}</button> <p role="status" class="mut li-publish-feedback"></p></div>
 </form>`;
}
function updateLinkedInLogo(form){const box=$('#linkedin-logo-preview');if(box)box.innerHTML=linkedinLogoMarkup({company:form.elements.company.value,logo_url:form.elements.logo_url.value});}
function editLinkedIn(id){
 const item=(A.o||[]).find(o=>o.id===id&&isLinkedInOpportunity(o));
 const job=linkedinJob(item?.apply_link),input=$('#linkedin-url'),feedback=$('#linkedin-feedback');
 if(!job||!input||!feedback)return;
 ++linkedinPreviewRequest;input.value=job.url;feedback.textContent='Update the details below and save changes.';
 renderLinkedInPreview(job,item,item.id);input.scrollIntoView({block:'center',behavior:'smooth'});input.focus({preventScroll:true});
}
function manualLinkedIn(){
 const job=linkedinJob($('#linkedin-url')?.value), feedback=$('#linkedin-feedback');
 if(!job){if(feedback)feedback.textContent='Use a full HTTPS LinkedIn job listing URL.';return;}
 if(linkedinDuplicate(job.id)){feedback.textContent='This LinkedIn job is already listed.';return;}
 ++linkedinPreviewRequest;feedback.textContent='Enter the details below. You can open the original listing for reference.';renderLinkedInPreview(job);
}
async function previewLinkedIn(form){
 const feedback=$('#linkedin-feedback'),job=linkedinJob(form.elements.url.value),button=form.querySelector('[type=submit]'),preview=$('#linkedin-preview');
 const request=++linkedinPreviewRequest;preview.hidden=true;preview.replaceChildren();
 if(!job){feedback.textContent='Use a full HTTPS LinkedIn job listing URL.';return;}
 if(linkedinDuplicate(job.id)){feedback.textContent='This LinkedIn job is already listed.';return;}
 button.disabled=true;button.textContent='Fetching…';feedback.textContent='Checking job details…';
 try{
  const {data,error}=await sb.auth.getSession();if(error||!data.session?.access_token)throw new Error('Please log in again.');
  const response=await fetch('/.netlify/functions/linkedin-import',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+data.session.access_token},body:JSON.stringify({url:job.url}),signal:AbortSignal.timeout(18000)});
  const result=await response.json().catch(()=>({error:'Fetch is currently unavailable. Enter details manually.'}));
  if(!response.ok)throw new Error(result.error||'Import unavailable. Enter details manually.');
  if(request!==linkedinPreviewRequest||!form.isConnected||linkedinJob(form.elements.url.value)?.id!==job.id)return;
  if(!result.job||String(result.job.linkedin_job_id)!==job.id)throw new Error('The returned listing does not match this URL.');
  feedback.textContent='Details fetched. Check any missing fields and publish when ready.';renderLinkedInPreview(job,result.job);
 }catch(error){
  if(request!==linkedinPreviewRequest||!form.isConnected||linkedinJob(form.elements.url.value)?.id!==job.id)return;
  feedback.textContent=error.message==='Failed to fetch'||error.name==='TimeoutError'?'Fetch is unavailable. Enter the details manually.':error.message;
  renderLinkedInPreview(job);
 }finally{if(form.isConnected){button.disabled=false;button.textContent='Fetch details';}}
}
async function publishLinkedIn(form){
 if(me?.role!=='admin')return;
 const job=linkedinJob($('#linkedin-url')?.value),status=form.querySelector('.li-publish-feedback'),button=form.querySelector('[type=submit]');
 if(!job||job.id!==form.dataset.jobId){status.textContent='The URL changed. Fetch or preview the new job first.';return;}
 const editId=form.dataset.editId;
 const existing=editId?(A.o||[]).find(o=>o.id===editId&&isLinkedInOpportunity(o)):null;
 if(editId&&(!existing||existing.linkedin_job_id!==job.id)){status.textContent='The original listing changed. Open it again.';return;}
 if(linkedinDuplicate(job.id,editId)){status.textContent='This LinkedIn job already exists.';return;}
 const field=name=>form.elements[name].value.trim();
 const logo=linkedinLogo(field('logo_url'));
 if(!field('title')||!field('company')||!field('job_description')||(field('logo_url')&&!logo)){status.textContent='Enter a title, company, job description and valid HTTPS logo URL if provided.';return;}
 button.disabled=true;status.textContent=editId?'Saving…':'Publishing…';
 try{
  const listing={source:'linkedin',linkedin_job_id:job.id,apply_link:job.url,title:field('title'),company:field('company'),logo_url:logo||null,location:field('location')||null,duration:field('duration')||null,pay_type:field('pay_type'),work_mode:field('work_mode')||null,stipend:field('stipend')||null,posted_at:field('posted_at')||null,job_description:field('job_description'),application_question:null};
  const query=sb.from('opportunities');
  const {error}=editId?await query.update(listing).eq('id',editId).eq('source','linkedin').select('id').single():await query.insert(listing);
  if(error)throw error;
  toast(editId?'LinkedIn opportunity updated':'LinkedIn opportunity published');await adminView('opps');
 }catch(error){status.textContent=error.code==='23505'?'This LinkedIn job already exists.':'Could not publish. '+(error.message||'Try again.');}
 finally{if(form.isConnected)button.disabled=false;}
}
