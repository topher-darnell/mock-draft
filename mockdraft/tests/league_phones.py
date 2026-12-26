import os,sys,re,json; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from playwright.sync_api import sync_playwright
FB=None
B='http://localhost:8765/'; LIVE=os.environ.get('EMU'); SHOT='/tmp/f-%s.png'
def chat(A,M,name,shot):
    A.click(f'[aria-label^="Message {name}"]'); A.wait_for_selector('#ch-ask'); shot(0,'chask'); A.select_option('#ch-ask [name=m]','0'); A.select_option('#ch-ask [name=y]','2005'); A.click('#ch-ask .start')
    A.wait_for_selector("text=hasn't turned on messages"); print('friend not on yet: ok'); A.click('[data-ch=back]'); A.wait_for_selector('.fp-code b')
    M.goto(B+'friends.html'); M.wait_for_selector('.fp-msg'); M.click('.fp-msg >> nth=0'); M.wait_for_selector('#ch-ask'); M.select_option('#ch-ask [name=m]','5'); M.select_option('#ch-ask [name=y]','2004'); M.click('#ch-ask .start'); M.wait_for_selector('#ch-bar')
    A.click(f'[aria-label^="Message {name}"]'); A.wait_for_selector('#ch-bar')
    def say(g,t): g.fill('#ch-bar textarea',t); g.click('#ch-bar button'); g.wait_for_function("t=>[...document.querySelectorAll('.ch-m.mine span')].some(e=>e.textContent===t)",arg=t,timeout=9000)
    A.fill('#ch-bar textarea','f u c k you'); A.click('#ch-bar button'); print('bad word:',A.inner_text('#ch-err')); A.fill('#ch-bar textarea','call me 555 123 4567'); A.click('#ch-bar button'); print('phone:',A.inner_text('#ch-err'))
    say(A,'You ready to lose this draft?'); M.wait_for_selector('.ch-m button',timeout=15000); say(M,'lol I had Chase at 3 last time. Try me'); say(M,"I'm taking the Chiefs"); say(M,'<b>Run it back</b>'); A.wait_for_function("document.querySelectorAll('.ch-m button').length>=3",timeout=15000); say(A,'Bet. Making the league now'); A.wait_for_timeout(300); shot(0,'chat')
    print('messages on both phones:',A.locator('.ch-m').count(),M.locator('.ch-m').count()); M.wait_for_function("document.querySelectorAll('.ch-m').length==5",timeout=15000)
    M.click('.ch-m button >> nth=0'); M.wait_for_selector('[data-why]'); shot(1,'report'); M.click('[data-why=mean]'); M.wait_for_selector('text=Thanks for telling us'); print('report sent'); M.click('#fp-sheet [data-close]')
    M.click('[data-ch=back]'); M.wait_for_selector('.fp-code b'); A.click('[data-ch=back]'); A.wait_for_selector('.fp-code b')
    M.click('.fp-msg >> nth=0'); M.wait_for_selector('.ch-m'); say(M,'one more thing'); M.click('[data-ch=back]'); A.reload(); A.wait_for_selector('.fp-msg.new'); print('new message dot: ok'); shot(0,'dot')
