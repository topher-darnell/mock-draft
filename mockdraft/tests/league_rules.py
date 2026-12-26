"""Tries to break the friends / league security rules (contest_admin.py) on the Firestore emulator. Every line says what must happen."""
import json, sys, time, requests
A='http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:%s?key=x'; D='projects/big-head-gm/databases/(default)/documents'; F='http://127.0.0.1:8080/v1/'+D
def user(e=None): 
    j=requests.post(A%'signUp',json={'email':e,'password':'secret1','returnSecureToken':True} if e else {'returnSecureToken':True}).json(); return j['localId'],j['idToken']
def enc(v):
    return {'booleanValue':v} if isinstance(v,bool) else {'integerValue':str(v)} if isinstance(v,int) else {'stringValue':v} if isinstance(v,str) else {'arrayValue':{'values':[enc(x) for x in v]}} if isinstance(v,list) else {'mapValue':{'fields':{k:enc(x) for k,x in v.items()}}}
def H(t): return {'Authorization':'Bearer '+t} if t else {}
def put(t,path,data,mask=None,times=('updated',),dele=False):
    w={'delete':f'{D}/{path}'} if dele else {'update':{'name':f'{D}/{path}','fields':{k:enc(v) for k,v in data.items()}},'updateTransforms':[{'fieldPath':x,'setToServerValue':'REQUEST_TIME'} for x in times]}
    if mask: w['updateMask']={'fieldPaths':mask}
    return requests.post(F+':commit',json={'writes':[w]},headers=H(t)).status_code==200
def get(t,path): return requests.get(f'{F}/{path}',headers=H(t)).status_code==200
def query(t,col,field,val):
    r=requests.post(F+':runQuery',headers=H(t),json={'structuredQuery':{'from':[{'collectionId':col}],**({'where':{'fieldFilter':{'field':{'fieldPath':field},'op':'ARRAY_CONTAINS','value':enc(val)}}} if field else {})}})
    return r.status_code==200
bad=0
def t(name,got,want):
    global bad; ok=got==want; bad+=not ok; print('ok  ' if ok else 'FAIL',name,'' if ok else f'(got {"allowed" if got else "denied"})')
