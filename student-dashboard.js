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
 history.replaceState(null,'',studentUrl(key));
 displayStudentPage(key,false);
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
 if(focus){window.scrollTo(0,0);title.focus({preventScroll:true});}
}
function navigateStudent(key){if(!Object.hasOwn(STUDENT_PAGES,key))return;if(location.pathname!==studentUrl(key))history.pushState(null,'',studentUrl(key));displayStudentPage(key);}
document.addEventListener('click',event=>{
 const link=event.target.closest?.('a[data-student-route]');if(!link||event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||!$('.student-main'))return;
 event.preventDefault();navigateStudent(link.dataset.studentRoute);
});
window.addEventListener('popstate',()=>{if(me&&$('.student-main')&&isStudentPath(location.pathname))displayStudentPage(studentPage());else if(!me&&isStudentPath(location.pathname))authView('login');else if(me&&$('.student-main')){history.replaceState(null,'',studentUrl('dashboard'));displayStudentPage('dashboard');}});
