// Own keyless adapter: only documented, public employer job APIs. No scraping,
// arbitrary URL fetches, redirect following, login cookies or applicant data.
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
const entities={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' ',ndash:'–',mdash:'—',rsquo:'’',lsquo:'‘',rdquo:'”',ldquo:'“',bull:'•',copy:'©',reg:'®',euro:'€',pound:'£'};
function decode(s){return s.replace(/&(#x[0-9a-f]+|#[0-9]+|[a-z]+);/gi,(all,key)=>{
 if(key[0]==='#'){const n=key[1]?.toLowerCase()==='x'?parseInt(key.slice(2),16):parseInt(key.slice(1),10);return Number.isInteger(n)&&n>0&&n<=0x10ffff&&!(n>=0xd800&&n<=0xdfff)?String.fromCodePoint(n):all;}
 return entities[key.toLowerCase()]??all;
});}
function plainHtml(value){
 if(typeof value!=='string')return '';
 // Greenhouse escapes markup; ordinary SmartRecruiters markup is unescaped.
 let s=value;
 if(!/<\/?(?:p|div|ul|ol|li|h[1-6]|br|strong|span|a)\b/i.test(s)){s=decode(s);if(/&lt;\/?[a-z]/i.test(s))s=decode(s);}
 return decode(s.replace(/<(script|style|iframe|object)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,'')
  .replace(/<!--[^]*?-->/g,'').replace(/<li\b[^>]*>/gi,'\n• ').replace(/<\/?(?:p|div|h[1-6]|ul|ol|br|tr|section)\b[^>]*>/gi,'\n')
  .replace(/<\/?[a-z][^>]*>/gi,'')).replace(/\r/g,'').replace(/[^\S\n]+/g,' ').replace(/ *\n */g,'\n').replace(/\n{3,}/g,'\n\n').trim();
}
const clean=(x,max)=>typeof x==='string'?x.trim().slice(0,max):'';
function logo(v){try{const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&u.href.length<=2048?u.href:null;}catch{return null;}}
function date(v){const s=clean(v,10);return /^\d{4}-\d{2}-\d{2}$/.test(s)&&!Number.isNaN(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s?s:null;}
function normalizeCareer(raw,job){
 if(!raw||String(raw.id)!==job.id)return null;
 let title,company,description,location,posted,logoUrl,mode;
 if(job.provider==='greenhouse'){
  if(raw.internal_job_id===null||raw.application_deadline&&Date.parse(raw.application_deadline)<Date.now())return null;
  title=raw.title;company=raw.company_name;description=plainHtml(raw.content);
  location=raw.location?.name;posted=raw.first_published;
  logoUrl=raw.company_logo_url;
 }else{
  // Only explicit company identity returned by the posting API.
  if(raw.company?.identifier&&raw.company.identifier.toLowerCase()!==job.board.toLowerCase())return null;
  title=raw.name;company=raw.company?.name;
  const sections=raw.jobAd?.sections;
  description=sections&&typeof sections==='object'?Object.values(sections).map(x=>[plainHtml(x?.title),plainHtml(x?.text)].filter(Boolean).join('\n')).filter(Boolean).join('\n\n'):'';
  location=[raw.location?.city,raw.location?.region,raw.location?.country].filter(x=>typeof x==='string'&&x).join(', ');
  posted=raw.releasedDate;logoUrl=raw.company?.logoUrl;
  if(raw.location?.remote===true)mode='Remote';
 }
 title=clean(title,200);company=clean(company,200);
 if(!title||!company||!description||description.length>20000)throw new Error('Incomplete or oversized description');
 return {title,company,job_description:description,logo_url:logo(logoUrl),location:clean(location,200)||null,
  posted_at:date(posted),work_mode:mode||null,duration:null,stipend:null,pay_type:'Not specified',source_url:job.url};
}
async function getCareer(job,request){
 const endpoint=job.provider==='greenhouse'?'https://boards-api.greenhouse.io/v1/boards/'+job.board+'/jobs/'+job.id:
 'https://api.smartrecruiters.com/v1/companies/'+job.board+'/postings/'+job.id;
 const response=await request(endpoint,{headers:{Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(8000)});
 if(response.status===404||response.status===410)return {status:404,error:'This employer listing is unavailable or closed.'};
 if(response.status===429)return {status:429,error:'Employer job feed is busy. Try again later.'};
 if(!response.ok)return {status:502,error:'The employer feed could not return this job.'};
 // Limit buffers even for unusually large or malformed upstream responses.
 const reader=response.body?.getReader(); if(!reader)return {status:502,error:'Empty employer response.'};
 const decoder=new TextDecoder();let text='',size=0;
 for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>500000){await reader.cancel();return {status:502,error:'Employer response exceeded the size limit.'};}text+=decoder.decode(value,{stream:true});}
 text+=decoder.decode();
 try{const details=normalizeCareer(JSON.parse(text),job);return details?{status:200,details}:{status:404,error:'The exact employer listing was not returned.'};}
 catch{return {status:502,error:'Employer feed did not provide a complete, matching job description.'};}
}
module.exports={careerJob,getCareer,normalizeCareer,plainHtml};