def season(pg,shot,lg):
    import time
    A,M,D=pg; R=lambda g:g.evaluate("()=>{const r=__fr.raw();return {stage:r.stage,year:r.year,me:r.me,wk:r.season&&r.season.wk,po:r.season&&r.season.po&&r.season.po.round,phase:r.offs&&r.offs.phase,day:r.offs&&r.offs.faDay,step:r.step}}")
    def same(tag):
        t0=time.time()
        while time.time()-t0<25:
            x=[g.evaluate("__fr.sig()") for g in pg]
            if len(set(x))==1: break
            A.wait_for_timeout(400)
        else: print('!!! PHONES DISAGREE at',tag,x); return False
        r=R(A); print('  same on every phone:',tag,'|',r['year'],r['stage'],'wk',r['wk'],r['phase'] or ''); return True
    def home(g): g.click('.fh-tab[data-tab=home]') if g.is_visible('.fh-tab[data-tab=home]') else None
    def tap(g,sel='[data-on=ready]'):
        for _ in range(20):
            home(g)
            try: g.click(sel+' >> nth=0',timeout=1500); break
            except Exception: g.wait_for_timeout(300)
        else: print('!!! no button',sel,g.inner_text('#fr-app')[:300])
    def allready(sel='[data-on=ready]',tag=''):
        st=A.evaluate("__fr.raw().step")
        for g in pg: tap(g,sel); g.wait_for_timeout(500)
        t0=time.time()
        while time.time()-t0<40 and not all(g.evaluate("window.__fr?__fr.raw().step:-1")>st for g in pg): A.wait_for_timeout(300)
        A.wait_for_timeout(300); return same(tag)
    for g in pg: g.wait_for_selector('[data-on=ready]')
    shot(0,'s-start'); allready(tag='season starts'); shot(0,'s-week1')
    # a trade between friends
    teams=[R(g)['me'] for g in pg]; M.click('.fh-tab[data-tab=trades]'); M.select_option('#fr-trade-team',teams[0]); M.click('.fr-trow[data-tid] >> nth=5'); got=M.get_attribute('.fr-trow.sel','data-tid'); M.click('[data-tsidebtn=give]'); M.click('.fr-trow[data-tid] >> nth=6'); gave=M.get_attribute('.fr-trow.sel','data-tid'); M.click('.fr-krow >> nth=0'); shot(1,'s-offer'); M.click('#fr-tr-go'); M.wait_for_selector('text=Offer sent'); print('offer sent')
    home(A); A.wait_for_selector('.fh-tab[data-tab=trades] i',timeout=15000); A.click('.fh-tab[data-tab=trades]'); A.wait_for_selector('.fr-ffer'); A.evaluate("scrollTo(0,0)"); shot(0,'s-friendoffer'); A.click('[data-foff=yes]'); A.wait_for_selector('text=Trade done with'); print('trade accepted:',A.evaluate("([g,t,o])=>__fr.rosters()[t].some(p=>p.id==g)&&__fr.rosters()[o].some(p=>p.id!=g)",[gave,teams[0],teams[1]])); same('friend trade')
    # a trade with a computer team: ask for a bench player and let the game find a price
    D.click('.fh-tab[data-tab=trades]'); cpu=D.evaluate("()=>[...document.querySelectorAll('#fr-trade-team option')].map(o=>o.value).slice(4,5)[0]"); D.select_option('#fr-trade-team',cpu); D.click('.fr-trow[data-tid] >> nth=20'); D.click('#fr-tr-work'); D.wait_for_timeout(300); D.click('#fr-tr-go'); D.wait_for_timeout(2500); print('computer trade:',D.evaluate("(__fr.raw().season.all||[]).length"),'trades in the league'); same('computer trade')
    # someone else pulls their own league copy fresh
    M.reload(); M.wait_for_selector('.fh'); same('after closing and reopening')
    allready(tag='week 1'); shot(0,'s-week2'); A.screenshot(path=SHOT%'s-home',full_page=True)
    A.click('.fh-tab[data-tab=league]'); shot(0,'s-league'); home(A)
    allready('[data-on=deadline]','to the deadline'); allready('[data-on=ready]','deadline week'); 
    # undo works, and the host can go without waiting
    tap(M); M.wait_for_selector('[data-on=unready]'); shot(1,'s-waiting'); M.click('[data-on=unready]'); M.wait_for_selector('[data-on=ready]'); print('undo ready: ok')
    tap(A); A.wait_for_selector('[data-on=force]'); A.click('[data-on=force]'); A.wait_for_timeout(200); A.click('[data-on=force]'); A.wait_for_timeout(4000); same('host went without waiting')
    allready('[data-on=playoffs]','to the playoffs'); shot(0,'s-playoffs')
    for i in range(4): allready(tag='playoff round %d'%(i+1)); (shot(0,'s-po2') if i==1 else None)
    shot(0,'s-results'); A.screenshot(path=SHOT%'s-resultsfull',full_page=True); print('champion',A.evaluate("__fr.raw().hist.slice(-1)[0].champ"),'saved league KB',round(A.evaluate("__fr.size()")/1024))
    allready(tag='offseason'); shot(0,'s-contracts')
    for g in pg:
        g.click('.fh-tab[data-tab=signings]')
        for sel in ('.fr-resign','.fr-walk'):
            if g.is_visible(sel+' >> nth=0'): g.click(sel+' >> nth=0'); g.wait_for_timeout(1500)
    same('contracts decided'); allready(tag='rookie draft'); 
    t0=time.time(); snapped=False; k=0
    while time.time()-t0<240 and any(g.is_visible('#rk-pass') for g in pg):
        for i,g in enumerate(pg):
            try:
                if g.is_visible('.fr-row .fr-draft:not([disabled]) >> nth=0') and g.is_visible('#rk-pass'):
                    if not snapped: snapped=True; shot(i,'s-rookies')
                    g.click('.fr-row .fr-draft:not([disabled]) >> nth=0',timeout=1000); k+=1
                elif g.is_visible('#rk-pass:not([disabled])'): g.click('#rk-pass',timeout=1000); k+=1
            except Exception: pass
        A.wait_for_timeout(200)
    print('rookie picks made',k,'secs',round(time.time()-t0)); same('rookie draft over'); allready(tag='free agency opens'); 
    for d in range(3):
        for g in pg:
            g.click('.fh-tab[data-tab=signings]')
            for n in range(2):
                if g.is_visible('.fr-offer[data-id] >> nth=2'): g.click('.fr-offer[data-id] >> nth=2'); g.wait_for_timeout(900)
        if d==0: shot(0,'s-fa')
        allready(tag='free agency day %d'%(d+1))
    for g in pg:
        g.click('.fh-tab[data-tab=signings]')
        if g.is_visible('#fr-autosign'): g.click('#fr-autosign'); g.wait_for_timeout(1500)
    same('last signings'); shot(0,'s-ready2'); allready(tag='year 2 starts'); print('years',R(A)['year'],'rosters',A.evaluate("Object.values(__fr.rosters()).map(r=>r.length).sort((a,b)=>a-b).filter((x,i,a)=>!i||i==a.length-1)"),'open spots',A.evaluate("Object.values(__fr.open()).reduce((n,o)=>n+Object.values(o).reduce((a,b)=>a+b,0),0)"))
    # autopilot: nobody has to wait for Dana
    home(D); D.click('.fr-lgmenu summary'); D.click('[data-on=autopilot]'); D.wait_for_selector('[data-on=back]'); st=R(A)['step']; tap(A); A.wait_for_timeout(600); tap(M); A.wait_for_timeout(3500); print('played without the friend on autopilot:',R(A)['step']>st); same('autopilot week')
    A.goto(B+'games/online.html'); A.wait_for_selector('.fp-lg'); print('league card:',A.inner_text('.fp-lg small')); shot(0,'s-card'); 
