window.onerror=(m,u,l)=>{const t=document.getElementById('toast');if(t){t.textContent='Error: '+m+' (line '+l+')';t.classList.add('on')}};
const SB_URL='https://eyfvjclwqtkjclxmsvhh.supabase.co',SB_KEY='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImV5ZnZqY2x3cXRramNseG1zdmhoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTIxMjU5MzksImV4cCI6MjEwNzcwMTkzOX0._tct5s95gNwn_U59VP1uY5l8qVm1y7NmV8h747Wczxo';
// Supabase may return to the configured site URL when a redirect is not allowed.
if (new URLSearchParams(location.hash.slice(1)).get('type')==='magiclink') {
 const callback = new URL(location.href);
 callback.searchParams.set('portal','company');
 history.replaceState(null,'',callback);
}
const sb=supabase.createClient(SB_URL,SB_KEY),$=s=>document.querySelector(s),v=id=>$('#'+id)?.value.trim();
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const toast=m=>{const t=$('#toast');t.textContent=m;t.classList.add('on');setTimeout(()=>t.classList.remove('on'),3200)};
const LOGO='<div class="logo">SkillZea<small>Evolve.Learn.Conquer</small></div>';
let me,D={},resetEmail='',ATS_JD='';
const LINKS={ig:'https://instagram.com/skillzea_official',li:'https://www.linkedin.com/company/skillzea-india',wa:'https://chat.whatsapp.com/CLEUmVkfZhGC3XXPeUQKyZ'};
$('#public-contact').innerHTML = [
 ['Instagram', LINKS.ig], ['WhatsApp community', LINKS.wa], ['LinkedIn', LINKS.li],
 ['skillzeaindia@zohomail.com', 'mailto:skillzeaindia@zohomail.com']
].map(([label, url]) => `<a href="${url}" ${url.startsWith('https:') ? 'target="_blank" rel="noopener noreferrer"' : ''}>${label}</a>`).join('');

document.querySelectorAll('[data-social]').forEach(link=>{link.href=LINKS[link.dataset.social];});

function authView(m='login'){
 $('#public-home').hidden=true;$('#app').hidden=true;$('#auth').hidden=false;
 window.scrollTo(0,0);
 const F={
 login:`<h2>Welcome back</h2><label for="e">Email</label><input id=e type=email placeholder="Email" required autocomplete="email"><label for="p">Password</label><input id=p type=password placeholder="Password" required autocomplete="current-password"><button class="btn" type="submit">Log in</button><button class="text-button" type="button" onclick="authView('forgot')">Forgot password?</button><button class="text-button" type="button" onclick="authView('signup')">New here? Create an account</button><button class="text-button" type="button" onclick="companyLogin()">Company/Startup Admin login</button>`,
 signup:`<h2>Create your account</h2><label for="n">Full name</label><input id=n placeholder="Full name" required autocomplete="name"><label for="c">College name</label><input id=c placeholder="College name" autocomplete="organization"><label for="co">Course</label><input id=co placeholder="Course (e.g. BA Psychology)" autocomplete="off"><label for="ph">Phone number</label><input id=ph placeholder="Phone number" type=tel autocomplete="tel"><label for="e">Email</label><input id=e type=email placeholder="Email" required autocomplete="email"><label for="p">Password</label><input id=p type=password placeholder="Password (min 6 characters)" minlength=6 required autocomplete="new-password"><button class="btn" type="submit">Sign up</button><button class="text-button" type="button" onclick="authView('login')">Already registered? Log in</button>`,
 forgot:`<h2>Reset password</h2><p class=mut>We'll email you a one-time code.</p><label for="e">Email</label><input id=e type=email placeholder="Email" required autocomplete="email"><button class="btn" type="submit">Send code</button><button class="text-button" type="button" onclick="authView('login')">Back to login</button>`,
 reset:`<h2>Enter the code</h2><p class=mut>Check your email for the code.</p><label for="o">Code from email</label><input id=o placeholder="Code from email" inputmode=numeric required autocomplete="one-time-code"><label for="p">Password</label><input id=p type=password placeholder="New password" minlength=6 required autocomplete="new-password"><button class="btn" type="submit">Save new password</button>`};
 $('#auth').innerHTML=`<div class=ac><button class="btn sm front-outline back-explore" type=button onclick=publicView()>← Back to SkillZea</button>${LOGO}<br><form id="auth-form">${F[m]}</form></div>`;
 $('#auth h2').tabIndex = -1;
 $('#auth h2').focus({preventScroll:true});
 $('#auth-form').addEventListener('submit', async event => {
  event.preventDefault();
  const button = event.submitter;
  button.disabled = true;
  try { await {login, signup, forgot: sendOtp, reset: doReset}[m](); }
  finally { button.disabled = false; }
 });
}
async function login(){const{error}=await sb.auth.signInWithPassword({email:v('e'),password:$('#p').value});error?toast(error.message):boot()}
async function signup(){
 const{data,error}=await sb.auth.signUp({email:v('e'),password:$('#p').value,options:{emailRedirectTo:'https://skillzea.in/',data:{name:v('n'),college:v('c'),course:v('co'),phone:v('ph')}}});
 if(error)return toast(error.message);data.session?boot():(toast('Check your email to confirm, then log in'),authView('login'))}
async function sendOtp(){resetEmail=v('e');const{error}=await sb.auth.resetPasswordForEmail(resetEmail,{redirectTo:'https://skillzea.in/'});error?toast(error.message):(toast('Code sent'),authView('reset'))}
async function doReset(){
 let r=await sb.auth.verifyOtp({email:resetEmail,token:v('o'),type:'recovery'});if(r.error)return toast(r.error.message);
 r=await sb.auth.updateUser({password:$('#p').value});r.error?toast(r.error.message):(toast('Password updated'),boot())}
function publicView(){
 document.title='Peer Learning for College Students in India | SkillZea';
 const url = new URL(location.href);
 url.searchParams.delete('portal');
 if(isStudentPath(url.pathname)){url.pathname='/';url.hash='';}
 history.replaceState(null,'',url);
 $('#app').hidden=true;$('#auth').hidden=true;$('#public-home').hidden=false;
 window.scrollTo(0,0);
 $('#front-main').focus({preventScroll:true});
 if(typeof loadPublicMedia==='function')loadPublicMedia();
}
const logout=async()=>{
 const{error}=await sb.auth.signOut();
 if(error)return toast(error.message);
 me=null;D={};A={};ATS_JD='';$('#app').classList.remove('student-workspace');$('#app').replaceChildren();publicView();
};

async function boot(){
 const{data:{session}}=await sb.auth.getSession();
 if(new URLSearchParams(location.search).get('portal')==='company'){
  return session ? recruiterView() : companyLoginView();
 }
 if(!session){if(isStudentPath(location.pathname))authView('login');else if(typeof loadPublicMedia==='function')loadPublicMedia();return;}
 const{data:profile,error}=await sb.from('profiles').select('*').eq('id',session.user.id).single();
 if(error||!profile)return toast('Could not open your profile. Please try signing in again.');
 me=profile;
 if(me.status&&me.status!=='active'){
  await sb.auth.signOut();me=null;publicView();
  return toast('Your account is restricted. Please contact SkillZea for assistance.');
 }
 $('#public-home').hidden=true;$('#auth').hidden=true;$('#app').hidden=false;
 if(me.role==='admin'){if(isStudentPath(location.pathname))history.replaceState(null,'','/');return adminView();}
 const {data:teaching,error:teachingError}=await sb.from('batches')
  .select('id,course_name,start_date,duration,poster_path,poster_alt,archived_at').eq('classroom_mentor',me.id).order('start_date',{ascending:true});
 if(teachingError) toast('Could not load your teaching assignments.');
 if((teaching?.length || me.role==='mentor')&&!isStudentPath(location.pathname)) return mentorView(teaching||[]);
 return studentView();
}
const pub=async f=>{if(!f)return null;const p=Date.now()+'_'+f.name.replace(/[^\w.-]+/g,'_');const{error}=await sb.storage.from('public').upload(p,f);if(error){toast(error.message);return null}return sb.storage.from('public').getPublicUrl(p).data.publicUrl};
const openCv=async path=>{const w=window.open('','_blank');if(!w)return toast('Allow pop-ups to open your CV');w.opener=null;const{data,error}=await sb.storage.from('cvs').createSignedUrl(path,120);if(error||!data?.signedUrl){w.close();return toast(error?.message||'Could not open this CV')}w.location=data.signedUrl};
const ini=s=>esc((s||'?')[0].toUpperCase());
async function fetchAllRows(queryFactory,key='id'){
 const rows=[];let cursor=null;
 for(;;){
  let query=queryFactory().order(key,{ascending:true}).limit(500);
  if(cursor!==null)query=query.gt(key,cursor);
  const {data,error}=await query;
  if(error)return {data:null,error};
  if(!data?.length)break;
  rows.push(...data);
  cursor=data.at(-1)[key];
  if(data.length<500)break;
 }
 return {data:rows,error:null};
}
const newestFirst=result=>({...result,data:result.data?.sort((a,b)=>String(b.created_at||'').localeCompare(String(a.created_at||'')))});
const allNewest=factory=>fetchAllRows(factory).then(newestFirst);

