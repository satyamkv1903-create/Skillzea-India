const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const source=f=>fs.readFileSync(f,'utf8');
function definitions(file,expr){
 const context=vm.createContext({URLSearchParams,URL,Intl,console,Number,Date});
 vm.runInContext(source(file)+'\n'+expr,context);return context.result;
}
test('UPI checkout uses server amount, unique transaction ref and valid encoding',()=>{
 const {upiPaymentUri,paymentOrderReference,registrationStatus}=definitions('batch-registration.js','result={upiPaymentUri,paymentOrderReference,registrationStatus}');
 const order={id:'f7646aa4-0c4d-4379-8ae0-381e5fb8b223',amount:'149.50',merchant_upi:'merchant@upi'};
 const uri=new URL(upiPaymentUri(order));
 assert.equal(uri.protocol,'upi:');assert.equal(uri.host,'pay');
 assert.equal(uri.searchParams.get('am'),'149.50');assert.equal(uri.searchParams.get('pa'),'merchant@upi');
 assert.equal(uri.searchParams.get('cu'),'INR');assert.equal(uri.searchParams.get('pn'),'SkillZea India');
 assert.equal(uri.searchParams.get('tr'),paymentOrderReference(order));assert.equal(uri.searchParams.get('tr').length,32);
 assert.throws(()=>upiPaymentUri({...order,merchant_upi:'invalid'}));assert.throws(()=>upiPaymentUri({...order,amount:0}));
 assert.match(registrationStatus('pending',true),/awaiting bank verification/);
 assert.match(registrationStatus('approved',true),/approved/);
});
test('CV checker is local, bounded and independent of payment server',()=>{
 const cv=definitions('ats-checker.js','result=cvReview');
 const sample='Candidate name\nEmail: name@example.test\nPhone 9876543210\nEducation\nBachelor degree college university\nSkills\nMicrosoft Excel project management\nProjects\nCreated and developed a portfolio with 20 users and improved results by 10%.';
 const result=cv.analyze(sample,'Skills Microsoft Excel project management data analysis');
 assert.ok(result.score>=0&&result.score<=100);
 assert.throws(()=>cv.analyze('x'.repeat(200001)),/too long/);
 assert.throws(()=>cv.analyze('too short'),/25 words/);
});
test('main HTML defers scripts in dependency order and only boots once',()=>{
 const html=source('index.html'), order=['supabase.min.js','/app.js','/ats-checker.js','/classroom.js','/batch-registration.js','/recruiter-portal.js','/student-dashboard.js'];
 let prev=0;
 for(const name of order){const i=html.indexOf(name);assert.ok(i>prev,name);assert.match(html.slice(html.lastIndexOf('<script',i),i),/defer/);prev=i;}
 assert.ok(!html.includes('<script>boot();'));assert.match(source('student-dashboard.js'),/boot\(\)\.catch/);
});
test('legacy remote CV proxy is retired, no network usage',async()=>{
 const {handler}=require('./netlify/functions/ats.js');
 assert.equal((await handler()).statusCode,410);
});
test('payment order query and submit functions never rely on URI return',()=>{
 const js=source('batch-registration.js');
 assert.match(js,/rpc\('prepare_batch_payment'/);
 assert.match(js,/rpc\('submit_batch_payment'/);
 assert.match(js,/Do not pay again/i);
 assert.match(source('student-dashboard.js'),/if\(resume\)openRegistration\(pending\)/);
});
