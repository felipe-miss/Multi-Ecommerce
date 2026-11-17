import { config } from 'dotenv'
import { readFileSync,writeFileSync } from 'node:fs'
import { createHash,randomBytes,randomUUID } from 'node:crypto'
import { Pool } from 'pg'
import bcrypt from 'bcryptjs'
import { db } from '../src/lib/db'
import Stripe from 'stripe'
import { isManagedStripeAccount, settlementWindow } from '../src/lib/stripe-connect-policy'

config({path:'.env.local',quiet:true})
let phase='preparar entorno'
async function loginCookies(origin:string,email:string,password:string) {
  const jar=new Map<string,string>()
  const remember=(r:Response)=>{for(const cookie of r.headers.getSetCookie()){const pair=cookie.split(';')[0];const i=pair.indexOf('=');jar.set(pair.slice(0,i),pair.slice(i+1))}}
  const cookies=()=>[...jar].map(([k,v])=>`${k}=${v}`).join('; ')
  const csrf=await fetch(`${origin}/api/auth/csrf`);remember(csrf)
  const {csrfToken}=await csrf.json()
  const login=await fetch(`${origin}/api/auth/callback/credentials`,{method:'POST',redirect:'manual',headers:{'Content-Type':'application/x-www-form-urlencoded',Cookie:cookies(),'X-Auth-Return-Redirect':'1'},body:new URLSearchParams({csrfToken,identifier:email,password,callbackUrl:origin+'/dashboard'})});remember(login)
  const result=await login.json().catch(()=>null)
  if(!login.ok||result?.url?.includes('error='))throw new Error(`No se pudo autenticar la cuenta sintética: ${login.status} ${result?.url??''}`)
  return jar
}
async function main() {
  const url=new URL(process.env.STRIPE_TEST_DATABASE_URL??'postgres://invalid')
  if(process.env.STRIPE_MODE!=='test'||!['localhost','127.0.0.1'].includes(url.hostname)||url.pathname!=='/shop_aionsite_test'||!process.env.STRIPE_TEST_SECRET_KEY?.startsWith('sk_test_'))throw new Error('Solo sandbox local aislado')
  if(process.argv.includes('--migrate')) {
    const pool=new Pool({connectionString:url.toString(),ssl:false})
    const client=await pool.connect()
    const migration='20261113000000_stripe_seller_flows'
    try {
      const applied=await client.query('SELECT id FROM _prisma_migrations WHERE migration_name=$1 AND finished_at IS NOT NULL',[migration])
      if(!applied.rowCount){
        const sql=readFileSync(`prisma/migrations/${migration}/migration.sql`,'utf8')
        await client.query('BEGIN');await client.query(sql)
        await client.query('INSERT INTO _prisma_migrations (id,checksum,finished_at,migration_name,applied_steps_count) VALUES ($1,$2,NOW(),$3,1)',[randomUUID(),createHash('sha256').update(sql).digest('hex'),migration]);await client.query('COMMIT')
      }
      console.log('Migración aplicada únicamente en PostgreSQL local TEST')
    }catch(e){await client.query('ROLLBACK');throw e}finally{client.release();await pool.end()}
    return
  }
  const stripe=new Stripe(process.env.STRIPE_TEST_SECRET_KEY!)
  if(process.argv.includes('--inspect')) {
    const stores=await db.store.findMany({where:{slug:{in:['stripe-flows-test','stripe-own-flows-test']}},select:{id:true,slug:true,stripeAccountId:true,stripeOnboarded:true,stripeSettlementMode:true,stripeManagedAcceptedAt:true,stripePaymentsEnabled:true}})
    const result=[]
    for(const store of stores){
      const account=store.stripeAccountId?await stripe.accounts.retrieve(store.stripeAccountId):null
      result.push({store:store.slug,mode:store.stripeSettlementMode,enabled:store.stripePaymentsEnabled,accepted:Boolean(store.stripeManagedAcceptedAt),connected:Boolean(account),type:account?.type,country:account?.country,chargesEnabled:account?.charges_enabled,payoutsEnabled:account?.payouts_enabled,schedule:account?.settings?.payouts?.schedule?.interval})
    }
    if(!result.some(s=>s.mode==='OWN'&&s.type==='standard'&&s.country==='MX'))throw new Error('No hay evidencia de conexión OAuth propia')
    writeFileSync('outputs/stripe-connected-accounts-20261117.json',JSON.stringify({at:new Date().toISOString(),testMode:true,accounts:result},null,2))
    console.log(JSON.stringify(result));return
  }
  const origin='http://localhost:1500'
  const password=randomUUID()
  phase='preparar propietario sintético'
  const owner=await db.user.upsert({where:{email:'owner-flows-test@example.com'},update:{password:await bcrypt.hash(password,10)},create:{name:'Propietario de prueba',email:'owner-flows-test@example.com',password:await bcrypt.hash(password,10)}})
  phase='preparar tiendas sintéticas'
  const store=await db.store.upsert({where:{slug:'stripe-flows-test'},update:{},create:{name:'Cobros TEST',slug:'stripe-flows-test'}})
  const ownStore=await db.store.upsert({where:{slug:'stripe-own-flows-test'},update:{stripePaymentsEnabled:true},create:{name:'Cuenta propia TEST',slug:'stripe-own-flows-test'}})
  await db.storeMember.upsert({where:{storeId_userId:{storeId:store.id,userId:owner.id}},update:{role:'OWNER'},create:{storeId:store.id,userId:owner.id,role:'OWNER'}})
  await db.storeMember.upsert({where:{storeId_userId:{storeId:ownStore.id,userId:owner.id}},update:{role:'OWNER'},create:{storeId:ownStore.id,userId:owner.id,role:'OWNER'}})
  phase='autenticar propietario sintético'
  const jar=await loginCookies(origin,owner.email,password)
  const cookies=()=>[...jar].map(([k,v])=>`${k}=${v}`).join('; ')
  const session=await fetch(origin+'/api/auth/session',{headers:{Cookie:cookies()}}).then(r=>r.json())
  if(session?.user?.id!==owner.id)throw new Error('No se pudo iniciar sesión sintética')
  const evidence:Record<string,unknown>={testMode:true,localDatabase:true,oauthClientConfigured:Boolean(process.env.STRIPE_TEST_CONNECT_CLIENT_ID?.startsWith('ca_'))}
  async function call(path:string,method='POST',body?:object,authenticated=true){const r=await fetch(origin+path,{method,redirect:'manual',headers:{'Content-Type':'application/json',...(authenticated?{Cookie:cookies()}:{} )},...(body?{body:JSON.stringify(body)}:{})});return {status:r.status,body:await r.json().catch(()=>null),location:r.headers.get('location')}}
  const root=`/api/stores/${store.slug}/stripe`
  phase='validar permisos y consentimiento'
  const unauthorized=await call(root+'/preferences','PATCH',{enabled:false},false)
  if(unauthorized.status!==403)throw new Error('Falta guardia de propietario')
  const noConsent=await call(root+'/onboarding','POST',{accepted:false})
  if(noConsent.status!==422)throw new Error('Falta consentimiento')
  evidence.authorization={unauthorized:unauthorized.status,missingConsent:noConsent.status}
  for(const enabled of [false,true]){
    const result=await call(root+'/preferences','PATCH',{enabled})
    const options=await fetch(`${origin}/api/stores?storeId=${store.id}`).then(r=>r.json())
    if(result.status!==200||options.stripePaymentsEnabled!==enabled||(!enabled&&options.stripeOnboarded))throw new Error('Visibilidad de tarjeta incompatible')
  }
  evidence.toggle=true
  phase='validar OAuth'
  const oauth=await call(`/api/stores/${ownStore.slug}/stripe/oauth`)
  if(evidence.oauthClientConfigured ? oauth.status!==200 : oauth.status!==503)throw new Error('Configuración OAuth no respetada')
  evidence.ownAccountStart={status:oauth.status,configured:evidence.oauthClientConfigured}
  const invalidState=await call('/api/stripe/connect/callback?state=invalid','GET')
  if(invalidState.status!==400)throw new Error('Estado OAuth inválido aceptado')
  const state=randomBytes(32).toString('hex')
  const attempt=await db.stripeConnectAttempt.create({data:{storeId:ownStore.id,userId:owner.id,stateHash:createHash('sha256').update(state).digest('hex'),testMode:true,expiresAt:new Date(Date.now()+60000)}})
  const cancel=await call(`/api/stripe/connect/callback?state=${state}&error=access_denied`,'GET')
  const replay=await call(`/api/stripe/connect/callback?state=${state}&error=access_denied`,'GET')
  if(cancel.status!==307||replay.status!==400||!(await db.stripeConnectAttempt.findUniqueOrThrow({where:{id:attempt.id}})).consumedAt)throw new Error('Estado OAuth no es de un solo uso')
  evidence.oauthSafety={invalidState:invalidState.status,cancel:cancel.status,replay:replay.status}
  phase='verificar alta administrada'
  const managed=await call(root+'/onboarding','POST',{accepted:true})
  evidence.managedStart={status:managed.status,message:managed.body?.message}
  if(managed.status===200){
    const configured=await db.store.findUniqueOrThrow({where:{id:store.id}})
    const account=await stripe.accounts.retrieve(configured.stripeAccountId!)
    if(!isManagedStripeAccount(account)||account.settings?.payouts?.schedule?.interval!=='manual'||configured.stripeSettlementMode!=='MANAGED'||!configured.stripeManagedAcceptedAt)throw new Error('Alta administrada incompatible')
    evidence.managedAccount={type:account.type,manual:account.settings?.payouts?.schedule?.interval,accepted:true}
    const conflict=await call(root+'/oauth')
    if(conflict.status!==409)throw new Error('Se permitió sustituir una cuenta conectada')
  }else throw new Error(`No se inició onboarding administrado: ${managed.body?.message}`)
  const adminDenied=await call(`/api/admin/stores/${store.id}/stripe-payout`,'POST',{expectedAmountCents:100,confirmed:true})
  if(adminDenied.status!==403)throw new Error('Vendedor pudo liquidarse como admin')
  evidence.adminGuard=adminDenied.status
  if(!settlementWindow().isFriday) {
    const adminPassword=randomUUID()
    const administrator=await db.user.upsert({where:{email:'admin-flows-test@example.com'},update:{globalRole:'PLATFORM_ADMIN',password:await bcrypt.hash(adminPassword,10)},create:{email:'admin-flows-test@example.com',name:'Administrador de prueba',globalRole:'PLATFORM_ADMIN',password:await bcrypt.hash(adminPassword,10)}})
    const adminJar=await loginCookies(origin,administrator.email,adminPassword)
    const r=await fetch(`${origin}/api/admin/stores/${store.id}/stripe-payout`,{method:'POST',headers:{'Content-Type':'application/json',Cookie:[...adminJar].map(([k,v])=>`${k}=${v}`).join('; ')},body:JSON.stringify({expectedAmountCents:100,confirmed:true})})
    const d=await r.json()
    if(r.status!==409||!d.message?.includes('viernes'))throw new Error('No se respetó el corte de viernes')
    evidence.nonFridayGuard={status:r.status,message:d.message}
  }
  if(process.env.QA_CONNECT_CDP_URL) {
    const modulePath=process.env.QA_PLAYWRIGHT_MODULE
    if(!modulePath)throw new Error('Configura el módulo Playwright local para revisar el navegador')
    const {chromium}=await import(modulePath)
    const browser=await chromium.connectOverCDP(process.env.QA_CONNECT_CDP_URL)
    try {
      const context=browser.contexts()[0]
      const page=context.pages()[0]
      await context.addCookies([...jar].map(([name,value])=>({name,value,url:origin,httpOnly:true,sameSite:'Lax'})))
      await page.goto(`${origin}/dashboard/${ownStore.slug}/settings`)
      await page.getByRole('heading',{name:'Cobro administrado por AionSite',exact:true}).waitFor()
      if(process.argv.includes('--open-own')) {
        if(!evidence.oauthClientConfigured)throw new Error('OAuth TEST no configurado')
        await page.getByRole('button',{name:'Conectar mi cuenta de Stripe',exact:true}).click()
        await page.waitForURL('https://connect.stripe.com/**',{timeout:30000})
        evidence.ownAuthorizationPage=true
        writeFileSync('outputs/stripe-two-flows-verification.json',JSON.stringify(evidence,null,2))
        console.log(JSON.stringify(evidence));return
      }
      await page.setViewportSize({width:1440,height:900})
      await page.screenshot({path:'outputs/stripe-flows-settings-desktop.png',fullPage:true,animations:'disabled',timeout:5000}).catch(()=>{evidence.screenshotIncomplete=true})
      if(!evidence.oauthClientConfigured) {
        await page.getByRole('button',{name:'Conectar mi cuenta de Stripe',exact:true}).click()
        await page.getByRole('status').filter({hasText:'Falta configurar'}).waitFor()
      }
      await page.setViewportSize({width:390,height:844})
      await page.screenshot({path:'outputs/stripe-flows-settings-mobile.png',fullPage:true,animations:'disabled',timeout:5000}).catch(()=>{evidence.screenshotIncomplete=true})
      const width=await page.evaluate(()=>({viewport:innerWidth,document:document.documentElement.scrollWidth}))
      if(width.viewport!==width.document)throw new Error('Desbordamiento en configuración móvil')
      const toggle=page.getByLabel('Mostrar pago con tarjeta en mi tienda',{exact:true})
      await toggle.uncheck();await page.getByRole('status').filter({hasText:'Tarjeta oculta'}).waitFor()
      const options=await fetch(`${origin}/api/stores?storeId=${ownStore.id}`).then(r=>r.json())
      if(options.stripeOnboarded)throw new Error('La tarjeta sigue visible después de ocultarla')
      await toggle.check();await page.getByRole('status').filter({hasText:'Tarjeta habilitada'}).waitFor()
      const adminPassword=randomUUID()
      const admin=await db.user.upsert({where:{email:'admin-flows-test@example.com'},update:{globalRole:'PLATFORM_ADMIN',password:await bcrypt.hash(adminPassword,10)},create:{email:'admin-flows-test@example.com',name:'Administrador de prueba',globalRole:'PLATFORM_ADMIN',password:await bcrypt.hash(adminPassword,10)}})
      const adminJar=await loginCookies(origin,admin.email,adminPassword)
      await context.clearCookies()
      await context.addCookies([...adminJar].map(([name,value])=>({name,value,url:origin,httpOnly:true,sameSite:'Lax'})))
      await page.goto(origin+'/admin/settlements')
      await page.getByRole('heading',{name:'Liquidaciones de vendedores',exact:true}).waitFor()
      await page.screenshot({path:'outputs/stripe-flows-admin-mobile.png',fullPage:false,animations:'disabled',timeout:5000}).catch(()=>{evidence.screenshotIncomplete=true})
      const section=page.locator('section').filter({has:page.getByRole('heading',{name:store.name,exact:true})})
      await section.getByRole('button',{name:'Consultar saldo y estado',exact:true}).click()
      await section.getByRole('alert').waitFor()
      evidence.browser={settingsDesktop:true,settingsMobile:true,toggle:true,adminMobile:true,unverifiedAccountBlocksSettlement:true,width}
    }finally{await browser.close()}
  }
  writeFileSync('outputs/stripe-two-flows-verification.json',JSON.stringify(evidence,null,2))
  console.log(JSON.stringify(evidence))
}
main().finally(()=>db.$disconnect()).catch(e=>{console.error(`${phase}: ${e.message}`);process.exitCode=1})