def go(p,route,shots=True,webkit=False):
    b=p.chromium.launch(); eng=[b,b,(p.webkit.launch() if webkit else b)]
    errs=[]; pg=[]
    looks=[[1,0,2,0,0,0,0,0,0,0,0],[5,2,4,2,0,0,3,0,0,16,1],[3,4,6,0,0,1,0,0,0,12,2]]; names=['Topher','Marcus','Dana']
    for i in range(3):
        c=eng[i].new_context(viewport={'width':390,'height':844},device_scale_factor=1.5,has_touch=True,service_workers='block')
        c.add_init_script("sessionStorage.setItem('bhg-intro','1');localStorage.setItem('bhg-app-banner2',Date.now());if(!localStorage.getItem('bhg-xp'))localStorage.setItem('bhg-xp',JSON.stringify({xp:%d,coins:500,lookV:3,freeV:2,walletV:1,onboarded:1,name:'%s',look:%s,owned:{},streak:{n:%d,best:9,last:''}}))"%(900+i*700,'' if i==2 else names[i],looks[i],i+2))
        route(c); g=c.new_page(); g.on('pageerror',lambda e,i=i:errs.append((i,str(e)))); pg.append(g)
    def shot(i,n):
        if shots: pg[i].add_style_tag(content='.xp-toast{display:none!important}'); pg[i].screenshot(path=SHOT%n)
    A,M,D=pg
    A.goto(B+'friends.html'); A.wait_for_selector('.ac-form'); shot(0,'out')
    A.fill('.ac-form [name=email]','a@test.co'); A.fill('.ac-form [name=pw]','secret1'); A.click('.ac-form .ac-go'); A.wait_for_selector('.fp-code b')
    code=A.inner_text('.fp-code b'); print('A code',code)
    for g,e in((M,'m@test.co'),(D,'d@test.co')):
        g.goto(B+'friends.html'); g.wait_for_selector('.ac-form'); g.fill('.ac-form [name=email]',e); g.fill('.ac-form [name=pw]','secret1'); g.click('.ac-form .ac-go')
    D.wait_for_selector('#fp-name'); D.fill('#fp-name input','fuck you'); D.click('#fp-name button'); print('bad name:',D.inner_text('#fp-name [role=alert]')); D.fill('#fp-name input','Dana'); D.click('#fp-name button')
    M.wait_for_selector('.fp-code b'); D.wait_for_selector('.fp-code b')
    M.click('[data-do=add]'); M.fill('#fp-sheet input','ZZZZZZ'); M.click('#fp-sheet .start'); M.wait_for_selector('#fp-sheet .cs-note:not(:empty)'); print('wrong code:',M.inner_text('#fp-sheet .cs-note')); shot(1,'add')
    M.fill('#fp-sheet input',code.lower()); M.click('#fp-sheet .start'); M.wait_for_selector('text=Request sent')
    D.goto(B+'friends.html?add='+code); D.wait_for_selector('text=Request sent')
    A.reload(); A.wait_for_selector('.fp-ask'); shot(0,'req'); 
    for _ in range(2): A.click('[data-do=yes] >> nth=0'); A.wait_for_timeout(1200)
    print('friends:',A.locator('.fp-rank li').count()-1); 
    shot(0,'home2'); chat(A,M,'Marcus',shot); A.click('.fp-more >> nth=0'); A.wait_for_timeout(300); shot(0,'card'); A.click('#fp-sheet a:has-text("Invite to a league")'); A.wait_for_url('**/games/online.html**'); A.wait_for_selector('#fp-sheet input[name=n]'); A.click('#fp-sheet .start'); A.wait_for_selector('.fp-teams'); lg=A.inner_text('.fp-code b'); print('league',lg)
    print('start off:',A.is_disabled('[data-do=start]'),A.inner_text('.fp-go p'))
    A.wait_for_selector('.fp-inv button:disabled'); inv=A.inner_text('.fp-inv button:disabled')
    A.click('[data-team=PIT]'); A.wait_for_selector('[data-team=PIT][aria-pressed=true]')
    who=M if 'Marcus' in inv else D; other=D if who is M else M
    who.goto(B+'friends.html'); who.wait_for_selector('text=invited you'); who.click('[data-do=join]'); who.wait_for_selector('.fp-teams')
    other.goto(B+'friends.html?join='+lg); other.wait_for_selector('text=Join the league'); other.click('[data-do=join]'); other.wait_for_selector('.fp-teams')
    print('taken team disabled:',who.is_disabled('[data-team=PIT]'))
    who.click('[data-team=KC]'); who.wait_for_selector('[data-team=KC][aria-pressed=true]'); other.click('[data-team=WAS]'); other.wait_for_selector('[data-team=WAS][aria-pressed=true]')
    A.click('[data-set=rounds][data-v="6"]'); A.wait_for_selector('[data-set=rounds][data-v="6"][aria-pressed=true]'); A.click('[data-set=secs][data-v="20"]'); A.wait_for_timeout(5000); shot(0,'lobby')
    if shots: A.screenshot(path='/tmp/f-lobbyfull.png',full_page=True)
    A.click('[data-do=start]')
    for g in pg: g.wait_for_url('**/franchise.html?league=*',timeout=15000); g.wait_for_selector('.fr-strip',timeout=15000)
    for g in pg: g.evaluate("history.replaceState(null,'',location.href+'&frdebug')") if False else None
    print('all in the draft room')
    # everyone drafts; Dana (or whoever is third) never touches the phone, so her time runs out
    slow=other; n=0; made=[0,0,0]; import time; t0=time.time(); snapped=False; timedout=False
    while time.time()-t0<420 and not all(g.is_visible('.fr-done') for g in pg):
        for i,g in enumerate(pg):
            if g is slow and made[i]>=1 and not timedout:
                if len(pg)and time.time()-t0>45: timedout=True
                else: continue
            try:
                if g.is_visible('.fr-draft:not([disabled])') and 'Your pick' in g.inner_text('.fr-clock-text'):
                    if not snapped:
                        snapped=True; shot(i,'myturn'); o=pg[(i+1)%3]; shot((i+1)%3,'wait')
                    g.click('.fr-draft:not([disabled]) >> nth=0',timeout=1500); made[i]+=1
            except Exception as e: pass
            g.wait_for_timeout(150)
        if timedout and slow.is_visible('#fr-autopick') and slow.get_attribute('#fr-autopick','aria-pressed')=='false':
            slow.click('#fr-autopick'); slow.wait_for_timeout(500); print('auto-pick on:',slow.inner_text('#fr-autopick'))
    print('done',[g.is_visible('.fr-done') for g in pg],'taps',made,'secs',round(time.time()-t0))
    A.wait_for_timeout(2500); shot(0,'done')
    sig=[]
    for g in pg:
        g.goto(g.url+'&frdebug'); g.wait_for_selector('.fr-done'); sig.append(g.evaluate("__fr.all()"))
    print('704 picks, same on every phone:',[len(x.split(',')) for x in sig],len(set(sig))==1)
    L=A.evaluate("BHGSOCIAL.league('%s')"%lg); print('status',L['status'],'friend picks',len(L['picks']),'saved picks',len(L.get('all','').split(',')))
    # replay from the friends' picks alone must equal the saved list
    A.evaluate("()=>{window.__a=BHGSOCIAL.league;}"); A.context.add_init_script("addEventListener('DOMContentLoaded',()=>{const t=setInterval(()=>{if(window.BHGSOCIAL&&!window.__p){window.__p=1;const f=BHGSOCIAL.league;BHGSOCIAL.league=async(c)=>{const l=await f(c);if(l)delete l.all;return l};clearInterval(t)}},1)})")
    A.reload(); A.wait_for_selector('.fr-done'); print('replay equals saved:',A.evaluate("__fr.all()")==L['all'],'(replayed without the saved list:',A.evaluate("!__fr.on().L.all"),')')
    A.context.add_init_script("window.__p=1")
    for g in pg: g.goto(B+'games/franchise.html?league='+lg+'&frdebug')
    season(pg,shot,lg)
    # delete an account: friends and names go too
    M.goto(B+'my-gm.html'); M.wait_for_selector('#ac-del'); M.click('#ac-del'); M.fill('#ac-delform [name=pw]','secret1'); M.click('#ac-delform button'); M.wait_for_selector('.ac-form [data-ac=in]',timeout=15000)
    A.goto(B+'games/online.html'); A.wait_for_selector('.fp-lg'); shot(0,'leagues'); A.goto(B+'friends.html'); A.wait_for_selector('.fp-code b'); shot(0,'home'); print('after Marcus deletes: friends',A.locator('.fp-rank li').count()-1); L=A.evaluate("BHGSOCIAL.league('%s')"%lg); print('names left in league',[x['name'] for x in L['m'].values()])
    print('ERRORS',errs)
