function companyLogin(){
 const url = new URL(location.href);
 url.searchParams.set('portal','company');
 history.replaceState(null,'',url);
 boot();
}

function companyLoginView(){
 $('#public-home').hidden = true;
 $('#app').hidden = true;
 $('#auth').hidden = false;
 $('#auth').innerHTML = `<div class="ac">
  <button class="btn sm front-outline back-explore" type="button" onclick="publicView()">← Back to SkillZea</button>
  ${LOGO}<h2 tabindex="-1">Company/Startup Admin login</h2>
  <p class="mut">Use the email address SkillZea assigned to your opportunity.</p>
  <form id="recruiter-email-form">
   <label>Company email<input name="email" type="email" required maxlength="254" autocomplete="email"></label>
   <button class="btn" type="submit">Send OTP</button>
  </form>
  <form id="recruiter-code-form" hidden>
   <label>One-time code<input name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6,10}" required></label>
   <button class="btn" type="submit">Verify code</button>
  </form>
  <p id="recruiter-signin-status" role="status"></p></div>`;
 $('#auth h2').focus({preventScroll:true});
 const emailForm = $('#recruiter-email-form'), codeForm = $('#recruiter-code-form');
 const status = $('#recruiter-signin-status');
 let sentTo = '';
 emailForm.addEventListener('submit',async event=>{
  event.preventDefault();
  const email = emailForm.elements.email.value.trim().toLowerCase();
  const button = event.submitter;
  button.disabled = true;
  status.textContent = 'Sending your code…';
  try {
   const redirect = new URL('https://skillzea.in/');
   redirect.searchParams.set('portal','company');
   const {error} = await sb.auth.signInWithOtp({email,options:{emailRedirectTo:redirect.href}});
   if (error) {
    status.textContent = 'Could not send a code. Try again later or contact SkillZea.';
    return;
   }
   sentTo = email;
   codeForm.hidden = false;
   codeForm.elements.code.value = '';
   codeForm.elements.code.focus();
   button.textContent = 'Resend OTP';
   status.textContent = 'Check your inbox and spam folder, then enter the one-time code here.';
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
  } finally { button.disabled = false; }
 });
}

async function recruiterView(){
 $('#public-home').hidden = true;
 $('#auth').hidden = true;
 const app = $('#app');
 app.classList.remove('student-workspace');
 app.hidden = false;
 app.innerHTML = `<aside class="workspace-nav">${LOGO}
  <button type="button" onclick="logout()">${ic('out')}Log out</button></aside>
  <main class="workspace-main"><header class="workspace-heading"><p>SkillZea</p><h1>Company/Startup dashboard</h1></header>
  <section class="sec" id="recruiter-listings" aria-label="Your opportunity applicants"><p role="status">Loading assigned opportunities…</p></section></main>`;
 const panel = $('#recruiter-listings');
 const {data:listings,error} = await sb.rpc('recruiter_listings');
 if (!panel.isConnected) return;
 if (error || !listings?.length) {
  panel.innerHTML = `<p role="status">${error ? 'Could not load opportunities. Refresh and try again.'
   : 'No active opportunities for this sign-in. Sign in with the one-time code for the assigned address, or contact SkillZea.'}</p>`;
  return;
 }
 panel.innerHTML = `<label for="recruiter-listing">Company and role</label>
  <select id="recruiter-listing">${listings.map(row=>`<option value="${row.id}">${esc(row.company)} – ${esc(row.title)}</option>`).join('')}</select>
  <div id="recruiter-applicants"></div>`;
 const select = panel.querySelector('select'), output = panel.querySelector('#recruiter-applicants');

 async function showApplicants(){
  const listing = listings.find(row=>row.id===select.value);
  select.disabled = true;
  output.innerHTML = '<p role="status">Loading applicants…</p>';
  try {
   const applicants = [];
   let cursor = null;
   for (;;) {
    const {data,error:loadError} = await sb.rpc('recruiter_applicants',{listing_id:listing.id,after_id:cursor});
    if (loadError) throw loadError;
    if (!data.length) break;
    applicants.push(...data);
    cursor = data.at(-1).id;
   }
   applicants.sort((a,b)=>new Date(b.created_at)-new Date(a.created_at));
   output.innerHTML = `<h3>Applicants (${applicants.length})</h3>${applicants.length ? `
    <div class="table-scroll"><table><thead><tr><th>Applicant</th><th>Contact</th><th>Education</th><th>Application answer</th><th>Applied</th></tr></thead><tbody>
    ${applicants.map(row=>`<tr><td><strong>${esc(row.name)}</strong></td>
    <td>${esc(row.email)}<br>${esc(row.phone)}</td><td>${esc(row.college)}<br>${esc(row.course)}</td>
    <td><details class="application-answer"><summary>View answer</summary><p><strong>${esc(listing.application_question)}</strong></p><p>${esc(row.application_answer)}</p></details></td>
    <td>${row.created_at ? new Date(row.created_at).toLocaleDateString('en-IN') : ''}</td></tr>`).join('')}</tbody></table></div>`
    : '<p class="mut">No applications submitted on SkillZea for this listing yet.</p>'}`;
  } catch {
   output.innerHTML = '<p role="status">Could not load applicants. Refresh and try again.</p>';
  } finally { select.disabled = false; }
 }
 select.addEventListener('change',showApplicants);
 await showApplicants();
}

function manageRecruiter(id){
 const listing = A.o.find(item=>item.id===id);
 if (!listing?.application_question) return;
 const saved = A.recruiters.find(item=>item.opportunity_id===id);
 const modal = registrationDialog('Recruiter access',`<p>${esc(listing.company)} · ${esc(listing.title)}</p>
  <form class="registration-form">
   <label>Recruiter email<input name="email" type="email" required maxlength="254" value="${esc(saved?.recruiter_email)}"></label>
   <label class="recruiter-toggle"><input type="checkbox" name="access" ${saved?.access_enabled?'checked':''}> Enable recruiter access after payment is confirmed</label>
   <p class="mut">The assigned email can view applicants for this listing while access is enabled.</p>
   <button class="btn" type="submit">Save recruiter access</button><p class="form-feedback" role="status"></p>
  </form>`);
 const form = modal.querySelector('form.registration-form');
 form.addEventListener('submit',async event=>{
  event.preventDefault();
  const button = event.submitter;
  button.disabled = true;
  try {
   const {error} = await sb.from('opportunity_recruiters').upsert({
    opportunity_id:id,recruiter_email:form.elements.email.value.trim().toLowerCase(),access_enabled:form.elements.access.checked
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