/* ---------- STUDENT ---------- */
const IC={home:'<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/>',book:'<path d="M2 4h7a3 3 0 0 1 3 3v13a2 2 0 0 0-2-2H2z"/><path d="M22 4h-7a3 3 0 0 0-3 3v13a2 2 0 0 1 2-2h8z"/>',award:'<circle cx="12" cy="9" r="6"/><path d="M8.5 14L7 22l5-3 5 3-1.5-8"/>',briefcase:'<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13h18"/>',file:'<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>',msg:'<path d="M21 12a8 8 0 0 1-11.5 7.2L4 20l1-4.3A8 8 0 1 1 21 12z"/>',bell:'<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10 21a2 2 0 0 0 4 0"/>',search:'<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>',arrow:'<path d="M5 12h14M13 6l6 6-6 6"/>',mail:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',linkedin:'<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M8 10v7M8 7v.5M12 17v-4a2.5 2.5 0 0 1 5 0v4M12 10v7"/>',instagram:'<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><path d="M17.5 6.5v.5"/>',rocket:'<path d="M5 15c-1 1-1.5 4-1.5 4s3-.5 4-1.5M12 15l-3-3a22 22 0 0 1 2-4 12 12 0 0 1 11-5c0 3-1.5 8-5 11a22 22 0 0 1-4 2z"/><circle cx="16" cy="8" r="1"/>',chart:'<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',out:'<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',users:'<circle cx="9" cy="8" r="3.5"/><path d="M2 20a7 7 0 0 1 14 0M16 4.5a3.5 3.5 0 0 1 0 7M22 20a7 7 0 0 0-4-6"/>',down:'<path d="M6 9l6 6 6-6"/>',cal:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4M16 3v4M3 10h18"/>',check:'<path d="M5 12l5 5 9-10"/>',dl:'<path d="M12 3v12M7 10l5 5 5-5M4 21h16"/>'};
const ic=(n,c='')=>`<svg class="ic ${c}" viewBox="0 0 24 24">${IC[n]}</svg>`;
document.querySelectorAll('[data-front-icon]').forEach(icon=>{icon.innerHTML=ic(icon.dataset.frontIcon);});
const art=(c='#4ee6e0',w=200)=>`<svg viewBox="0 0 200 150" width="${w}" xmlns="http://www.w3.org/2000/svg"><ellipse cx="105" cy="130" rx="85" ry="12" fill="#fff" opacity=".6"/><path d="M52 130c0-30 14-46 40-46s40 16 40 46z" fill="${c}"/><circle cx="92" cy="58" r="22" fill="#f4cfa8"/><path d="M68 56c-2-24 18-32 34-26 14 5 18 18 14 28-6-10-16-14-26-12-8 2-14 6-22 10z" fill="#1d2b2e"/><rect x="78" y="92" width="76" height="40" rx="5" fill="#16282c"/><path d="M116 104l8 9-8 9-8-9z" fill="${c}"/><rect x="66" y="132" width="100" height="6" rx="3" fill="#0d2a2f"/></svg>`;
const hd=(i,t)=>`<h3><span class=ht><i class=hi>${ic(i)}</i>${t}</span></h3>`;
async function studentView(){
 $('#app').style.display='';
 F='All';
 const q=(t,o)=>sb.from(t).select(o||'*').order('created_at',{ascending:false});
 const userId=me.id;
 const[a,b,c,d,e,f,g,h,j]=await Promise.all([allNewest(()=>sb.from('opportunities').select('*')),q('batches'),q('updates').limit(3),allNewest(()=>sb.from('cvs').select('*').eq('user_id',me.id)),allNewest(()=>sb.from('applications').select('*,opportunities(title,company),cvs(name)').eq('user_id',me.id)),allNewest(()=>sb.from('enrollments').select('*,batches(*)').eq('user_id',userId)),allNewest(()=>sb.from('certificates').select('*,batches(course_name)').eq('user_id',userId)),sb.from('batch_payment_orders').select('batch_id').eq('user_id',userId),sb.from('batch_registrations').select('batch_id').eq('user_id',userId)]);
 if(me?.id!==userId)return;
 if([a,b,c,d,e,f,g,h,j].some(result=>result.error)) toast('Some student dashboard data could not be loaded.');
 D={opps:a.data||[],batches:b.data||[],ups:c.data||[],cvs:(d.data||[]).filter(x=>x.user_id===me.id),apps:e.data||[],enr:(f.data||[]).filter(x=>x.user_id===me.id),certs:g.data||[],paymentOrders:new Set((h.data||[]).map(o=>o.batch_id)),registrations:new Set((j.data||[]).map(o=>o.batch_id))};
 const nm=esc((me.name||'Student').split(' ')[0]),stat=(h,i,n,l)=>`<a class=stat2 href="${h}" data-student-route="${studentPage(h)}"><i class=ib>${ic(i)}</i><b>${n}</b><span class=lbl>${l}<i class=ca>${ic('arrow')}</i></span></a>`;
 $('#app').innerHTML=`<aside>${LOGO}<div style="height:14px"></div>
 ${D.batches.some(batch=>batch.classroom_mentor===me.id)||me.role==='mentor'?'<button class="btn" onclick="openMentorDashboard()">Mentor dashboard</button>':''}
 ${Object.entries(STUDENT_PAGES).map(([key,page])=>`<a href="${studentUrl(key)}" data-student-route="${key}">${ic(page.icon)}${page.title}</a>`).join('')}
 <div class="student-nav-bottom"><button class="student-logout" type="button" onclick="logout()">${ic('out')} Log out</button></div></aside>
 <main id=top class="student-main"><header class="student-top"><div class="student-top-title"><span class="student-eyebrow">SkillZea student portal</span><h1 id="student-title" tabindex="-1">Dashboard</h1></div>
 <div class="student-top-user"><div class=av>${ini(me.name)}</div><span>${nm}</span><button type="button" class="btn dk sm" onclick="logout()">${ic('out')} Log out</button></div></header>
 <div class="student-search" hidden><div class=sr>${ic('search')}<input aria-label="Search this page" placeholder="Search courses or internships..." oninput="find(this.value)"></div></div>
 ${D.ups.length?`<div class=news><b>New</b>${D.ups.map(u=>`<span>${esc(u.text)}</span>`).join(' • ')}</div>`:''}
 <div class="student-content grid"><div>
  <div class=hero><div><h1>Hey ${nm},<br>Keep going!</h1><p>Every course, every step, brings you closer to your bigger dreams.</p></div><div class=hart><span class=hw>Learn<br>Grow<br>Achieve</span>${art('#4ee6e0',230)}</div></div>
  <div class=sec id=mine>${hd('book','My Enrolled Batches')}<div class=cards>${D.enr.map(enrCard).join('')||'<p class=mut>You are not enrolled in a batch yet. Check upcoming batches below.</p>'}</div></div>
  <div class=sec id=batches>${hd('rocket','Upcoming Batches')}<div class=cards id=bl>${upcomingBatches(D.batches).map(batch=>batchCard(batch)).join('')||'<p class=mut>No batch announced yet. Check back soon!</p>'}</div>${archivedRegistrationBatches(D).length?`<h3>Previous registrations</h3><div class=cards>${archivedRegistrationBatches(D).map(batch=>batchCard(batch)).join('')}</div>`:''}</div>
  <div class=sec id=opps>${hd('briefcase','Internships & Opportunities')}<div class=tabs>${['All','LinkedIn','Employer','Paid','Stipend','Unpaid','Not specified'].map(x=>`<button class="${x==='All'?'on':''}" onclick="setF('${x}',this)">${x}</button>`).join('')}</div><div class="li-feed" id=ol>${oppList()}</div></div>
 </div><div>
  <div class=stats style="grid-template-columns:repeat(3,1fr);margin-bottom:18px">${stat(studentUrl('batches'),'book',D.enr.length,'Enrolled Batches')}${stat(studentUrl('certificates'),'award',D.certs.length,'Certificates Earned')}${stat(studentUrl('applications'),'briefcase',D.apps.length,'Applied Internships')}</div>
  <div class=sec id=certs>${hd('award','My Certificates')}<div class=cgrid>${D.certs.map(c=>`<div class=cert><div class=top><div class=ci>${ic('award')}</div><div><b>${esc(c.title)}</b><br><small class=mut>Issued on ${new Date(c.issued_on).toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'})}</small></div></div><button class="btn dk sm" onclick="classroom.certificate('${c.id}')" ${c.pdf_path?'':'disabled'}>${c.pdf_path?'Download PDF':'PDF pending'}</button></div>`).join('')||'<p class=mut style="grid-column:1/-1">Certificates approved and issued by SkillZea will appear here.</p>'}</div></div>
  <div class=promo><div class=pt><div class=hand>Turn<br>Your Learning<br>Into<br><span class=hl>Opportunities</span></div>${art('#7db7f2',160)}</div><div class=pf><div>${ic('rocket')}<span>Learn<br>From Experts</span></div><div>${ic('briefcase')}<span>Get Industry<br>Ready</span></div><div>${ic('chart')}<span>Build Your<br>Future</span></div></div></div>
  <div class=sec id=cvs>${hd('file','CV Studio & ATS-style Review')}
  <div class=ats-panel>
   <label for=atsjd>Job description <span class=mut>(optional)</span></label>
   <textarea id=atsjd maxlength=16000 oninput="ATS_JD=this.value" placeholder="Paste the job requirements to check keyword coverage">${esc(ATS_JD)}</textarea>
   <p class=ats-help>Choose Check ATS score next to a saved CV. Leave this field empty for a general review.</p>
  </div>
  <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><input type=file id=cvf accept=".pdf,application/pdf" style="max-width:360px"><button class="btn sm" id="cv-upload-button" onclick=upCv()>Upload PDF CV</button></div>
  <p class=ats-help>For reliable text extraction, upload a selectable-text PDF. Scanned image PDFs may not be readable. DOC/DOCX uploads are not supported by this browser-based reviewer.</p>
  <div id="saved-cv-list" style="margin-top:10px">${D.cvs.map(cvRow).join('')||'<p class=mut>Upload your first CV to get started.</p>'}</div>
 </div>
  <div class=sec id=apps>${hd('check','My Applications')}<div class="recruiter-toolbar"><p class="mut">Track your SkillZea applications and company decisions.</p><button class="btn sm dk" type="button" onclick="refreshStudentApplications(true)">Refresh status</button></div><div id="student-application-list">${studentApplicationsMarkup()}</div></div>
 </div></div>
 <div class=sec id=about><h3>About, Contact & Community</h3><div class=foot>
  <a href="mailto:skillzeaindia@zohomail.com">${ic('mail')}Contact us</a><a href="#about" onclick="toast('SkillZea: Evolve. Learn. Conquer.')">${ic('info')}About us</a>
  <a target=_blank rel=noopener href="${LINKS.li}">${ic('linkedin')}Our LinkedIn page</a><a target=_blank rel=noopener href="${LINKS.ig}">${ic('instagram')}Instagram page</a><a target=_blank rel=noopener href="${LINKS.wa}">${ic('msg')}WhatsApp community</a></div></div></main>`;
 setupStudentPages();
}
const enrCard=e=>{const b=e.batches||{},p=e.progress||0;return `<div class=bcard><div class=ban2><span>${esc(b.course_name)}</span>${ic('chart')}</div><b>${esc(b.course_name)}</b><br><small class=mut>Batch ${new Date(b.start_date||e.created_at).getFullYear()}</small><div class=pr><div class=bar><i style="width:${p}%"></i></div><small>${p}%</small></div><button class="btn sm" onclick="classroom.open('${b.id}')">Open classroom</button> ${b.learn_link?`<button class="btn sm" onclick="openLearningLink('${b.id}')">Continue Learning ${ic('arrow')}</button>`:''}</div>`};
function openLearningLink(id){
 const link=D.enr.find(e=>e.batches?.id===id)?.batches?.learn_link;
 try {
  const url=new URL(link);
  if(!['https:','http:'].includes(url.protocol)) throw new Error();
  window.open(url.href,'_blank','noopener,noreferrer');
 } catch { toast('This learning link is unavailable'); }
}
function webUrl(value) {
 try {
  const url = new URL(value);
  return ['http:', 'https:'].includes(url.protocol) ? url.href : '';
 } catch { return ''; }
}
const upcomingBatches = batches => batches.filter(batch=>!batch.archived_at);
const archivedRegistrationBatches = data => data.batches.filter(batch=>batch.archived_at && (data.paymentOrders?.has(batch.id)||data.registrations?.has(batch.id)) && !data.enr.some(e=>e.batch_id===batch.id));
const batchCard = (batch, actions) => {
 const cv = webUrl(batch.mentor_cv_url), form = webUrl(batch.form_link);
 const native = batch.registration_fee != null;
 const fee = native ? (Number(batch.registration_fee) ? money(batch.registration_fee) : 'Free') :
  (batch.price ? (Number.isFinite(Number(batch.price)) ? money(batch.price) : esc(batch.price)) : '');
 const enrolled = (D.enr || []).some(item => item.batch_id === batch.id);
 const register = enrolled ? '<span class="pill">Enrolled</span>' : ((!batch.archived_at&&native) || D.paymentOrders?.has(batch.id) || D.registrations?.has(batch.id))
  ? `<button class="btn" type="button" onclick="openRegistration('${batch.id}')">${D.registrations?.has(batch.id)?'View registration status':D.paymentOrders?.has(batch.id)?'Resume registration':'Register for batch'} ${ic('arrow')}</button>`
  : form && !batch.archived_at ? `<a class="btn" href="${esc(form)}" target="_blank" rel="noopener noreferrer">Enroll now ${ic('arrow')}</a>`
  : '<span class="mut">Registration closed</span>';
 return `<article class="bcard">${batch.poster_path?imageTag(batch.poster_path,batch.poster_alt||batch.course_name):''}<div class="ban2"><span>${esc(batch.course_name)}</span>${ic('book')}</div>
  ${batch.archived_at?'<p class="mut"><span class="pill">Archived</span> Closed to new registrations.</p>':''}
  ${batch.mentor_name ? `<p class="mut">Mentor: ${esc(batch.mentor_name)}</p>` : ''}
  <p class="mut">${[esc(batch.duration),fee,batch.start_date ? 'Starts '+esc(batch.start_date) : ''].filter(Boolean).join(' · ')}</p>
  ${batch.mentor_about ? `<p class="mut">${esc(batch.mentor_about)}</p>` : ''}
  ${cv ? `<a class="lnk" href="${esc(cv)}" target="_blank" rel="noopener noreferrer">Mentor CV</a>` : ''}
  <div class="action-row">${actions ?? register}</div></article>`;
};
const alreadyApplied = opportunity => D.apps.some(app => app.opportunity_id===opportunity.id && (!opportunity.application_question || app.application_answer != null));
const oppRow=o=>{if(isExternalJDOpportunity(o))return linkedinCard(o);const app=D.apps.find(a=>a.opportunity_id===o.id&&(!o.application_question||a.application_answer!=null));const ap=!!app;return `<div class=row><div class=lg>${o.logo_url?`<img width="44" height="44" loading="lazy" class=lg alt="" src="${esc(o.logo_url)}">`:ini(o.company)}</div><div class=g><b>${esc(o.title)}</b>${(Date.now()-new Date(o.created_at))<6048e5?' <span class=pill style="background:#5eeae4">New</span>':''}<br><small class=mut>${esc(o.company)} • ${esc(o.location)}</small></div><span class=dur>${ic('cal')}${esc(o.duration)}</span><span class=pill>${esc(o.pay_type)}</span>${ap?`<div class="applied-indicator">${applicationBadge(app)}<a class="text-button" href="/dashboard/applications/" data-student-route="applications">View application</a></div>`:!o.application_question&&!webUrl(o.apply_link)?'<span class="mut">Applications unavailable</span>':`<button class="btn sm" onclick="applyOpen('${o.id}')">Apply Now ${ic('arrow')}</button>`}</div>`};
const cvRow=c=>`<div class=row data-cv-result="${c.id}"><div class=g>
 <button class="btn sm" type=button onclick="openSavedCv('${c.id}')">${esc(c.name)}</button>
 ${c.ats_score!=null?`<div class=ats-result><span class=mini-label>CV review score</span> <strong class=ats-score>${esc(c.ats_score)}/100</strong>
 <button class="btn sm" type=button onclick="showAtsDetails('${c.id}')">View score breakdown</button></div>`:''}
 </div><button class="btn sm dk review-trigger" type=button onclick="ats('${c.id}',this)">${c.ats_score==null?'Check ATS score':'Check again'}</button>
 <button class="btn sm" type=button onclick="delCv('${c.id}')">Delete</button></div>`;
function openSavedCv(id){const file=D.cvs.find(c=>c.id===id);if(file)openCv(file.path)}

let F='All';
const oppList=(t='')=>{t=t.toLowerCase();const ap=alreadyApplied;return D.opps.filter(o=>(F==='All'||(F==='LinkedIn'?isLinkedInOpportunity(o):F==='Employer'?isCareerOpportunity(o):o.pay_type===F))&&[o.title,o.company,o.location,o.work_mode].filter(Boolean).join(' ').toLowerCase().includes(t)).sort((a,b)=>ap(a)-ap(b)).map(oppRow).join('')||'<p class=mut>No opportunities found.</p>'};
function setF(x,b){F=x;b.parentNode.querySelectorAll('button').forEach(y=>y.classList.remove('on'));b.classList.add('on');$('#ol').innerHTML=oppList($('.student-search input')?.value||'')}
function find(t){t=t.toLowerCase();$('#ol').innerHTML=oppList(t);$('#bl').innerHTML=upcomingBatches(D.batches).filter(b=>((b.course_name||'')+' '+(b.mentor_name||'')).toLowerCase().includes(t)).map(batch=>batchCard(batch)).join('')}
let cvUploadInProgress=false;
async function upCv(){
 if(cvUploadInProgress)return;
 const input=$('#cvf'),button=$('#cv-upload-button'),f=input?.files[0],userId=me?.id;
 if(!f||!userId)return toast('Choose a PDF file first');
 if(f.type!=='application/pdf'&&!f.name.toLowerCase().endsWith('.pdf'))return toast('Please upload a PDF CV.');
 if(!f.size||f.size>5*1024*1024)return toast('Please choose a PDF under 5 MB.');
 cvUploadInProgress=true;button.disabled=true;button.textContent='Uploading…';
 const path=`${userId}/${crypto.randomUUID()}_${f.name.replace(/[^\w.-]+/g,'_').slice(0,100)}`;
 try {
  const header=new TextDecoder().decode(await f.slice(0,1024).arrayBuffer());
  if(!header.includes('%PDF-'))throw new Error('This file does not appear to be a PDF.');
  if(me?.id!==userId)return;
  let r=await sb.storage.from('cvs').upload(path,f,{contentType:'application/pdf',upsert:false});
  if(r.error)throw r.error;
  r=await sb.from('cvs').insert({user_id:userId,name:f.name,path}).select('*').single();
  if(r.error){await sb.storage.from('cvs').remove([path]);throw r.error;}
  if(me?.id!==userId)return;
  D.cvs.unshift(r.data);
  const list=$('#saved-cv-list');if(list)list.innerHTML=D.cvs.map(cvRow).join('');
  if(input.isConnected)input.value='';
  toast('CV uploaded successfully');
 }catch(error){toast(error.message||'Upload failed. Please try again.');}
 finally{cvUploadInProgress=false;button.disabled=false;button.textContent='Upload PDF CV';}
}
function applyOpen(id){
 const opportunity = D.opps.find(item=>item.id===id);
 if (!opportunity || document.querySelector('.registration-dialog[open]')) return;
 if(isLinkedInOpportunity(opportunity))return openLinkedInJD(opportunity);
 if(isCareerOpportunity(opportunity))return openLinkedInJD(opportunity);
 const question = opportunity.application_question;
 const destination = webUrl(opportunity.apply_link);
 if (!question && !destination) return toast('The application link is unavailable.');
 if (alreadyApplied(opportunity)) return toast('You have already applied here.');
 const dialog = registrationDialog('Apply for '+opportunity.title,`<p>${esc(opportunity.company)}</p>
  ${D.cvs.length ? `<form class="registration-form">
   <label>Choose your CV<select name="cv" required>${D.cvs.map(cv=>`<option value="${cv.id}">${esc(cv.name)}</option>`).join('')}</select></label>
   ${question ? `<p class="mut">Your saved CV, application answer, contact and education details will be shared only with the assigned SkillZea recruiter for this opportunity. You can reuse the same CV for other applications.</p>
    <label>${esc(question)}<textarea name="answer" rows="5" maxlength="2000" required></textarea></label>`
    : '<p class="mut">SkillZea saves a record of your application. Complete the company’s form in the new tab.</p>'}
   <button class="btn" type="submit">${question ? 'Submit application' : 'Continue to company form'}</button>
   <p class="form-feedback" role="status"></p>
  </form>` : `<p>Upload a PDF CV to your profile before applying.</p><a class="btn" href="/dashboard/cvs/" data-student-route="cvs" onclick="this.closest('dialog').close()">Go to My CVs</a>`}`);
 const form = dialog.querySelector('form.registration-form');
 if (!form) return;
 form.addEventListener('submit', async event=>{
  event.preventDefault();
  const values = new FormData(form);
  const answer = values.get('answer')?.trim();
  const feedback = form.querySelector('.form-feedback');
  if (question && !answer) {
   feedback.textContent = 'Enter your answer before submitting.';
   return;
  }
  const popup = question ? null : window.open('', '_blank');
  if (!question && !popup) {
   feedback.textContent = 'Allow pop-ups to open the company form.';
   return;
  }
  if (popup) popup.opener = null;
  const button = event.submitter;
  button.disabled = true;
  try {
   const {error} = await sb.from('applications').insert({
    user_id:me.id, opportunity_id:id, cv_id:values.get('cv'), ...(question ? {application_answer:answer} : {})
   });
   if (error) {
    popup?.close();
    if (error.code==='23505') {
     dialog.close();
     toast('You have already applied here.');
     await studentView();
     return;
    }
    feedback.textContent = 'Could not submit your application. Refresh and try again.';
    return;
   }
   if (popup) popup.location = destination;
   toast(question ? 'Application submitted. Find it under My Applications.' : 'Complete your application in the company form.');
   await studentView();
   dialog.close();
   navigateStudent('applications');
  } finally { button.disabled = false; }
 });
}
async function delCv(id){const c=D.cvs.find(x=>x.id===id);if(!c)return;const used=D.apps.some(a=>a.cv_id===id);if(!confirm(used?'Delete this CV? Companies reviewing applications that used it will no longer be able to open it. Your application history and statuses will remain.':'Delete this CV? This cannot be undone.'))return;
 const{error}=await sb.from('cvs').delete().eq('id',id);if(error)return toast(error.message);
 const{error:storageError}=await sb.storage.from('cvs').remove([c.path]);
 if(storageError)toast('CV record deleted, but its file could not be removed: '+storageError.message);else toast('CV deleted');
 studentView()}
function reviewMarkup(review) {
 const terms=(label,list)=>list.length?`<h4>${label}</h4><p class="review-terms">${list.map(esc).join(', ')}</p>`:'';
 return `<h3>${esc(review.score)}/100</h3>
 <p>${review.matched.length||review.missing.length?'Job-targeted CV review':'General CV review'} · ${esc(review.words)} words reviewed</p>
 <dl class="review-points">${review.breakdown.map(([label,points,max])=>`<div><dt>${esc(label)}</dt><dd>${esc(points)}/${esc(max)}</dd></div>`).join('')}</dl>
 ${terms('Matched job keywords',review.matched)}
 ${terms('Job keywords to check',review.missing)}
 <h4>Suggested improvements</h4>
 ${review.tips.length?`<ul>${review.tips.map(tip=>`<li>${esc(tip)}</li>`).join('')}</ul>`:'<p>No major gaps flagged by these checks.</p>'}`;
}

$('#public-review-form').addEventListener('submit', async event => {
 event.preventDefault();
 const submit=event.currentTarget.querySelector('button[type="submit"]');
 const result=$('#public-review'), status=$('#public-error');
 const file=$('#public-cv').files[0], pasted=v('public-text'), description=v('public-jd');
 status.hidden=true;result.hidden=true;result.replaceChildren();submit.disabled=true;submit.textContent='Checking…';
 try{
  if(!file&&!pasted)throw new Error('Select a PDF or paste your CV text.');
  if(file&&pasted)throw new Error('Choose one CV input. Remove the PDF or clear the pasted text.');
  if(file&&file.type!=='application/pdf'&&!file.name.toLowerCase().endsWith('.pdf'))throw new Error('Choose a PDF file or paste your CV text.');
  let review;
  try{review=cvReview.analyze(file?await cvReview.extract(file):pasted,description)}
  catch(error){if(file)$('#public-paste').open=true;throw error}
  result.innerHTML=reviewMarkup(review);result.hidden=false;
  result.setAttribute('tabindex','-1');result.focus();
 }catch(error){status.textContent=error.message||'Could not read this CV. Try pasting your CV text.';status.hidden=false}
 finally{submit.disabled=false;submit.textContent='Check my score'}
});

let cvReviewInProgress=false;
async function ats(id,btn){
 if(cvReviewInProgress)return toast('Please wait for your current CV review to finish.');
 const c=D.cvs.find(item=>item.id===id);
 if(!c)return toast('CV not found.');
 const old=btn.textContent, userId=me.id;
 const description=$('#atsjd')?.value.trim()??ATS_JD;
 ATS_JD=description;
 cvReviewInProgress=true;btn.textContent='Checking…';btn.disabled=true;
 try{
  const{data,error}=await sb.storage.from('cvs').download(c.path);
  if(error)throw error;
  const review=cvReview.analyze(await cvReview.extract(data),description);
  if(me?.id!==userId)return;
  const {data:saved,error:saveError}=await sb.from('cvs')
   .update({ats_score:review.score,ats_feedback:JSON.stringify(review)}).eq('id',id).eq('user_id',userId).select('id').maybeSingle();
  if(saveError)throw saveError;
  if(!saved)throw new Error('This CV is no longer available.');
  if(me?.id!==userId)return;
  c.ats_score=review.score;c.ats_feedback=JSON.stringify(review);
  const row=btn.closest('[data-cv-result]');
  if(row?.isConnected){row.outerHTML=cvRow(c);showAtsDetails(id)}
  toast('CV review saved.');
 }catch(error){toast(error.message||'Could not review this CV.')}
 finally{cvReviewInProgress=false;btn.textContent=old;btn.disabled=false}
}

function showAtsDetails(id){
 const c=D.cvs.find(item=>item.id===id);
 if(!c)return;
 const review=cvReview.saved(c.ats_feedback);
 const dialog=document.createElement('dialog');
 dialog.className='review-output';
 dialog.style.cssText='width:min(610px,calc(100% - 28px));max-height:85vh;color:var(--ink);';
 dialog.setAttribute('aria-label','CV review details');
 dialog.innerHTML=`<p class="mut">${esc(c.name)}</p>${review?reviewMarkup(review):`<h3>${esc(c.ats_score)}/100</h3><p>${esc(c.ats_feedback||'Run a new check to see the score breakdown.')}</p>`}
 <p class="ats-help">Employers use their own ATS screening criteria.</p>
 <form method="dialog"><button class="btn dk">Close</button></form>`;
 dialog.addEventListener('close',()=>dialog.remove());
 document.body.append(dialog);dialog.showModal();
}

/* ---------- ADMIN ---------- */
const tabs={ov:['chart','Overview'],users:['users','Students'],apps:['check','Applications'],exports:['file','Applicant Exports'],reminders:['bell','Review Reminders'],opps:['briefcase','Opportunities'],batches:['book','Courses'],flyers:['file','Homepage flyers'],reg:['check','Registrations'],enr:['award','Enrollments & Certificates'],ups:['bell','Updates']};
let A={};
const st=(n,l)=>`<div class=stat><span>${l}</span><b>${n}</b></div>`;
const U=id=>A.profileById?.get(id)||{};
const groupBy=(rows,field)=>{const map=new Map();for(const row of rows){const key=row[field];if(!map.has(key))map.set(key,[]);map.get(key).push(row);}return map;};
const cvLink=c=>c?`<button class="text-button" type="button" data-cv-path="${esc(c.path)}" onclick="openCv(this.dataset.cvPath)">${esc(c.name)}</button>`:'<span class=mut>deleted</span>';
let adminRequest=0;
async function adminView(t='ov',opportunityId=''){
 const request=++adminRequest,userId=me?.id;
 if(me?.role!=='admin')return;
 $('#app').classList.remove('student-workspace');
 $('#app').style.display='';
 $('#app').innerHTML=`<aside class="workspace-nav">${LOGO}
 ${Object.entries(tabs).map(([key,[icon,label]])=>`<button type="button" ${key===t?'aria-current="page"':''} onclick="adminView('${key}')">${ic(icon)}${label}</button>`).join('')}
 <button type="button" onclick="logout()">${ic('out')}Log out</button></aside>
 <main class="workspace-main"><header class="workspace-heading"><p>SkillZea Admin</p><h1>${tabs[t][1]}</h1></header><div id="ab"><p role="status">Loading…</p></div></main>`;
 const B=$('#ab');
 // Fetch only the data the selected tab needs. Never download all CVs/profiles
 // for overview, registrations, exports or unrelated actions.
 const blank={data:[],error:null},q=(enabled,table,columns='*')=>enabled?allNewest(()=>sb.from(table).select(columns)):Promise.resolve(blank);
 const profileNeeded=['users','batches','enr'].includes(t);
 const pQuery=profileNeeded?fetchAllRows(()=>sb.from('profiles').select('id,name,college,course,phone,email,status,role').neq('role','admin')).then(r=>({...r,data:r.data?.sort((a,b)=>String(a.name).localeCompare(String(b.name)))})):Promise.resolve(blank);
 const appQuery=t==='ov'?sb.from('applications').select('user_id,created_at,opportunities(title,company),profiles(name)').order('created_at',{ascending:false}).limit(5):
  q(['users','apps','opps','reminders'].includes(t),'applications',t==='apps'?'*,opportunities(title,company),cvs(name,path),profiles(name,college,phone)':t==='users'?'id,user_id,opportunities(title)':t==='reminders'?'id,opportunity_id,application_status,application_answer,created_at,status_updated_at':'id,opportunity_id');
 const counts=t==='ov'?Promise.all([
  sb.from('profiles').select('id',{count:'exact',head:true}).neq('role','admin'),
  sb.from('batches').select('id',{count:'exact',head:true}).is('archived_at',null),
  sb.from('enrollments').select('id',{count:'exact',head:true}),
  sb.from('applications').select('id',{count:'exact',head:true})]):Promise.resolve([]);
 const [p,c,a,o,b,u,en,ce,stats]=await Promise.all([pQuery,q(t==='users','cvs','id,user_id,name,path,ats_score'),appQuery,
  q(['opps','exports','reminders'].includes(t),'opportunities'),q(['batches','enr'].includes(t),'batches'),
  q(t==='ups','updates'),q(t==='enr','enrollments'),q(t==='enr','certificates'),counts]);
 if(request!==adminRequest||me?.id!==userId||!B.isConnected)return;
 A={p:p.data||[],c:c.data||[],a:a.data||[],o:o.data||[],b:b.data||[],u:u.data||[],e:en.data||[],ce:ce.data||[]};
 A.profileById=new Map(A.p.map(profile=>[profile.id,profile]));
 A.cvsByUser=groupBy(A.c,'user_id');A.appsByUser=groupBy(A.a,'user_id');A.appsByOpportunity=groupBy(A.a,'opportunity_id');
 if([p,c,a,o,b,u,en,ce,...stats].some(result=>result.error))toast('Some dashboard data could not be loaded.');
 B.replaceChildren();
 if(t==='reminders')return reminderAdminView(B);
 if(t==='ov'){
  B.innerHTML=`<div class="workspace-stats">${st(stats[0]?.count??'–','Accounts')}${st(stats[1]?.count??'–','Courses')}${st(stats[2]?.count??'–','Enrollments')}${st(stats[3]?.count??'–','Applications')}</div>
   <div class="sec"><h3>Manage SkillZea</h3><div class="action-row">
    <button class="btn" onclick="adminView('batches')">Manage courses</button>
    <button class="btn dk" onclick="adminView('reg')">Review registrations</button>
    <button class="btn dk" onclick="adminView('opps')">Manage opportunities</button>
   </div></div>
   <div class="sec"><h3>Recent applications</h3>${A.a.slice(0,5).map(y=>`<div class="row"><div class="g"><b>${esc(y.profiles?.name||U(y.user_id).name)}</b> · ${esc(y.opportunities?.title)}<br><small class="mut">${esc(y.opportunities?.company)}</small></div></div>`).join('')||'<p class="mut">No applications yet.</p>'}</div>`;
 }
 if(t==='reg') await renderRegistrations(B);
 if(t==='flyers') return renderFlyers(B);
 if(t==='users'){
  B.innerHTML=`<div class=sec><div style="display:flex;gap:10px;margin-bottom:10px"><input id=sq placeholder="Search by name, college, course, phone or email..." oninput="userRows(this.value)" style="margin:0"><button class="btn dk" style="white-space:nowrap" onclick="exportCsv()">Export CSV</button></div><div style="overflow:auto"><table><thead><tr><th>Student</th><th>College / Course</th><th>Contact</th><th>CVs (ATS)</th><th>Applied to</th><th>Status / Action</th></tr></thead><tbody id=ur></tbody></table></div><div id="user-pagination" class="action-row"></div></div>`;userRows('')}
 if(t==='apps'){
  B.innerHTML=`<div class=sec style="overflow:auto"><table><tr><th>Student</th><th>College</th><th>Opportunity</th><th>CV used</th><th>Response</th><th>Application status</th><th>Applied (IST)</th></tr>${A.a.map(y=>{const s=y.profiles||U(y.user_id);return `<tr><td><b>${esc(s.name)}</b><br><small class=mut>${esc(s.phone)}</small></td><td>${esc(s.college)}</td><td>${esc(y.opportunities?.title)}<br><small class=mut>${esc(y.opportunities?.company)}</small></td><td>${cvLink(y.cvs)}</td><td>${y.application_answer != null ? `<details class="application-answer"><summary>View answer</summary><p>${esc(y.application_answer)}</p></details>` : '<span class="mut">External form</span>'}</td><td>${applicationBadge(y)}${y.status_updated_at?`<br><small class='mut'>Updated ${esc(applicationDate(y.status_updated_at))}</small>`:''}</td><td>${esc(applicationDate(y.created_at))}</td></tr>`}).join('')}</table></div>`}
 if(t==='exports'){
  const exportable=A.o.filter(item=>!isExternalJDOpportunity(item));
  B.innerHTML=`<section class="sec" aria-labelledby="applicant-export-title">
   <h3 id="applicant-export-title">Download applicants by opportunity</h3>
   <p class="mut">Choose a listing to download a CSV you can share with that company. Imported applications are completed externally.</p>
   ${exportable.length ? `<form id="applicant-export-form" class="workspace-form">
    <label>Company and role<select name="opportunity" required>
     <option value="">Choose a listing</option>
     ${exportable.map(item=>`<option value="${item.id}" ${item.id===opportunityId?'selected':''}>${esc(item.company)} – ${esc(item.title)}${item.created_at ? ' · '+new Date(item.created_at).toLocaleDateString('en-IN') : ''}</option>`).join('')}
    </select></label>
    <div class="action-row"><button class="btn" type="submit">Download applicant CSV</button></div>
   </form><p class="mut" id="applicant-export-feedback" role="status"></p>` : '<p>No opportunities available to export.</p>'}
  </section>`;
  $('#applicant-export-form')?.addEventListener('submit',exportApplicants);
 }
 if(t==='opps'){
  const assignments = await fetchAllRows(()=>sb.from('opportunity_recruiters').select('opportunity_id,recruiter_email,access_enabled,reminders_enabled,last_reminder_at'),'opportunity_id');
  if (!B.isConnected) return;
  if(request!==adminRequest||!B.isConnected)return;
  A.recruiters = assignments.data || [];
  if (assignments.error) toast('Could not load recruiter assignments.');
  B.innerHTML=`${linkedinAdminMarkup()}<div class="sec"><h3>Add opportunity manually</h3><form class="workspace-form" onsubmit="event.preventDefault();addOpp(this)">
   <label>Role title<input id="ti" required></label><label>Company name<input id="co" required></label>
   <label>Location<input id="lo" placeholder="Remote or city" required></label><label>Duration<input id="du" placeholder="e.g. 3 months" required></label>
   <label>Pay type<select id="pt"><option>Paid</option><option>Stipend</option><option>Unpaid</option></select></label>
   <label>Company logo<input type="file" id="lg" accept="image/*"></label>
   <label>Application method<select id="application-method" onchange="setOpportunityMethod()"><option value="native">Apply on SkillZea</option><option value="external">External company form</option></select></label>
   <label id="question-field">Applicant question<input id="application-question" maxlength="240" value="Why are you interested in this opportunity?" required></label>
   <label id="link-field" hidden>Company form URL<input type="url" id="al" disabled></label>
   <label id="recruiter-email-field">Recruiter email <span class="mut">(optional)</span><input type="email" id="listing-recruiter-email" maxlength="254"></label>
   <label class="recruiter-toggle" id="recruiter-access-field"><input type="checkbox" id="listing-recruiter-access"> Enable recruiter access after payment is confirmed</label>
   <div><button class="btn" type="submit">Publish opportunity</button></div>
  </form></div><div class="sec"><h3>Live opportunities</h3>
   ${A.o.map(x=>`<div class="row"><div class="lg">${x.logo_url?`<img width="44" height="44" loading="lazy" class="lg" src="${esc(x.logo_url)}" alt="">`:ini(x.company)}</div><div class="g"><b>${esc(x.title)}</b><br><small class="mut">${esc(x.company)} · ${esc(x.duration)} · ${esc(x.pay_type)} · ${isLinkedInOpportunity(x)?'LinkedIn listing':isCareerOpportunity(x)?'Employer listing':x.application_question?'SkillZea form':'External application'}</small>${x.application_question ? `<br><small class="mut">${A.recruiters.find(item=>item.opportunity_id===x.id)?.access_enabled ? 'Recruiter access enabled' : 'Recruiter access off'}</small>` : ''}</div>
   ${isExternalJDOpportunity(x)?`<span class="pill">External applications</span><button class="btn sm" type="button" onclick="editLinkedIn('${x.id}')">Edit</button>`:`<span class="pill">${(A.appsByOpportunity.get(x.id)||[]).length} applied</span><button class="btn sm" type="button" onclick="adminView('exports','${x.id}')">Export applicants</button>`}${x.application_question ? `<button class="btn sm" type="button" onclick="manageRecruiter('${x.id}')">Recruiter access</button>` : ''}<button class="btn sm dk" onclick="del('opportunities','${x.id}','opps')">Delete</button></div>`).join('')||'<p class="mut">None yet.</p>'}</div>`;
 }
 if(t==='batches'){
  B.innerHTML=`<details class="sec"><summary>Add a course</summary><form class="workspace-form" onsubmit="event.preventDefault();addBatch()">
    <label>Course name<input id="cn" required></label><label>Mentor name<input id="mn"></label>
    <label>Duration<input id="cd" placeholder="e.g. 6 weeks"></label><label>Start date<input type="date" id="sd"></label>
    <label>About the mentor<textarea id="ma"></textarea></label><label>Mentor CV<input type="file" id="mc" accept=".pdf,application/pdf"></label>
    <label>Learning link<input type="url" id="ll"></label>
    <label>Fee in ₹<input type="number" id="cp" min="0" max="99999999.99" step="0.01" required></label>
    <label>Merchant UPI ID for paid courses<input id="upi" autocomplete="off"></label>
    <label>Course poster (optional, 4:5 portrait)<input type="file" id="course-poster" accept="image/jpeg,image/png,image/webp"></label>
    <label>Poster image description (optional)<input id="course-poster-alt" maxlength="240" placeholder="Defaults to the course name"></label>
    <p class="mut">Recommended poster dimensions: 1080 × 1350 pixels. You can add or replace the image later. Enter ₹0 for free registration. For paid batches, verify the transaction in your bank account before approving enrollment.</p>
    <div><button class="btn" type="submit">Publish course</button></div>
   </form></details><div class="sec"><h3>Live courses</h3><p class="mut">Archive a course to stop new registrations without losing students or payments. Permanent deletion is only allowed for an empty course.</p><div class="cards">
    ${upcomingBatches(A.b).map(adminBatchCard).join('')||'<p class="mut">No live courses.</p>'}
   </div></div><div class="sec"><h3>Archived courses</h3><p class="mut">Existing students and pending payment orders retain access. Restore a course to accept new registrations again.</p><div class="cards">${A.b.filter(b=>b.archived_at).map(adminBatchCard).join('')||'<p class="mut">No archived courses.</p>'}</div></div>`;
 }
 if(t==='enr'){
  if(!A.b.find(x=>x.id===window.EB))window.EB=A.b[0]?.id;
  const en=A.e.filter(x=>x.batch_id===EB),ids=new Set(en.map(x=>x.user_id));
  B.innerHTML=!A.b.length?'<div class=sec><p class=mut>Add a course first.</p></div>':`<div class=sec><h3>Choose batch</h3><select onchange="EB=this.value;adminView('enr')">${A.b.map(x=>`<option value="${x.id}" ${x.id===EB?'selected':''}>${esc(x.course_name)}</option>`).join('')}</select>
  <div style="display:flex;gap:8px"><select id=es>${A.p.filter(x=>!ids.has(x.id)&&(x.status||'active')==='active').map(x=>`<option value="${x.id}">${esc(x.name)} – ${esc(x.email)}</option>`).join('')}</select><button class="btn" style="white-space:nowrap" onclick="enroll()">Enroll student</button></div></div>
  <div class=sec style="overflow:auto"><h3>Enrolled students (${en.length})</h3><table><tr><th>Student</th><th>College</th><th>Progress %</th><th>Certificate</th><th></th></tr>${en.map(x=>{const s=U(x.user_id),c=A.ce.find(y=>y.user_id===x.user_id&&y.batch_id===EB);return `<tr><td><b>${esc(s.name)}</b><br><small class=mut>${esc(s.email)}</small></td><td>${esc(s.college)}</td><td><input type=number min=0 max=100 value="${x.progress||0}" style="width:80px" onchange="setProg('${x.id}',this.value)"></td><td>${c?`<button class="btn sm" onclick="classroom.open('${EB}')">${c.pdf_path?'Manage PDF':'Attach PDF'}</button>`:`<button class="btn sm" onclick="classroom.open('${EB}')">Review &amp; issue PDF</button>`}</td><td><a class=lnk onclick="unenroll('${x.id}')">Remove</a></td></tr>`}).join('')||'<tr><td colspan=5 class=mut>No students enrolled yet.</td></tr>'}</table></div>`}
 if(t==='ups'){
  B.innerHTML=`<div class=sec><h3>Post an update</h3><input id=ut placeholder="e.g. New batch: Digital Marketing starts 1 Nov!"><button class=btn onclick="addUp()">Post to all students</button></div><div class=sec>${A.u.map(x=>`<div class=row><div class=g>${esc(x.text)}<br><small class=mut>${new Date(x.created_at).toLocaleDateString()}</small></div><button class="btn sm dk" onclick="del('updates','${x.id}','ups')">Delete</button></div>`).join('')||'<p class=mut>None yet.</p>'}</div>`}
}
const statusCell=s=>{const st=s.status||'active';return `<span class=pill>${esc(st)}</span><br>${st==='active'?`<button class="text-button" type="button" onclick="setStatus('${s.id}','blocked')">Block</button>`:`<button class="text-button" type="button" onclick="setStatus('${s.id}','active')">${st==='banned'?'Restore access':'Unblock'}</button>`}`};
async function setStatus(id,st){
 if(!['active','blocked'].includes(st))return toast('Choose Block or Restore access.');
 const s=U(id);if(!s.id)return;
 if(!confirm((st==='active'?'Restore access for ':'Block ')+s.name+' ('+s.email+')?'))return;
 if(st==='blocked'&&prompt('Type BLOCK to confirm. You can unblock this account later.')!=='BLOCK')return toast('Cancelled - nothing changed');
 const{data,error}=await sb.from('profiles').update({status:st}).eq('id',id).select('id,status').single();
 if(error||data?.status!==st)return toast(error?.message||'Status was not updated.');
 toast(st==='active'?'Access restored':'Account blocked');adminView('users');
}
function userRows(q,page=0){q=(q||'').toLowerCase();const matches=A.p.filter(s=>[s.name,s.college,s.course,s.phone,s.email].join(' ').toLowerCase().includes(q)),size=50;
 $('#ur').innerHTML=matches.slice(page*size,page*size+size).map(s=>`<tr><td><b>${esc(s.name)}</b></td><td>${esc(s.college)}<br><small class=mut>${esc(s.course)}</small></td><td>${esc(s.phone)}<br><small class=mut>${esc(s.email)}</small></td><td>${(A.cvsByUser.get(s.id)||[]).map(x=>`${cvLink(x)}${x.ats_score!=null?` <span class=pill>${x.ats_score}</span>`:''}`).join('<br>')||'<span class=mut>none</span>'}</td><td>${(A.appsByUser.get(s.id)||[]).map(x=>esc(x.opportunities?.title)).join('<br>')||'<span class=mut>none</span>'}</td><td>${statusCell(s)}</td></tr>`).join('')||'<tr><td colspan=6 class=mut>No students found.</td></tr>';
 const controls=$('#user-pagination');if(controls){controls.innerHTML=`<button class="btn sm" data-prev ${page===0?'disabled':''}>Previous</button><span>${matches.length?Math.min(page*size+1,matches.length):0}–${Math.min((page+1)*size,matches.length)} of ${matches.length}</span><button class="btn sm" data-next ${(page+1)*size>=matches.length?'disabled':''}>Next</button>`;controls.querySelector('[data-prev]').onclick=()=>userRows(q,page-1);controls.querySelector('[data-next]').onclick=()=>userRows(q,page+1);}
}
function downloadCsv(filename, rows){
 const csvCell = value => {
  const text = String(value ?? '');
  const safe = /^[\t\r\n]|^[\s\u0000-\u001f]*[=+\-@＝＋－＠]/u.test(text) ? "'" + text : text;
  return '"' + safe.replace(/"/g,'""') + '"';
 };
 const csv = rows.map(row=>row.map(csvCell).join(',')).join('\r\n');
 const url = URL.createObjectURL(new Blob(['\uFEFF',csv],{type:'text/csv;charset=utf-8'}));
 const link = document.createElement('a');
 link.href = url;
 link.download = filename;
 document.body.append(link);
 link.click();
 link.remove();
 setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function exportCsv(){
 const rows=[['Name','College','Course','Phone','Email','CVs','Applications'],...A.p.map(s=>[s.name,s.college,s.course,s.phone,s.email,(A.cvsByUser.get(s.id)||[]).length,(A.appsByUser.get(s.id)||[]).length])];
 downloadCsv('skillzea_students.csv',rows);
}
async function exportApplicants(event){
 event.preventDefault();
 if (me?.role!=='admin') return;
 const form = event.currentTarget;
 const listing = A.o.find(item=>item.id===form.elements.opportunity.value);
 if (!listing||isExternalJDOpportunity(listing)) return;
 const button = event.submitter;
 const feedback = $('#applicant-export-feedback');
 button.disabled = true;
 form.elements.opportunity.disabled = true;
 feedback.textContent = 'Preparing CSV…';
 try {
  const rows = [];
  let cursor;
  for (;;) {
   const query = sb.from('applications')
    .select('id,created_at,application_answer,application_status,status_updated_at,profiles(name,college,course,email,phone),cvs(name)')
    .eq('opportunity_id',listing.id).order('id').limit(500);
   const {data,error} = await (cursor ? query.gt('id',cursor) : query);
   if (error) throw error;
   if (!data.length) break;
   rows.push(...data);
   cursor = data.at(-1).id;
  }
  if (!form.isConnected || me?.role!=='admin') return;
  if (!rows.length) {
   feedback.textContent = 'This listing has no applications yet.';
   return;
  }
  const header = ['Company','Role','Applicant name','Email','Phone','College','Course','CV filename','Application method','Applicant question','Applicant answer','Application status','Status updated (UTC)','Recorded at (UTC)'];
  rows.sort((a,b)=>String(b.created_at).localeCompare(String(a.created_at)));
  const values = rows.map(row=>{
   const profile = row.profiles || {};
   const native = row.application_answer != null;
   return [listing.company,listing.title,profile.name,profile.email,profile.phone,profile.college,profile.course,
    row.cvs?.name,native ? 'Submitted on SkillZea' : 'External form handoff recorded',
    native ? listing.application_question : '',row.application_answer,native ? (APPLICATION_STATES[row.application_status]?.label||'Submitted') : 'External form — status unavailable',row.status_updated_at ? new Date(row.status_updated_at).toISOString() : '',row.created_at ? new Date(row.created_at).toISOString() : ''];
  });
  const slug = `${listing.company}-${listing.title}`.normalize('NFKD').toLowerCase()
   .replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,80);
  downloadCsv(`skillzea-${slug ? slug+'-' : ''}${listing.id.slice(0,8)}-applicants.csv`,[header,...values]);
  feedback.textContent = `CSV downloaded with ${rows.length} ${rows.length===1?'application':'applications'}.`;
 } catch {
  feedback.textContent = 'Could not download applicants. Try again.';
 } finally {
  button.disabled = false;
  form.elements.opportunity.disabled = false;
 }
}
async function enroll(){const u=v('es');if(!u)return toast('No student to enroll');done(await sb.from('enrollments').insert({user_id:u,batch_id:EB}),'enr')}
async function setProg(id,val){const n=Math.max(0,Math.min(100,parseInt(val)||0));const{error}=await sb.from('enrollments').update({progress:n}).eq('id',id);toast(error?error.message:'Progress saved')}
async function unenroll(id){if(confirm('Remove this student from the batch?'))done(await sb.from('enrollments').delete().eq('id',id),'enr')}
const done=(r,t)=>r.error?toast(r.error.message):(toast('Saved'),adminView(t));
function setOpportunityMethod(){
 const native = v('application-method')==='native';
 $('#question-field').hidden = !native;
 $('#application-question').disabled = !native;
 $('#link-field').hidden = native;
 $('#al').disabled = native;
 $('#al').required = !native;
 $('#recruiter-email-field').hidden = !native;
 $('#listing-recruiter-email').disabled = !native;
 $('#recruiter-access-field').hidden = !native;
 $('#listing-recruiter-access').disabled = !native;
}
async function addOpp(form){
 const native = v('application-method')==='native';
 const question = native ? v('application-question') : null;
 const link = native ? null : webUrl(v('al'));
 if(!native&&externalJob(link))return toast('Use Import internship above so students can read the JD before applying.');
 if (![v('ti'),v('co'),v('lo'),v('du'),question || link].every(Boolean)) {
  return toast('Enter the opportunity details and a valid application question or form URL.');
 }
 const recruiterEmail = native ? v('listing-recruiter-email') : '';
 const recruiterAccess = native && $('#listing-recruiter-access').checked;
 if (recruiterAccess && !recruiterEmail) return toast('Enter the recruiter email before enabling access.');
 const button = form.querySelector('[type="submit"]');
 button.disabled = true;
 try {
  const file = $('#lg').files[0];
  const logo = await pub(file);
  if (file && !logo) return;
  const listing = {title:v('ti'), company:v('co'), location:v('lo'), duration:v('du'),
   pay_type:v('pt'), logo_url:logo, apply_link:link, application_question:question};
  const result = recruiterEmail
   ? await sb.rpc('publish_opportunity_with_recruiter',{listing,recruiter_email:recruiterEmail,enable_access:recruiterAccess})
   : await sb.from('opportunities').insert(listing);
  done(result,'opps');
 } finally { button.disabled = false; }
}
async function addBatch(){
 const form = $('#cn').form;
 const button = form.querySelector('[type="submit"]');
 const settings = registrationSettings(v('cp'),v('upi'));
 if (!settings || !v('cn')) return toast('Enter the course name, fee and a valid merchant UPI ID for a paid batch.');
 button.disabled = true;let poster='';
 try {
  const posterFile=$('#course-poster')?.files[0];
  if(posterFile)poster=await uploadPromoImage(posterFile,'posters');
  const file = $('#mc').files[0];
  const cv = await pub(file);
  if(file && !cv) {if(poster)await cleanupPromoImage(poster);return;}
  const result=await sb.from('batches').insert({
   course_name:v('cn'),mentor_name:v('mn'),mentor_about:v('ma'),mentor_cv_url:cv,duration:v('cd'),
   price:v('cp'),start_date:v('sd')||null,form_link:'',learn_link:v('ll')||null,...settings,
   poster_path:poster||null,poster_alt:poster?(v('course-poster-alt')||v('cn')).slice(0,240):null
  });
  if(result.error&&poster)await cleanupPromoImage(poster);
  done(result,'batches');
 } catch(e){if(poster)await cleanupPromoImage(poster);toast(e.message||'Unable to publish course.');}
 finally { button.disabled = false; }
}
async function addUp(){done(await sb.from('updates').insert({text:v('ut')}),'ups')}
async function del(t,id,tab){if(confirm('Delete this?'))done(await sb.from(t).delete().eq('id',id),tab)}

// Archive is reversible. Database foreign keys protect all linked records,
// even if a different client attempts to delete the batch directly.
function adminBatchCard(batch){
 return batchCard(batch,`<button class="btn sm" onclick="classroom.open('${batch.id}')">Manage classroom</button>
 <button class="btn sm" onclick="configureRegistration('${batch.id}')">Registration settings</button>
 <button class="btn sm" type="button" onclick="manageCoursePoster('${batch.id}')">${batch.poster_path?'Edit poster':'Add 4:5 poster'}</button>
 <button class="btn sm" type="button" onclick="setBatchArchived('${batch.id}',${!batch.archived_at},this)">${batch.archived_at?'Restore':'Archive'}</button>
 <button class="text-button" type="button" onclick="deleteEmptyBatch('${batch.id}',this)">Delete empty course</button>`);
}
async function setBatchArchived(id,archive,button){
 const batch=A.b.find(b=>b.id===id);
 if(!batch||me?.role!=='admin'||!!batch.archived_at===archive)return;
 if(!confirm(archive?'Archive '+batch.course_name+'? New registrations will close. Existing records and classroom access are retained.':'Restore '+batch.course_name+' and reopen it to new registrations?'))return;
 button.disabled=true;
 try{
  const {data,error}=await sb.from('batches').update({archived_at:archive?new Date().toISOString():null}).eq('id',id).select('id,archived_at').single();
  if(error||!data||!!data.archived_at!==archive){toast(error?.message||'Course status not saved.');return;}
  toast(archive?'Course archived. Existing records retained.':'Course restored.');
  await adminView('batches');
 }catch{toast('Unable to save course status. Refresh and retry.');}
 finally{button.disabled=false;}
}
async function deleteEmptyBatch(id,button){
 const batch=A.b.find(b=>b.id===id);
 if(!batch||me?.role!=='admin')return;
 if(!confirm('Permanently delete '+batch.course_name+'? Only a course with no linked records can be deleted. Archive it instead if you want to keep it.'))return;
 button.disabled=true;
 try{
  const {data,error}=await sb.rpc('delete_empty_batch',{p_batch_id:id});
  if(error?.code==='23503'){toast('This course has linked records and cannot be deleted. Use Archive instead.');return;}
  if(error||data!==true){toast(error?.message||'Course was not deleted.');return;}
  if(batch.poster_path)await cleanupPromoImage(batch.poster_path);
  toast('Empty course deleted.');await adminView('batches');
 }catch{toast('Could not delete course. Refresh and retry.');}
 finally{button.disabled=false;}
}