a,at=user('a@x.co'); b,bt=user('b@x.co'); c,ct=user('c@x.co'); z,zt=user()
prof=lambda **k:{'name':'Al','look':'3.1','lv':1,'xp':5,'streak':1,'code':'ABCDEF',**k}
t('save my profile',put(at,'profiles/'+a,prof()),True); t("change someone else's profile",put(bt,'profiles/'+a,prof(name='Hacked')),False)
t('friend reads profile',get(bt,'profiles/'+a),True); t('anonymous fan reads profile',get(zt,'profiles/'+a),False); t('signed-out reads profile',get(None,'profiles/'+a),False); t('list everyone',query(ct,'profiles',None,None),False)
t('extra field in profile (email)',put(at,'profiles/'+a,prof(email='a@x.co')),False); t('30-letter name',put(at,'profiles/'+a,prof(name='x'*30)),False)
t('claim a friend code',put(at,'fcodes/ABCDEF',{'uid':a},times=()),True); t("steal a friend code",put(bt,'fcodes/ABCDEF',{'uid':b},times=()),False); t('list friend codes',query(bt,'fcodes',None,None),False)
u=sorted([a,b]); fid='_'.join(u); req={'u':u,'from':a,'ok':False}
t('ask someone to be friends',put(at,'friends/'+fid,req,times=('created',)),True); t('accept my own request',put(at,'friends/'+fid,{'ok':True},['ok'],()),False); t('stranger reads our friendship',get(ct,'friends/'+fid),False)
t('they accept',put(bt,'friends/'+fid,{'ok':True},['ok'],()),True); t('my friends list',query(at,'friends','u',a),True); t("someone else's friends list",query(ct,'friends','u',a),False)
v=sorted([b,c]); t('make two others friends',put(at,'friends/'+'_'.join(v),{'u':v,'from':b,'ok':False},times=('created',)),False); w=sorted([a,c]); t('make a friend without asking',put(at,'friends/'+'_'.join(w),{'u':w,'from':a,'ok':True},times=('created',)),False)
P=lambda team='',auto=False,name='Al':{'name':name,'look':'3.1','team':team,'auto':auto}
lg={'name':'Test','host':a,'uids':[a],'inv':[],'m':{a:P()},'status':'lobby','secs':15,'rounds':2,'cap':True,'picks':[]}; X='leagues/GGGGGG'
t('anonymous fan makes a league',put(zt,'leagues/HHHHHH',{**lg,'host':z,'uids':[z],'m':{z:P()}},times=('created','updated')),False)
t('make a league',put(at,X,lg,times=('created','updated')),True); t('make a league with someone else in it',put(at,'leagues/JJJJJJ',{**lg,'uids':[a,c],'m':{a:P(),c:P()}},times=('created','updated')),False)
t('invite',put(at,X,{'inv':[b]},['inv']),True); t('invited friend sees it in a list',query(bt,'leagues','inv',b),True); t("list someone else's leagues",query(ct,'leagues','uids',a),False); t('list all leagues',query(ct,'leagues',None,None),False)
m={a:P(),b:P(name='Bo')}
t('join as somebody else',put(ct,X,{'uids':[a,b],'m':m,'inv':[]},['uids','m','inv']),False); t('join',put(bt,X,{'uids':[a,b],'m':m,'inv':[]},['uids','m','inv']),True)
m2=json.loads(json.dumps(m)); m2[a]['team']='KC'; t("change a friend's team",put(bt,X,{'m':m2},['m']),False)
m[b]['team']='KC'; t('pick my team',put(bt,X,{'m':m},['m']),True); m[a]['team']='PIT'; t('host picks a team',put(at,X,{'m':m},['m']),True)
t('player changes settings',put(bt,X,{'secs':60},['secs']),False); t('host changes settings',put(at,X,{'secs':20},['secs']),True); put(at,X,{'secs':15},['secs']); t('player takes over as host',put(bt,X,{'host':b},['host']),False); t('player deletes the league',put(bt,X,{},dele=True),False)
st={'status':'draft','seed':7,'dv':'2026-12-25','turn':b,'inv':[]}
t('player starts the draft',put(bt,X,st,list(st),('at','updated')),False); t('host starts the draft',put(at,X,st,list(st),('at','updated')),True); t('join after it started',put(ct,X,{'uids':[a,b,c],'m':{**m,c:P()}},['uids','m']),False)
pk=lambda tok,picks,turn,status='draft':put(tok,X,{'picks':picks,'turn':turn,'status':status},['picks','turn','status'],('at','updated'))
t('pick when it is not my turn',pk(at,[1],a),False); t('stranger picks',pk(ct,[1],a),False); t('two picks at once',pk(bt,[1,2],a),False); t('my pick',pk(bt,[1],a),True); t('change an old pick',pk(at,[9,2],b),False); t('pick without the clock restarting',put(at,X,{'picks':[1,2],'turn':b},['picks','turn']),False)
m3=json.loads(json.dumps(m)); m3[a]['team']='BUF'; t('switch teams mid-draft',put(at,X,{'m':m3},['m']),False)
t("turn on a friend's auto-pick",put(bt,X,{'m':{**m,a:{**m[a],'auto':True}}},['m']),False); time.sleep(16.5); t('pick for a friend after time runs out',pk(bt,[1,2],b),True)
m[b]['auto']=True; t('turn on my auto-pick',put(bt,X,{'m':m},['m']),True); t('pick for a friend on auto',pk(at,[1,2,3],a),True); t('last pick',pk(at,[1,2,3,4],'','drafted'),True); t('pick after the draft is over',pk(at,[1,2,3,4,5],a),False)
t('save the full draft',put(bt,X,{'all':'1,2,3'},['all']),True); t('rewrite the full draft',put(at,X,{'all':'9'},['all']),False)
g={'p':'{}','name':'Al'}; t('account save still works',put(at,'users/'+a,g),True); t("read someone's account save",get(bt,'users/'+a),False); t('votes still work',put(None,'votes/w1',{'a':1},times=()),True)

