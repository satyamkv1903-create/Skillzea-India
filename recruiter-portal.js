const APPLICATION_STATES = {
 submitted:{label:'Submitted',icon:'✓'},
 under_review:{label:'Under review',icon:'◷'},
 shortlisted:{label:'Shortlisted',icon:'✓'},
 rejected:{label:'Rejected',icon:'×'}
};
function applicationBadge(row) {
 if(row.application_answer == null)return '<span class="application-badge external">External form · status unavailable</span>';
 const state=Object.hasOwn(APPLICATION_STATES,row.application_status)?row.application_status:'submitted';
 return `<span class="application-badge ${state}"><span aria-hidden="true">${APPLICATION_STATES[state].icon}</span> ${APPLICATION_STATES[state].label}</span>`;
}
function applicationDate(value) {
 if(!value || !Number.isFinite(new Date(value).getTime()))return '—';
 return new Intl.DateTimeFormat('en-IN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'}).format(new Date(value))+' IST';
}
function companyLogin(){
 const url = new URL(location.href);
 url.pathname='/';
 url.searchParams.set('portal','company');
 history.replaceState(null,'',url);
 boot();
}

function companyLoginView(message=''){
 $('#public-home').hidden = true;
 $('#app').hidden = true;
 $('#app').replaceChildren();
 $('#auth').hidden = false;
 $('#auth').innerHTML = `<div class="ac">
  <button class="btn sm front-outline back-explore" type="button" onclick="publicView()">← Back to SkillZea</button>
  ${LOGO}<h2 tabindex="-1">Company/Startup Admin login</h2>
  <p class="mut">Only an email assigned and enabled by a SkillZea admin can access company applications.</p>
  <form id="recruiter-email-form">
   <label>Assigned company email<input name="email" type="email" required maxlength="254" autocomplete="email"></label>
   <button class="btn" type="submit">Send OTP</button>
  </form>
  <form id="recruiter-code-form" hidden>
   <label>One-time code<input name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6,10}" required></label>
   <button class="btn" type="submit">Verify code</button>
  </form>
  <p id="recruiter-signin-status" role="status">${esc(message)}</p></div>`;
 $('#auth h2').focus({preventScroll:true});
 const emailForm = $('#recruiter-email-form'), codeForm = $('#recruiter-code-form');
 const status = $('#recruiter-signin-status');
 let sentTo = '';
 emailForm.addEventListener('submit',async event=>{
  event.preventDefault();
  const email = emailForm.elements.email.value.trim().toLowerCase();
  const button = event.submitter;
  button.disabled = true;
  codeForm.hidden=true;
  status.textContent = 'Requesting your code…';
  try {
   // Server verifies assignment before requesting OTP and does not disclose
   // whether any particular address has an assignment.
   const {error}=await sb.functions.invoke('company-login',{body:{email}});
   if(error)throw error;
   sentTo = email;
   codeForm.hidden = false;
   codeForm.elements.code.value = '';
   codeForm.elements.code.focus();
   button.textContent = 'Resend OTP';
   status.textContent = 'If your email has an active assignment, a code will arrive. Check your inbox and spam folder or contact SkillZea.';
  } catch {
   status.textContent='Could not request a code. Try again or contact SkillZea.';
  } finally { button.disabled = false; }
 });
 codeForm.addEventListener('submit',async event=>{
  event.preventDefault();
  const button = event.submitter;
  button.disabled = true;
  try {
   const {error} = await sb.auth.verifyOtp({email:sentTo,token:codeForm.elements.code.value.trim(),type:'email'});
   if (error) {
    status.textContent = 'This code could not be verified. Request a new OTP and try again.';
    return;
   }
   await boot();
  } catch {status.textContent='Could not verify your code. Please try again.';}
  finally { button.disabled = false; }
 });
}

