// A message on the development server: only there can a script reach a component (window.ng).
import { chromium } from 'playwright';
const b=await chromium.launch();
for(const scheme of ['light','dark'])for(const w of [1280,360]){
 const c=await b.newContext({viewport:{width:w,height:800},colorScheme:scheme,reducedMotion:'reduce'}); const p=await c.newPage();
 const msgs=[]; p.on('console',m=>msgs.push(m.type()+': '+m.text())); p.on('pageerror',e=>msgs.push('pageerror '+e.message));
 await p.route('**/api/bootstrap',r=>r.fulfill({json:{user:{id:'x',email:'',displayName:'Alice Haddad',roles:['user']},settings:{'ui.theme':'system','ui.language':'en'},features:{},categories:[],statuses:[]}}));
 await p.goto('http://localhost:8090/'); await p.getByLabel(/email/i).fill('alice@feedbackhub.test'); await p.getByRole('textbox',{name:'Password'}).fill(process.env.SEED_USER_PASSWORD); await p.keyboard.press('Enter'); await p.locator('.state h2').waitFor();
 await p.evaluate(()=>ng.getComponent(document.querySelector('app-toasts')).messages.show('errors.server'));
 await p.locator('.toast').waitFor(); await p.evaluate(()=>document.fonts.ready);
 await p.screenshot({path:`/out/message-${scheme}${w===360?'-360':''}.png`});
 const sw=await p.evaluate(()=>document.documentElement.scrollWidth); 
 const btn=p.locator('.toast button'); await btn.focus(); await p.keyboard.press('Enter'); console.log(scheme,w,'scrollWidth',sw,'closed with the keyboard:',await p.locator('.toast').waitFor({state:'detached',timeout:1000}).then(()=>true,()=>false),'console:',msgs.filter(m=>!/vite|development mode/i.test(m)).join('|')||'none');
 await c.close();
}
await b.close();