# ---------- the seasons ----------
import base64
class B(bytes): pass
_enc=enc
def enc(v): return {'bytesValue':base64.b64encode(v).decode()} if isinstance(v,bytes) else _enc(v)
m[b]['auto']=False; t('turn my auto-pick back off',put(bt,X,{'m':m},['m']),True)
def S_(tok,data,times=('updated',),state=None,st=None,path=X):
    ws=[{'update':{'name':f'{D}/{path}','fields':{k:enc(v) for k,v in data.items()}},'updateMask':{'fieldPaths':list(data)},'updateTransforms':[{'fieldPath':x,'setToServerValue':'REQUEST_TIME'} for x in times]}]
    if state is not None: ws.append({'update':{'name':f'{D}/{path}/state/s','fields':{'n':enc(state),'z':enc(b'zip')}}})
    return requests.post(F+':commit',json={'writes':ws},headers=H(tok)).status_code==200
AU=('at','updated')
go=lambda tok,step,state=0,**k: S_(tok,{'status':'season','step':step,'log':[],'offers':[],'bids':{},'turn':'','label':'2026 · Week 1',**k},AU,state=step if state==0 else state)
t('start the season before a friend is ready',go(bt,1),False); t('ready up',S_(bt,{'till':{b:1}}),True); t('ready up a friend',S_(bt,{'till':{b:1,a:1}}),False); t('stranger readies',S_(ct,{'till':{b:1,c:1}}),False)
t('season without saving the league',go(at,1,None),False); t('saved league says another step',go(at,1,5),False); t('stranger plays the week',go(ct,1),False); t('last one ready plays it',go(at,1),True)
t('friend loads the league',get(bt,X+'/state/s'),True); t('stranger loads the league',get(ct,X+'/state/s'),False)
def raws(tok): return requests.post(F+':commit',json={'writes':[{'update':{'name':f'{D}/{X}/state/s','fields':{'n':enc(1),'z':enc(b'cheat')}}}]},headers=H(tok)).status_code==200
t('overwrite the saved league',raws(at),False)
t('jump ahead without a friend',go(bt,2),False); t('host goes without waiting',go(at,2),True); t('host skips two weeks alone',go(at,4),False)
S_(bt,{'till':{b:8}}); t('friend ready until week 8: play 4 weeks',go(at,6,till={b:8,a:6}),True); t('further than the friend said',go(at,9),False); t('go back a week',go(at,5),False)
rel={'u':b,'k':'rel','p':3}
t('release a player',S_(bt,{'log':[rel]}),True); t('move in a friend\'s name',S_(at,{'log':[rel,{'u':b,'k':'rel','p':4}]}),False); t('erase a move',S_(at,{'log':[]}),False); t('change an old move',S_(at,{'log':[{'u':b,'k':'rel','p':9},{'u':a,'k':'rel','p':4}]}),False); t('made-up kind of move',S_(at,{'log':[rel,{'u':a,'k':'win'}]}),False)
O=lambda u,to,i='o1',**k:{'id':i,'u':u,'to':to,'gp':[5],'rp':[6],'gk':['2027-1-KC'],'rk':[],**k}
o1=O(b,a); t('offer a trade',S_(bt,{'offers':[o1]}),True); t('offer in a friend\'s name',S_(bt,{'offers':[o1,O(a,b,'o2')]}),False); t('offer to a stranger',S_(bt,{'offers':[o1,O(b,c,'o2')]}),False); t('stranger pulls the offer',S_(ct,{'offers':[]}),False)
t('accept my own offer',S_(bt,{'offers':[],'log':[rel,{'u':b,'k':'ft','o':o1}]}),False); t('accept something they never offered',S_(at,{'offers':[],'log':[rel,{'u':a,'k':'ft','o':O(b,a,'o1',rp=[])}]}),False); t('log a friend trade with no offer',S_(at,{'log':[rel,{'u':a,'k':'ft','o':o1}]}),False)
t('accept the trade',S_(at,{'offers':[],'log':[rel,{'u':a,'k':'ft','o':o1}]}),True); S_(bt,{'offers':[o1]}); t('decline a trade',S_(at,{'offers':[]}),True); S_(bt,{'offers':[o1]}); t('take back my offer',S_(bt,{'offers':[]}),True)
t('free agent offer',S_(bt,{'bids':{b:'5:10.5'}}),True); t('change a friend\'s free agent offer',S_(at,{'bids':{b:'','x':''}}),False); t('mine next to theirs',S_(at,{'bids':{b:'5:10.5',a:'7:3'}}),True)
t('rookie draft starts',go(at,7,turn=b),True); r1={'u':b,'k':'rk','p':9}; t('rookie pick out of turn',S_(at,{'log':[r1],'turn':a},AU),False); t('rookie pick',S_(bt,{'log':[r1],'turn':a},AU),True); t('pick again',S_(bt,{'log':[r1,{'u':a,'k':'rk','p':8}],'turn':b},AU),False)
time.sleep(16); t('rookie pick after time runs out',S_(bt,{'log':[r1,{'u':a,'k':'rk','p':8}],'turn':''},AU),True)
t('put a friend on autopilot',S_(bt,{'away':[a]}),False); t('autopilot for me',S_(bt,{'away':[b]}),True); t('no waiting for autopilot',go(at,9),True); t('take over again',S_(bt,{'away':[]}),True); t('host sets autopilot',S_(at,{'away':[b]}),True); S_(bt,{'away':[]})
g2={**m[b],'name':'Computer','look':'','auto':True,'gone':True}; t('leave the league',S_(bt,{'away':[b],'m':{**m,b:g2}}),True); t('rename a friend',S_(bt,{'away':[b],'m':{**m,b:g2,a:{**m[a],'name':'Bad'}}}),False)