async function recruiterView(){
 // Fail closed: never show any company dashboard until the database confirms
 // an active assignment for this verified OTP session.
 $('#public-home').hidden = true;
 $('#app').hidden = true;
 $('#app').replaceChildren();
 $('#auth').hidden = false;
 $('#auth').innerHTML='<div class="ac"><p role="status">Verifying company access…</p></div>';
 let listings;
 try {
  const {data,error} = await sb.rpc('recruiter_listings');
  if(error)throw error;
  listings=data||[];
 } catch {
  return companyLoginView('Unable to verify company access. Please try again.');
 }
 if(!listings.length)return companyLoginView('Access denied. Sign in with the company email specifically assigned by SkillZea.');
 $('#auth').hidden = true;
 const app = $('#app');
 app.classList.remove('student-workspace');
 app.style.display='';
 app.hidden = false;
 app.innerHTML = `<aside class="workspace-nav">${LOGO}
  <button type="button" onclick="logout()">${ic('out')}Log out</button></aside>
  <main class="workspace-main"><header class="workspace-heading"><p>SkillZea</p><h1>Company/Startup dashboard</h1></header>
  <section class="sec" id="recruiter-listings" aria-label="Your opportunity applicants"></section></main>`;
 const panel = $('#recruiter-listings');
 panel.innerHTML = `<div class="recruiter-toolbar"><label for="recruiter-listing">Company and role
  <select id="recruiter-listing">${listings.map(row=>`<option value="${row.id}">${esc(row.company)} – ${esc(row.title)}</option>`).join('')}</select></label>
  <button type="button" class="btn sm dk" id="recruiter-refresh">Refresh applicants</button></div>
  <p class="mut">Review each applicant and give a clear update. Students see the status you save. Shortlisted is not an offer of employment.</p>
  <div id="recruiter-applicants"></div>`;
 const select = panel.querySelector('select'), output = panel.querySelector('#recruiter-applicants');
 // Re-check access while the dashboard is open. RPCs/storage enforce checks
 // on every request, and this also removes applicant details already rendered.
 const accessTimer=setInterval(async()=>{
  if(!panel.isConnected){clearInterval(accessTimer);return;}
  if(document.visibilityState!=='visible')return;
  const {data,error}=await sb.rpc('recruiter_listings');
  if(!panel.isConnected)return;
  if(error||!data?.length||!data.some(r=>r.id===select.value)){
   clearInterval(accessTimer);
   return companyLoginView('Company access is no longer available. Contact SkillZea.');
  }
 },30000);
 let cursors=[null],page=0,rows=[],listing=null,busy=false;
 function renderApplicants(){
  if(!output.isConnected) return;
  const counts=Object.fromEntries(Object.keys(APPLICATION_STATES).map(key=>[key,rows.filter(r=>r.application_status===key).length]));
  output.innerHTML=`<div class="review-summary">${Object.keys(APPLICATION_STATES).map(key=>`<div><span class="application-badge ${key}">${APPLICATION_STATES[key].label}</span><strong>${counts[key]}</strong></div>`).join('')}</div>
  <div class="recruiter-toolbar"><h3>Applicants · Page ${page+1}</h3><label>Filter this page
  <select id="applicant-filter"><option value="">All statuses</option>${Object.entries(APPLICATION_STATES).map(([key,s])=>`<option value="${key}">${s.label}</option>`).join('')}</select></label>
  <label>Search this page<input id="applicant-search" placeholder="Name, college or email"></label></div>
  <p id="applicant-feedback" class="mut" role="status"></p>
  <div id="applicant-rows"></div>
  <div class="recruiter-pagination"><button type="button" class="btn sm dk" id="applicant-prev" ${page===0?'disabled':''}>Previous</button>
  <span class="mut">${rows.length} applicants on this page</span><button type="button" class="btn sm dk" id="applicant-next" ${rows.length<200?'disabled':''}>Next</button></div>`;
  const filter=output.querySelector('#applicant-filter'),search=output.querySelector('#applicant-search'),table=output.querySelector('#applicant-rows');
  function renderRows(){
   const term=search.value.trim().toLowerCase();
   const found=rows.filter(r=>(!filter.value||r.application_status===filter.value)&&[r.name,r.email,r.college,r.phone,r.course].join(' ').toLowerCase().includes(term));
   table.innerHTML=found.length?`<div class="table-scroll"><table class="applicant-table"><thead><tr><th>Applicant</th><th>Contact</th><th>Education</th><th>CV & answer</th><th>Applied (IST)</th><th>Status & actions</th></tr></thead><tbody>
    ${found.map(row=>`<tr><td><strong>${esc(row.name||'Applicant')}</strong></td>
    <td>${esc(row.email)}<br>${esc(row.phone)}</td><td>${esc(row.college)}<br>${esc(row.course)}</td>
    <td>${row.cv_path?`<button class="btn sm" type="button" data-open-cv="${esc(row.id)}">View CV (PDF)</button><small class="mut cv-filename">${esc(row.cv_name)}</small>`:'<span class="mut">CV unavailable or deleted</span>'}
    <details class="application-answer"><summary>View answer</summary><p><strong>${esc(listing.application_question)}</strong></p><p>${esc(row.application_answer)}</p></details></td>
    <td>${esc(applicationDate(row.created_at))}</td>
    <td><div>${applicationBadge(row)}</div><small class="mut">${row.status_updated_at?'Updated '+esc(applicationDate(row.status_updated_at)):''}</small>
    <div class="status-actions" role="group" aria-label="Update applicant status">
    ${['shortlisted','under_review','rejected'].map(key=>`<button type="button" data-update-id="${esc(row.id)}" data-status="${key}" class="status-action ${key}" aria-pressed="${row.application_status===key}" aria-label="${APPLICATION_STATES[key].label}" title="${APPLICATION_STATES[key].label}"><span aria-hidden="true">${APPLICATION_STATES[key].icon}</span> ${APPLICATION_STATES[key].label}</button>`).join('')}
    </div></td></tr>`).join('')}</tbody></table></div>`:'<p class="mut">No applicants match this page and filter.</p>';
  }
  filter.addEventListener('change',renderRows);search.addEventListener('input',renderRows);
  table.addEventListener('click',async event=>{
   const cv=event.target.closest('[data-open-cv]');
   if(cv){const row=rows.find(r=>r.id===cv.dataset.openCv);if(row?.cv_path)await openCv(row.cv_path);return;}
   const action=event.target.closest('[data-update-id]');
   if(!action||busy)return;
   const row=rows.find(r=>r.id===action.dataset.updateId);
   const state=action.dataset.status;
   if(!row||row.application_status===state)return;
   if(!confirm('Set '+(row.name||'this applicant')+' to '+APPLICATION_STATES[state].label+'? This will be visible to the student.'))return;
   const feedback=output.querySelector('#applicant-feedback');
   busy=true;table.querySelectorAll('button').forEach(b=>b.disabled=true);select.disabled=true;
   try{
    const {data,error}=await sb.rpc('recruiter_set_status',{application_id:row.id,new_status:state});
    if(error||!data?.[0])throw error||new Error('No result');
    Object.assign(row,data[0]);
    toast('Application status saved');
    renderApplicants();
   }catch{
    feedback.textContent='Could not save status. Access may have changed; refresh the dashboard.';
   }finally{
    busy=false;select.disabled=false;table.querySelectorAll('button').forEach(b=>b.disabled=false);
   }
  });
  output.querySelector('#applicant-prev').onclick=()=>{if(!busy&&page>0){page--;loadPage();}};
  output.querySelector('#applicant-next').onclick=()=>{if(!busy&&rows.length===200){cursors[page+1]=rows.at(-1).id;page++;loadPage();}};
  renderRows();
 }
 async function loadPage(){
  if(busy)return;
  busy=true;select.disabled=true;
  listing=listings.find(row=>row.id===select.value);
  output.innerHTML='<p role="status">Loading applicants…</p>';
  try{
   const {data,error}=await sb.rpc('recruiter_applicants',{listing_id:listing.id,after_id:cursors[page]});
   if(error)throw error;
   rows=data||[];
   if(!rows.length&&page>0){page--;busy=false;return loadPage();}
   renderApplicants();
  }catch{
   output.innerHTML='<p role="status">Could not load applicants. Your assignment may have been revoked. Refresh the dashboard.</p>';
  }finally{busy=false;select.disabled=false;}
 }
 select.addEventListener('change',()=>{page=0;cursors=[null];loadPage()});
 panel.querySelector('#recruiter-refresh').onclick=()=>recruiterView();
 await loadPage();
}

