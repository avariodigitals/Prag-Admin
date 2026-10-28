/* eslint-disable @typescript-eslint/no-require-imports */
const http=require('node:http');
const {spawn}=require('node:child_process');
const assert=require('node:assert/strict');
const repo=require('node:path').resolve(__dirname,'..');
const fs=require('node:fs');
const tsconfigPath=require('node:path').join(repo,'tsconfig.json');
const originalTsconfig=fs.readFileSync(tsconfigPath,'utf8');
function restoreTestTsconfig(){
 const current=JSON.parse(fs.readFileSync(tsconfigPath,'utf8'));
 current.include=(current.include||[]).filter(pattern=>!pattern.startsWith('.next/integration/'));
 if(JSON.stringify(current)===JSON.stringify(JSON.parse(originalTsconfig)))fs.writeFileSync(tsconfigPath,originalTsconfig);
}
const users={author:{id:261,name:'Odunayo',email:'author@example.test',roles:['author','editor']},admin:{id:1,name:'Admin',email:'admin@example.test',roles:['administrator']},temporary:{id:2,name:'New Author',email:'new@example.test',roles:['author'],prag_must_change_password:true},customer:{id:3,name:'Customer',roles:['customer']}};
let resendCalls=0;let wcCalls=0;let configDown=false;let log='';let pages=[];
const mock=http.createServer(async(req,res)=>{
 const url=new URL(req.url,'http://localhost');const token=(req.headers.authorization||'').replace('Bearer ','');
 res.setHeader('content-type','application/json');
 const send=(status,data)=>{res.statusCode=status;res.end(JSON.stringify(data));};
 if(url.pathname==='/wp-json/wp/v2/users/me')return users[token]?send(200,users[token]):send(401,{});
 if(url.pathname==='/wp-json/jwt-auth/v1/token') {let body='';for await(const chunk of req)body+=chunk;const user=JSON.parse(body).username;return users[user]?send(200,{token:user,user_email:users[user].email,user_display_name:users[user].name}):send(401,{});}
 if(url.pathname==='/wp-json/prag-core/v1/admin-config')return send(configDown?500:200,{users:{261:{active:true,portals:['b2c']}},roleModuleVisibility:{author:{media:true,blog:true},editor:{blog:true}}});
 if(url.pathname==='/wp-json/wp/v2/users') {const page=Number(url.searchParams.get('page'));pages.push(page);res.setHeader('X-WP-TotalPages','3');return send(200,page===3?[{...users.author,username:'odunayo',slug:'odunayo'}]:[{id:page+10,name:'Test',slug:'test',roles:['customer']}]);}
 if(url.pathname==='/wp-json/prag-core/v1/users/261/resend-welcome') {resendCalls++;return send(200,{success:true,message:'Fresh temporary password emailed.'});}
 if(url.pathname==='/wp-json/wp/v2/media') {res.setHeader('x-wp-totalpages','1');res.setHeader('x-wp-total','0');return send(200,[]);}
 if(url.pathname.includes('/wc/'))wcCalls++;
 return send(200,[]);
});
(async()=>{
 await new Promise(resolve=>mock.listen(43218,'127.0.0.1',resolve));
 const app=spawn(process.execPath,['node_modules/next/dist/bin/next','dev','--webpack','--hostname','127.0.0.1','--port','43219'],{cwd:repo,env:{...process.env,NEXT_PUBLIC_WP_API_URL:'http://127.0.0.1:43218/wp-json',WP_APP_USER:'mock',WP_APP_PASSWORD:'mock',NEXT_TELEMETRY_DISABLED:'1',PRAG_TEST_BUILD_DIR:'.next/integration'},stdio:['ignore','pipe','pipe']});
 app.stdout.on('data',chunk=>log+=chunk);app.stderr.on('data',chunk=>log+=chunk);
 const base='http://127.0.0.1:43219';
 const request=(url,token,options={})=>fetch(base+url,{...options,redirect:'manual',headers:{...(token?{Cookie:'admin_token='+token}:{}),...options.headers}});
 const ok=name=>console.log('PASS',name);
 try {
  for(let attempts=0;;attempts++){if(app.exitCode!==null)throw new Error('Test server exited: '+log.slice(-3000));try {const res=await fetch(base+'/robots.txt',{signal:AbortSignal.timeout(5000)});if(res.ok)break;}catch{}if(attempts>100)throw new Error('Dev server did not start');await new Promise(resolve=>setTimeout(resolve,300));}
  let res=await request('/dashboard/orders','author');assert.equal(res.status,307);assert.equal(new URL(res.headers.get('location'),base).pathname,'/portal');ok('Author direct dashboard URL denied');
  res=await request('/dashboard','author');assert.equal(res.status,307);assert.equal(new URL(res.headers.get('location'),base).pathname,'/dashboard/media');ok('Author lands in Media instead of Dashboard');
  res=await request('/api/orders','author',{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({id:1,status:'completed'})});assert.equal(res.status,403);assert.equal(wcCalls,0);ok('Author API request denied before WooCommerce is contacted');
  res=await request('/api/media/list','author');assert.equal(res.status,200);ok('Author Media API succeeds');
  res=await request('/api/admin/users','author');assert.equal(res.status,403);ok('Author cannot enumerate users');
  res=await request('/api/admin/users','admin');assert.equal(res.status,200);const list=await res.json();assert.equal(list.users.some(user=>user.username==='odunayo'),true);assert.deepEqual(pages,[1,2,3]);ok('Administrator user list includes Odunayo from page three');
  res=await request('/api/media/list','invalid',{headers:{Cookie:'admin_token=invalid; admin_user='+encodeURIComponent(JSON.stringify({id:1,isAdmin:true,roles:['administrator']}))}});assert.equal(res.status,401);ok('Forged admin_user cookie cannot grant access');
  res=await request('/dashboard/media','temporary');assert.equal(res.status,307);assert.equal(new URL(res.headers.get('location'),base).pathname,'/change-password');ok('Temporary password requires replacement before dashboard access');
  res=await request('/api/media/list','temporary');assert.equal(res.status,403);ok('Temporary password cannot bypass change through API');
  res=await request('/api/auth/login',null,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({username:'author',password:'mock-password'})});assert.equal(res.status,200);assert.equal((await res.json()).redirect,'/portal');ok('Author and Editor roles may sign in with assigned access');
  res=await request('/api/auth/login',null,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({username:'customer',password:'mock-password'})});assert.equal(res.status,403);ok('Customer role cannot sign in to the admin portal');
  res=await request('/api/pages/content',null);assert.equal(res.status,200);ok('Public page content remains available');
  res=await request('/api/admin/users/261/resend-welcome','author',{method:'POST',headers:{origin:base}});assert.equal(res.status,403);assert.equal(resendCalls,0);ok('Author cannot resend credentials');
  res=await request('/api/admin/users/261/resend-welcome','admin',{method:'POST',headers:{origin:'https://untrusted.example'}});assert.equal(res.status,403);assert.equal(resendCalls,0);ok('Cross-origin reset request is denied');
  res=await request('/api/admin/users/261/resend-welcome','admin',{method:'POST',headers:{origin:base}});assert.equal(res.status,200);assert.equal(resendCalls,1);assert.equal((await res.json()).success,true);ok('Administrator can request a fresh password email without seeing the password');
  configDown=true;res=await request('/dashboard/media','author');assert.equal(res.status,503);ok('Configuration outage denies access instead of applying defaults');
  console.log('All 16 local integration checks passed.');
 } catch(error) {console.error(error.message);console.error(log.slice(-5000));process.exitCode=1;}
 finally {if(app.exitCode===null){app.kill('SIGTERM');await new Promise(resolve=>app.on('exit',resolve));}await new Promise(resolve=>mock.close(resolve));restoreTestTsconfig();}
})().catch(error=>{console.error(error.message);process.exitCode=1;mock.close();});