# ---------- messages, blocks, reports ----------
import os, re
here=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0,here+'/..'); import contest_admin as CA
js=open(here+'/../../docs/chat.js',encoding='utf-8').read()
t('app and database use the same word lists',(re.search(r'const WORDS = "(.*)";',js).group(1),re.search(r'const PRIVATE = "(.*)";',js).group(1))==(CA.CHAT_WORDS,CA.CHAT_PRIVATE),True)
def many(tok,*ws):
    out=[]
    for path,data,mask,times in ws:
        w={'update':{'name':f'{D}/{path}','fields':{k:enc(v) for k,v in data.items()}},'updateTransforms':[{'fieldPath':x,'setToServerValue':'REQUEST_TIME'} for x in times]}
        if mask is not None: w['updateMask']={'fieldPaths':mask}
        out.append(w)
    return requests.post(F+':commit',json={'writes':out},headers=H(tok)).status_code==200
n=[0]
def say(tok,me,text,frm=None,pair=None):
    n[0]+=1; pr=pair or fid; mid=f'M{n[0]:03d}'; time.sleep(.6)
    say.last=mid; return many(tok,(f'friends/{pr}/msgs/{mid}',{'from':frm or me,'text':text},None,['at']),(f'friends/{pr}',{'lf':me},['lf'],['la','s0' if pr.split('_')[0]==me else 's1']))