function manageRecruiter(id){
 const listing = A.o.find(item=>item.id===id);
 if (!listing?.application_question) return;
 const saved = A.recruiters.find(item=>item.opportunity_id===id);
 const modal = registrationDialog('Recruiter access',`<p>${esc(listing.company)} · ${esc(listing.title)}</p>
  <form class="registration-form">
   <label>Recruiter email<input name="email" type="email" required maxlength="254" value="${esc(saved?.recruiter_email)}"></label>
   <label class="recruiter-toggle"><input type="checkbox" name="access" ${saved?.access_enabled?'checked':''}> Enable recruiter access after payment is confirmed</label>
   <label class="recruiter-toggle"><input type="checkbox" name="reminders" ${saved?.reminders_enabled!==false?'checked':''}> Send automated review reminder emails for this listing</label>
   <p class="mut">The assigned email can view applicants and submitted CVs and update application status only while access is enabled.</p>
   <p class="mut">Last reminder: ${saved?.last_reminder_at?esc(applicationDate(saved.last_reminder_at)):'Not sent yet'}</p>
   <button class="btn" type="submit">Save recruiter access</button><p class="form-feedback" role="status"></p>
  </form>`);
 const form = modal.querySelector('form.registration-form');
 form.addEventListener('submit',async event=>{
  event.preventDefault();
  const button = event.submitter;
  button.disabled = true;
  try {
   const {error} = await sb.from('opportunity_recruiters').upsert({
    opportunity_id:id,recruiter_email:form.elements.email.value.trim().toLowerCase(),access_enabled:form.elements.access.checked,reminders_enabled:form.elements.reminders.checked
   });
   if (error) {
    form.querySelector('.form-feedback').textContent = 'Could not save recruiter access. Check the email and try again.';
    return;
   }
   modal.close();
   toast('Recruiter access saved');
   await adminView('opps');
  } finally { button.disabled = false; }
 });
}

