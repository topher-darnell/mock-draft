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
print('ALL GOOD' if not bad else f'{bad} FAILED'); sys.exit(bad>0)
