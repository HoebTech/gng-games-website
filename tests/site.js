// Page regression, run one PART at a time by run.js. External requests are blocked, so nothing is submitted.
const {chromium}=require('playwright');const fs=require('fs');const path=require('path');
const axe=fs.readFileSync(require.resolve('axe-core/axe.min.js'),'utf8');const U=process.env.U;const C='https://gamenightguild.net/#contact';
let pass=0,fail=0;const ok=(n,c,x='')=>{c?pass++:fail++;if(!c||process.env.V)console.log(c?'PASS':'FAIL',n,c?'':x)};
(async()=>{const b=await chromium.launch();
const mk=async(w,opt={})=>{const c=await b.newContext({viewport:{width:w,height:w<700?800:900},hasTouch:w<1100,...opt});const p=await c.newPage();p.errs=[];p.bad=[];p.ext=[];
 await p.route('**/*',r=>{const u=new URL(r.request().url());if(['localhost','fonts.googleapis.com','fonts.gstatic.com'].includes(u.hostname))return r.continue();p.ext.push(u.href);return r.abort()});
 p.on('pageerror',e=>p.errs.push(e.message));p.on('response',r=>{if(r.status()>=400)p.bad.push(r.url())});return p};
const formatsOpen=p=>p.locator('#tournament-formats').isVisible();
const P=process.env.PART;
if(P==='layoutA'||P==='layoutB')for(const w of P==='layoutA'?[320,360,390,430,600,760,761,768]:[820,1024,1080,1081,1280,1440,1920].concat([]).filter(Boolean)){const p=await mk(w);await p.goto(U);await p.evaluate(()=>document.fonts.ready);
 for(const open of [false,true]){ if(open)await p.click('#formats-toggle');
 const o=await p.evaluate(()=>{const W=document.documentElement.clientWidth,out=[];
  // page overflow plus content clipped or spilling out of any box
  for(const e of document.querySelectorAll('body *')){if(e.closest('.crowd,.sprite,.skip')||e.closest('svg'))continue;const r=e.getBoundingClientRect();if(!r.width)continue;
   if(r.right>W+1||r.left<-1)out.push('page:'+e.className+e.tagName+Math.round(r.right));
   if(e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!=='inline'&&!e.matches('.hero,.finale,.bingo,.bingo-card,[role=img],.card-art,html,body'))out.push('clip:'+(e.className||e.tagName)+' '+e.scrollWidth+'>'+e.clientWidth+' '+e.textContent.trim().slice(0,30))}
  for(const a of document.querySelectorAll('.card-art')){const A=a.getBoundingClientRect();for(const e of a.querySelectorAll('.phone,.bingo-card,.board,.karaoke-art,.dabber')){const r=e.getBoundingClientRect();if(r.left<A.left-1||r.right>A.right+1||r.top<A.top-1||r.bottom>A.bottom+15)out.push('art:'+e.className+a.parentElement.id+[r.left-A.left,A.right-r.right,r.top-A.top,A.bottom-r.bottom].map(Math.round))}}
  return {sw:document.documentElement.scrollWidth-W,out:[...new Set(out)].slice(0,8)}});
 ok(`${w} overflow formats=${open}`,o.sw<=0&&!o.out.length,JSON.stringify(o));}
 const imgs=await p.evaluate(()=>[...document.images].map(i=>i.complete&&i.naturalWidth>0));ok(w+' images',imgs.every(Boolean)&&imgs.length>=4);
 ok(w+' no 4xx/js errors',!p.bad.length&&!p.errs.length,JSON.stringify([p.bad,p.errs]));
 ok(w+' six cards visible',await p.locator('.card:visible').count()===6);
 const nav=await p.locator('.nav').isVisible(),bur=await p.locator('.burger').isVisible();ok(w+' exactly one nav route',nav!==bur);
 ok(w+' one comparison view',(await p.locator('table.cmp').isVisible())!==(await p.locator('.cmp-cards').isVisible()));
 const small=await p.evaluate(()=>[...document.querySelectorAll('a,button')].filter(e=>e.offsetParent&&!e.closest('.legal,.direct')&&!e.matches('.skip')).filter(e=>{const r=e.getBoundingClientRect();return r.height<40}).map(e=>e.textContent.trim()));ok(w+' tap targets >=40px',!small.length,small);
 await p.context().close()}

// links and anchors
if(P==='links'){const p=await mk(1440);await p.goto(U);
 const L=await p.evaluate(()=>[...document.querySelectorAll('a[href]')].map(a=>[a.textContent.trim().replace(/\s+/g,' ')||a.getAttribute('aria-label'),a.getAttribute('href')]));
 const hashes=[...new Set(L.map(l=>l[1]).filter(h=>h[0]==='#'))];
 for(const h of [...hashes,'#how-it-works','#why-book','#games','#tournaments','#compare'])ok('anchor target '+h,await p.locator('[id="'+h.slice(1)+'"]').count()===1);
 const ids=await p.evaluate(()=>[...document.querySelectorAll('[id]')].map(e=>e.id));ok('unique ids',new Set(ids).size===ids.length);
 const books=L.filter(l=>/^(Book|Contact|Ask About)/.test(l[0]));ok('all booking links -> #contact',books.length===11&&books.every(l=>l[1]===C),JSON.stringify(books));
 const allow=/^(#|https:\/\/gamenightguild\.net\/(#contact)?$|https:\/\/www\.facebook\.com\/GameNightGuild$|https:\/\/hoebtech\.com$|https:\/\/store\.hoebtech\.com\/\?brand=gng$|https:\/\/scorched-horizons-classic\.onrender\.com\/$|mailto:Events@GameNightGuild\.net$|tel:\+19194542668$)/;
 ok('only expected destinations',L.every(l=>allow.test(l[1])),JSON.stringify(L.filter(l=>!allow.test(l[1]))));
 console.log('external:',[...new Set(L.map(l=>l[1]).filter(h=>h[0]!=='#'))].join('  '));
 const src=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');ok('no onrender/admin/tournament app link',!/onrender|\/admin|tournaments\./i.test(src.replace('https://scorched-horizons-classic.onrender.com/','')));
 for(const [n,u] of [['Shop','https://store.hoebtech.com/?brand=gng'],['Arcade','https://scorched-horizons-classic.onrender.com/']]){const l=p.locator('footer').getByRole('link',{name:n,exact:true});ok(n+' href exact',await l.count()===1&&await l.getAttribute('href')===u);
  for(const w of [320,390,820,1440]){const q=await mk(w);await q.goto(U);let dest=null;await q.route('**/*',r=>{if(r.request().isNavigationRequest()){dest=r.request().url();return r.abort()}return r.abort()});await q.locator('footer').getByRole('link',{name:n,exact:true}).click();await q.waitForTimeout(200);ok(`${n} click navigates to destination @${w}`,dest===u,dest);await q.context().close()}}
 ok('no forms or inputs',await p.locator('form,input,select,textarea').count()===0);
 ok('illustrations hold no controls',await p.locator('[role=img] :is(a,button,input,[tabindex],[onclick])').count()===0);
 ok('all card artwork labelled',await p.locator('.card-art .art-label').count()===6);
 await p.context().close()
 for(const w of [390,820,1440])for(const h of ['#games','#tournaments','#compare','#how-it-works','#why-book','#off-the-top','#linked','#bingo','#survey','#trivia','#karaoke','#tournament-formats']){const q=await mk(w,{reducedMotion:'reduce'});await q.goto(U+h);await q.evaluate(()=>document.fonts.ready);await q.waitForTimeout(150);
  const r=await q.evaluate(h=>{const t=document.getElementById(h.slice(1)).getBoundingClientRect().top,hd=document.querySelector('.site-header').getBoundingClientRect().bottom;return [Math.round(t),Math.round(hd)]},h);ok(`deep link ${h} @${w}`,r[0]>=r[1]-1&&r[0]<r[1]+60,r);
  if(h==='#tournament-formats')ok('deep link opens formats @'+w,await formatsOpen(q));await q.context().close()}
 // click every in-page link
 const q=await mk(1440,{reducedMotion:'reduce'});await q.goto(U);for(const h of hashes.filter(h=>h!=='#main')){await q.locator(`a[href="${h}"]:visible`).first().click();await q.waitForTimeout(60);const t=await q.evaluate(h=>document.getElementById(h.slice(1)).getBoundingClientRect().top,h);ok('click '+h,t>=85&&t<170,t)}await q.context().close()}

// tournaments
if(P==='tournaments')for(const w of [320,390,820,1440]){const p=await mk(w);await p.goto(U);const T=p.locator('#formats-toggle');
 ok(w+' formats start closed',!(await formatsOpen(p))&&await T.getAttribute('aria-expanded')==='false');
 ok(w+' toggle label',(await T.innerText()).trim().toUpperCase()==='VIEW TOURNAMENT FORMATS');
 await T.click();await p.waitForTimeout(900);
 ok(w+' click opens',await formatsOpen(p)&&await T.getAttribute('aria-expanded')==='true');
 ok(w+' details in view + focused',await p.evaluate(()=>{const r=document.getElementById('formats-title').getBoundingClientRect();return document.activeElement.id==='formats-title'&&r.top>70&&r.bottom<innerHeight}));
 ok(w+' nine formats',await p.locator('.formats li:visible').count()===9);
 const tx=await p.locator('#tournament-formats').innerText();ok(w+' host/TV statement',/host handles the bracket/i.test(tx)&&/players watch the TV/i.test(tx));
 const ask=p.getByRole('link',{name:'Ask About Tournaments'});ok(w+' ask link',await ask.isVisible()&&await ask.getAttribute('href')===C);
 let dest=null;await p.unroute('**/*');await p.route('**/*',r=>{if(r.request().isNavigationRequest()&&!r.request().url().startsWith('http://localhost')){dest=r.request().url();return r.abort()}return r.request().url().startsWith('http://localhost')?r.continue():r.abort()});
 await p.locator('#formats-close').click();ok(w+' close works + focus returns',!(await formatsOpen(p))&&await p.evaluate(()=>document.activeElement.id==='formats-toggle'));
 await p.waitForTimeout(700);ok(w+' toggle on screen after close',await p.evaluate(()=>{const r=document.getElementById('formats-toggle').getBoundingClientRect();return r.top>70&&r.bottom<innerHeight}));
 await p.keyboard.press('Enter');ok(w+' Enter opens',await formatsOpen(p));await T.focus();await p.keyboard.press('Space');ok(w+' Space closes',!(await formatsOpen(p)));
 await T.click();await ask.click();await p.waitForTimeout(300);ok(w+' ask navigates to contact',dest&&dest.startsWith('https://gamenightguild.net/'),dest);await p.context().close()}

// menu
if(P==='menu')for(const w of [320,390,820,1024]){const p=await mk(w,{reducedMotion:'reduce'});await p.goto(U);const B=p.locator('#menu-toggle'),M=p.locator('#mobile-menu');
 ok(w+' menu closed',!(await M.isVisible()));await B.focus();await p.keyboard.press('Enter');ok(w+' menu opens by key',await M.isVisible()&&await B.getAttribute('aria-expanded')==='true');
 ok(w+' menu has 6 links',await M.locator('a:visible').count()===6);await p.keyboard.press('Tab');ok(w+' tab enters menu',await p.evaluate(()=>!!document.activeElement.closest('#mobile-menu')));
 await p.keyboard.press('Escape');ok(w+' esc closes, focus back',!(await M.isVisible())&&await p.evaluate(()=>document.activeElement.id==='menu-toggle'));
 await B.click();await M.getByRole('link',{name:'Tournaments'}).click();await p.waitForTimeout(150);ok(w+' menu link navigates + closes',!(await M.isVisible())&&p.url().endsWith('#tournaments'));
 await p.context().close()}

// keyboard walk
if(P==='keys')for(const w of [390,1440]){const p=await mk(w);await p.goto(U);await p.evaluate(()=>document.getElementById('tournament-formats').classList.add('open'));const seen=[];let noFocus=0,hidden=[];
 const total=await p.evaluate(()=>[...document.querySelectorAll('a[href],button')].filter(e=>e.offsetParent||e.matches('.skip')).length);
 await p.keyboard.press('Tab');ok(w+' skip link first',await p.evaluate(()=>document.activeElement.className==='skip'));
 for(let i=0;i<total;i++){const s=await p.evaluate(()=>{const e=document.activeElement,c=getComputedStyle(e);return [e.tagName,(e.textContent.trim()||e.getAttribute('aria-label')||'').slice(0,24),c.outlineStyle!=='none'&&parseFloat(c.outlineWidth)>=2]});if(s[0]!=='BODY')seen.push(s);if(!s[2])noFocus++;await p.keyboard.press('Tab')}
 ok(w+` tab reaches all ${total}`,seen.length===total,seen.length);ok(w+' focus ring everywhere',noFocus===0,noFocus);await p.context().close()}

// motion
if(P==='motion'){let p=await mk(1440,{reducedMotion:'reduce'});await p.goto(U);ok('reduced motion: nothing animates',await p.evaluate(()=>document.getAnimations().length===0&&getComputedStyle(document.documentElement).scrollBehavior==='auto'&&getComputedStyle(document.querySelector('.buzz')).transitionDuration==='0s'));await p.context().close();
 p=await mk(1440);await p.goto(U);ok('normal motion: bulbs animate',await p.evaluate(()=>document.getAnimations().length>0));
 ok('PostHog + Cloudflare requested (blocked by test)',p.ext.some(u=>u.includes('us-assets.i.posthog.com/static/array.js'))&&p.ext.some(u=>u.includes('cloudflareinsights')),JSON.stringify(p.ext));
 ok('posthog stub initialised',await p.evaluate(()=>!!window.posthog&&posthog._i.length===1&&posthog._i[0][1].api_host==='https://us.i.posthog.com'));await p.context().close()}
// no JS
if(P==='motion'){const p=await mk(390,{javaScriptEnabled:false});await p.goto(U);ok('no-JS: formats and menu readable',await formatsOpen(p)&&await p.locator('#mobile-menu').isVisible()&&!(await p.locator('#formats-toggle').isVisible()));await p.context().close()}
// axe
if(P==='axe')for(const w of [320,390,820,1440])for(const st of ['closed','open']){const p=await mk(w,{reducedMotion:'reduce'});await p.goto(U);await p.evaluate(()=>document.fonts.ready);if(st==='open'){await p.click('#formats-toggle');if(w<1081)await p.click('#menu-toggle')}
 await p.evaluate(axe);const r=await p.evaluate(()=>axe.run(document,{runOnly:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa','best-practice']}));
 ok(`axe ${w} ${st}`,!r.violations.length,JSON.stringify(r.violations.map(v=>[v.id,v.nodes.length,v.nodes[0].html.slice(0,120),v.nodes[0].failureSummary.slice(0,200)])));
 if(w===1440&&st==='open')console.log('axe rules passed',r.passes.length,'needs manual review',JSON.stringify(r.incomplete.map(v=>[v.id,v.nodes.length])));await p.context().close()}
console.log(`[${P}] ${pass} passed, ${fail} failed`);await b.close();process.exit(fail?1:0)})()