async function reminderAdminView(container){
 container.innerHTML='<div class="sec"><p role="status">Loading reminder settings…</p></div>';
 const [settings,assignments]=await Promise.all([
  sb.from('recruiter_reminder_settings').select('*').eq('id',true).single(),
  fetchAllRows(()=>sb.from('opportunity_recruiters').select('*'), 'opportunity_id')
 ]);
 if(!container.isConnected)return;
 if(settings.error||assignments.error){container.innerHTML='<div class="sec"><p>Could not load reminder settings.</p></div>';return;}
 const cfg=settings.data;
 const due=a=>a.application_answer!=null&&['submitted','under_review'].includes(a.application_status)&&Date.now()-new Date(a.status_updated_at||a.created_at)>=cfg.interval_days*86400000;
 container.innerHTML=`<div class="sec"><h3>Automatic company follow-ups</h3><p class="mut">Remind companies about submitted and under-review applications. Final statuses are excluded. Email delivery requires the configured Netlify mail provider.</p>
  <form class="registration-form" id="reminder-settings-form"><label class="recruiter-toggle"><input type="checkbox" name="enabled" ${cfg.enabled?'checked':''}> Enable all reminder emails</label>
  <label>Reminder frequency<select name="interval"><option value="2" ${cfg.interval_days===2?'selected':''}>Every 2 days</option><option value="3" ${cfg.interval_days===3?'selected':''}>Every 3 days</option></select></label>
  <button type="submit" class="btn">Save reminder settings</button><p class="mut" role="status"></p></form></div>
  <div class="sec"><h3>Company review queue</h3><p class="mut">Overdue applications need a status decision. Manage access and individual reminder preferences from Opportunities.</p>
  <div class="table-scroll"><table><thead><tr><th>Company / role</th><th>Access</th><th>Reminder</th><th>Pending</th><th>Overdue</th><th>Last email</th></tr></thead><tbody>
  ${assignments.data.map(r=>{const o=A.o.find(x=>x.id===r.opportunity_id),apps=A.a.filter(a=>a.opportunity_id===r.opportunity_id&&a.application_answer!=null);return `<tr><td><strong>${esc(o?.company)}</strong><br>${esc(o?.title)}</td><td>${r.access_enabled?'Enabled':'Disabled'}</td><td>${r.reminders_enabled?'Enabled':'Paused'}</td><td>${apps.filter(a=>['submitted','under_review'].includes(a.application_status)).length}</td><td>${apps.filter(due).length}</td><td>${esc(applicationDate(r.last_reminder_at))}</td></tr>`}).join('')||'<tr><td colspan="6">No company assignments yet.</td></tr>'}
  </tbody></table></div><button type="button" class="btn sm dk" onclick="adminView('opps')">Manage company assignments</button></div>`;
 const form=container.querySelector('#reminder-settings-form');
 form.addEventListener('submit',async e=>{
  e.preventDefault();e.submitter.disabled=true;
  try{
   const {data,error}=await sb.from('recruiter_reminder_settings').update({enabled:form.elements.enabled.checked,interval_days:Number(form.elements.interval.value)}).eq('id',true).select('id').single();
   if(error||!data)throw error;
   toast('Reminder settings saved');await adminView('reminders');
  }catch{form.querySelector('[role=status]').textContent='Could not save settings.';}finally{e.submitter.disabled=false;}
 });
}