OWN={'Authorization':'Bearer owner'}
def own(path,data): return requests.post(F+':commit',json={'writes':[{'update':{'name':f'{D}/{path}','fields':{k:enc(v) for k,v in data.items()}}}]},headers=OWN).ok
def raw(path): return requests.get(f'{F}/{path}',headers=OWN).json().get('fields')
t('message before anyone turned chat on',say(at,a,'hi'),False)
t('turn on messages',put(at,'chatters/'+a,{'ok':True},times=('at',)),True); t('message a friend who has not turned it on',say(at,a,'hi'),False)
t('turn it on for someone else',put(at,'chatters/'+b,{'ok':True},times=('at',)),False); t('under 13 answer',put(bt,'chatters/'+b,{'ok':False},times=('at',)),True); t('message someone under 13',say(at,a,'hi'),False); t('under 13 sends',say(bt,b,'hi'),False); t('change my age answer',put(bt,'chatters/'+b,{'ok':True},times=('at',)),False)
own('chatters/'+b,{'ok':True})
t('message a friend',say(at,a,'good pick, 28-3 lol'),True); m1=say.last; t('friend answers',say(bt,b,'thanks! trade?'),True); m2=say.last
t('emoji and new lines',say(at,a,'nice \U0001F3C8\nrun it back'),True)
for w in ('you are a BITCH','oh fuck','multi\nline fuck','kys','call me 555-123-4567','me@mail.com','go to www.site','http://x','free.com'): t('refused: '+w.replace('\n',' '),say(at,a,w),False)
for w in ('Dick Butkus','14-3 and 28-3 21-17','grape Hancock class','Mr. Coe is cocky'): t('allowed: '+w,say(at,a,w),True)
t('empty message',say(at,a,''),False); t('301 letters',say(at,a,'x'*301),False); t('300 letters',say(at,a,'x'*300),True)
t('write as my friend',say(at,a,'I quit',frm=b),False); t('stranger writes in our chat',say(ct,c,'hi'),False); t('message without marking it sent',put(at,f'friends/{fid}/msgs/ZZ',{'from':a,'text':'hi'},times=('at',)),False)
def lst(tok,pr=None): return requests.post(f'{F}/friends/{pr or fid}:runQuery',headers=H(tok),json={'structuredQuery':{'from':[{'collectionId':'msgs'}],'orderBy':[{'field':{'fieldPath':'at'},'direction':'DESCENDING'}],'limit':60}}).status_code==200
t('read our chat',lst(bt),True); t('stranger reads our chat',lst(ct),False); t('anonymous fan reads it',lst(zt),False)
say(at,a,'one'); t('flood: two messages at once',many(at,(f'friends/{fid}/msgs/Q1',{'from':a,'text':'two'},None,['at']),(f'friends/{fid}',{'lf':a},['lf'],['la','s0' if fid.split('_')[0]==a else 's1'])),False)
t('mark as read',many(bt,(f'friends/{fid}',{},[],['s0' if fid.split('_')[0]==b else 's1'])),True); f1=raw('friends/'+fid); t('marking read keeps the friendship',bool(f1 and f1.get('ok',{}).get('booleanValue') and 'u' in f1),True)
t('mark read for my friend',many(bt,(f'friends/{fid}',{},[],['s0' if fid.split('_')[0]==a else 's1'])),False); t("edit someone's message",put(bt,f'friends/{fid}/msgs/{m1}',{'text':'x'},['text'],()),False); t("delete someone's message",put(bt,f'friends/{fid}/msgs/{m1}',{},dele=True),False)
R=lambda by,who,mid,text,**k:{'by':by,'who':who,'pair':fid,'mid':mid,'text':text,'why':'mean','name':'Al','done':False,**k}
t('report a real message',put(bt,f'reports/{m1}_{b}',R(b,a,m1,'good pick, 28-3 lol'),times=('at',)),True); t('report a made-up message',put(bt,f'reports/{m1}_{b}x',R(b,a,m1,'something awful'),times=('at',)),False); t('report changed words',put(at,f'reports/{m2}_{a}',R(a,b,m2,'something awful'),times=('at',)),False); t('stranger reports our chat',put(ct,f'reports/{m1}_{c}',R(c,a,m1,'good pick, 28-3 lol'),times=('at',)),False)
def rep(tok): return requests.post(F+':runQuery',headers=H(tok),json={'structuredQuery':{'from':[{'collectionId':'reports'}],'where':{'fieldFilter':{'field':{'fieldPath':'done'},'op':'EQUAL','value':enc(False)}}}}).status_code==200
t('normal account reads reports',rep(at),False); t('make myself a moderator',put(ct,'admins/'+c,{'push':''},times=()),False); t('ban someone without being a moderator',put(ct,'bans/'+a,{'why':'mean'},times=('at',)),False)
own('admins/'+c,{'push':''}); t('moderator reads reports',rep(ct),True); t('moderator saves alert id',put(ct,'admins/'+c,{'push':'tok'},['push'],()),True)
t('moderator bans',many(ct,('bans/'+a,{'why':'mean'},None,['at']),(f'reports/{m1}_{b}',{'done':True,'act':'ban'},['done','act'],[])),True); t('banned account writes',say(at,a,'hi'),False); t('banned account lifts its own ban',put(at,'bans/'+a,{},dele=True),False); t('their friend can still write',say(bt,b,'hi'),True)
t('block',put(bt,f'blocks/{b}_{a}',{'by':b,'who':a,'name':'Al'},times=('at',)),True); t("block in someone else's name",put(ct,f'blocks/{b}_{c}',{'by':b,'who':c,'name':'C'},times=('at',)),False); t('blocked person sees the block',get(at,f'blocks/{b}_{a}'),False); put(bt,'friends/'+fid,{},dele=True); t('old chat after unfriending',lst(at),False)
t('blocked person asks again',put(at,'friends/'+fid,req,times=('created',)),False); t('unblock',put(bt,f'blocks/{b}_{a}',{},dele=True),True); t('then they can ask',put(at,'friends/'+fid,req,times=('created',)),True)
print('ALL GOOD' if not bad else f'{bad} FAILED'); sys.exit(bad>0)
