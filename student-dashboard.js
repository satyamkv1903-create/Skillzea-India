/* SkillZea student workspace: URL-based client navigation with protected pages. */
const STUDENT_PAGES = {
 dashboard:{title:'Dashboard',icon:'home',sections:[]},
 batches:{title:'My Batches',icon:'book',sections:['mine']},
 upcoming:{title:'Upcoming Batches',icon:'rocket',sections:['batches']},
 internships:{title:'Internships',icon:'briefcase',sections:['opps']},
 applications:{title:'My Applications',icon:'check',sections:['apps']},
 certificates:{title:'Certificates',icon:'award',sections:['certs']},
 cvs:{title:'My CVs & ATS',icon:'file',sections:['cvs']},
 contact:{title:'Contact & Community',icon:'msg',sections:['about']}
};
function openMentorDashboard(){history.replaceState(null,'','/');boot();}
function isStudentPath(path){return /^\/dashboard(?:\/|$)/.test(path);}
function studentUrl(key){return key==='dashboard'?'/dashboard/':`/dashboard/${key}/`;}
function studentPage(path=location.pathname){const key=path.split('/')[2]||'dashboard';return Object.hasOwn(STUDENT_PAGES,key)?key:'dashboard';}
function setupStudentPages(){
 const app=$('#app'), main=app.querySelector('.student-main');
 if(!main)return;
 const old=main.querySelector('.student-content');
 const ids=Object.values(STUDENT_PAGES).flatMap(page=>page.sections);
 const sections=Object.fromEntries(ids.map(id=>[id,main.querySelector('#'+id)]));
 const landing=document.createElement('section');landing.className='student-page';landing.dataset.studentPage='dashboard';
 landing.append(old.querySelector('.hero'),old.querySelector('.stats'));
 const shortcuts=document.createElement('div');shortcuts.className='student-shortcuts';
 shortcuts.innerHTML=Object.entries(STUDENT_PAGES).filter(([key])=>key!=='dashboard').map(([key,page])=>`<a href="${studentUrl(key)}" data-student-route="${key}" class="student-shortcut"><span class="hi">${ic(page.icon)}</span><strong>${page.title}</strong>${ic('arrow')}</a>`).join('');
 landing.append(shortcuts);
 main.append(landing);
 for(const [key,page] of Object.entries(STUDENT_PAGES)){
  if(key==='dashboard')continue;
  const container=document.createElement('section');container.className='student-page';container.dataset.studentPage=key;
  page.sections.forEach(id=>{if(sections[id])container.append(sections[id]);});
  if(key==='batches')container.insertAdjacentHTML('beforeend',`<a class="btn" href="${studentUrl('upcoming')}" data-student-route="upcoming">Explore upcoming batches ${ic('arrow')}</a>`);
  main.append(container);
 }
 old.remove();app.classList.add('student-workspace');
 const legacy={top:'dashboard',mine:'batches',batches:'upcoming',opps:'internships',apps:'applications',certs:'certificates',cvs:'cvs',about:'contact'};
 const key=isStudentPath(location.pathname)?studentPage():legacy[location.hash.slice(1)]||'dashboard';
 const pending=new URLSearchParams(location.search).get('registration');
 const resume=key==='upcoming'&&pending&&/^[0-9a-f-]{36}$/i.test(pending)&&D.batches.some(b=>b.id===pending);
 history.replaceState(null,'',studentUrl(key)+(resume?'?registration='+encodeURIComponent(pending):''));
 displayStudentPage(key,false);
 if(resume)openRegistration(pending);
}
function displayStudentPage(key,focus=true){
 if(!Object.hasOwn(STUDENT_PAGES,key))key='dashboard';
 const main=$('.student-main');if(!main||!me)return;
 main.querySelectorAll('[data-student-page]').forEach(page=>{page.hidden=page.dataset.studentPage!==key;});
 document.querySelectorAll('.student-workspace aside [data-student-route]').forEach(link=>{
  const active=link.dataset.studentRoute===key;link.classList.toggle('on',active);
  if(active)link.setAttribute('aria-current','page');else link.removeAttribute('aria-current');
 });
 const title=$('#student-title');title.textContent=STUDENT_PAGES[key].title;
 document.title=`${STUDENT_PAGES[key].title} | SkillZea India`;
 const search=$('.student-search');search.hidden=!['upcoming','internships'].includes(key);search.querySelector('input').value='';
 if(!search.hidden)find('');
 if(focus){window.scrollTo(0,0);title.focus({preventScroll:true});if(['applications','internships'].includes(key))refreshStudentApplications();}
}
function navigateStudent(key){if(!Object.hasOwn(STUDENT_PAGES,key))return;if(location.pathname!==studentUrl(key))history.pushState(null,'',studentUrl(key));displayStudentPage(key);}
document.addEventListener('click',event=>{
 const link=event.target.closest?.('a[data-student-route]');if(!link||event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||!$('.student-main'))return;
 event.preventDefault();navigateStudent(link.dataset.studentRoute);
});
window.addEventListener('popstate',()=>{if(me&&$('.student-main')&&isStudentPath(location.pathname))displayStudentPage(studentPage());else if(!me&&isStudentPath(location.pathname))authView('login');else if(me&&$('.student-main')){history.replaceState(null,'',studentUrl('dashboard'));displayStudentPage('dashboard');}});

function studentApplicationsMarkup(){
 return D.apps.map(row=>`<div class="row student-application">
 <div class="g"><b>${esc(row.opportunities?.title||'Opportunity')}</b><br>
 <small class="mut">${esc(row.opportunities?.company)} · CV: ${esc(row.cvs?.name||'Not available')}</small>
 <div class="application-times"><small>Applied: ${esc(applicationDate(row.created_at))}</small>${row.status_updated_at?`<small>Last updated: ${esc(applicationDate(row.status_updated_at))}</small>`:''}</div></div>
 <div>${applicationBadge(row)}</div></div>`).join('')||'<p class="mut">You have not applied yet.</p>';
}
let studentApplicationRefresh=false;
async function refreshStudentApplications(manual=false){
 if(!me||!$('#student-application-list')||studentApplicationRefresh)return;
 const userId=me.id;
 studentApplicationRefresh=true;
 try {
  const {data,error}=await allNewest(()=>sb.from('applications').select('*,opportunities(title,company),cvs(name)').eq('user_id',userId));
  if(error)throw error;
  if(me?.id!==userId||!$('#student-application-list'))return;
  D.apps=data;
  $('#student-application-list').innerHTML=studentApplicationsMarkup();
  if($('#ol'))$('#ol').innerHTML=oppList($('.student-search input')?.value||'');
  if(manual)toast('Application statuses refreshed');
 }catch{if(manual)toast('Unable to refresh application status. Please try again.');}
 finally{studentApplicationRefresh=false;}
}
setInterval(()=>{
 if(document.visibilityState==='visible' && me && isStudentPath(location.pathname) && ['applications','internships'].includes(studentPage()))refreshStudentApplications();
},60000);

// All defer scripts, including this one, execute in document order.
boot().catch(()=>toast('Unable to load your dashboard. Please refresh and try again.'));