if __name__=='__main__':
    # forward Google's addresses to the local Firebase emulators (real security rules, throwaway data)
    def h(r):
        q=r.request; host,rest=q.url.split('://',1)[1].split('/',1)
        to=('http://127.0.0.1:8080/'+rest) if host.startswith('firestore') else f'http://127.0.0.1:9099/{host}/{rest}'
        if q.method=='OPTIONS': return r.fulfill(status=200,headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'*'})
        try: a=r.fetch(url=to)
        except Exception as e: return r.abort()
        if a.status==403:
            import base64,time,urllib.request
            tok=json.loads(base64.urlsafe_b64decode(q.headers['authorization'].split('.')[1]+'==')); w=json.loads(q.post_data)['writes'][0]['update']
            if '/leagues/' not in w['name']: print('REFUSED write',w['name'].split('/documents/')[1].split('/')[0]); return r.fulfill(response=a,headers={**a.headers,'access-control-allow-origin':'*'})
            d=json.load(urllib.request.urlopen(urllib.request.Request('http://127.0.0.1:8080/v1/'+w['name'],headers={'Authorization':'Bearer owner'})))['fields']
            n=lambda f:len(f.get('picks',{}).get('arrayValue',{}).get('values',[]))
            print('REFUSED for',tok['user_id'][:5],'wanted pick',n(w['fields']),'league had',n(d),'turn',d['turn']['stringValue'][:5],'at',d['at']['timestampValue'],'now',time.strftime('%H:%M:%S',time.gmtime()),'secs',d['secs'])
        r.fulfill(response=a,headers={**a.headers,'access-control-allow-origin':'*'})
    with sync_playwright() as p: go(p,lambda c:c.route(re.compile(r'https://(identitytoolkit|firestore|securetoken)\.googleapis\.com/.*'),h),shots=False,webkit=True)
