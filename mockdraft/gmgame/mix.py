import sys,json,subprocess,numpy as np,os,soundfile as sf
sys.path.insert(0,'/home/claude/mock-draft/mockdraft'); os.chdir('/home/claude/mock-draft/mockdraft'); import viral as V; os.chdir('/home/claude/gmgame')
T=json.load(open('time_am_michael.json')); by={l['s']:l for l in T['L']}; tot=T['total']; SR=V.SR
raw=subprocess.run(['ffmpeg','-loglevel','error','-i','voice_am_michael.wav','-af','highpass=f=80,acompressor=threshold=0.1:ratio=3:attack=5:release=80,volume=2.2','-f','f32le','-ac','2','-ar',str(SR),'-'],capture_output=True,check=True).stdout
vo=np.frombuffer(raw,np.float32).reshape(-1,2); vo=vo*(0.8/np.abs(vo).max())
mx=V.Mix(tot); 
def bed(n,a,b,v): mx.add(n,a,v,length=b-a,fin=.15,fout=.35,loop=True)
print({n:round(len(V.snd(n))/SR,1) for n in('kickoff','dread','cheer','hit','whoosh','kick','whistle','tvcheer','stadium')})
bed('kickoff',0,by['lock1']['t'],.55); bed('kickoff',by['d2']['t'],by['lock2']['t'],.55); bed('kickoff',by['r0']['t'],by['lock3']['t'],.55); bed('kickoff',by['k1']['t'],tot,.5)
for n in('lock1','lock2','lock3'): bed('dread',by[n]['t'],by[n]['e'],.6)
bed('stadium',by['r0']['t'],tot,.18)
env=np.abs(vo).max(1); k=int(SR*.05); env=np.convolve(env,np.ones(k)/k,'same')[::1]; g=np.clip(env/.06,0,1); k=int(SR*.12); g=np.convolve(g,np.ones(k)/k,'same'); n=min(len(g),len(mx.buf)); mx.buf[:n]*=(1-.62*g[:n])[:,None]
for l in T['L']:
    if l['s'] not in('fired1','rules2'): mx.add('whoosh',max(0,l['t']-.12),.22,length=.7)
for n in('lock1','lock2','lock3'):
    l=by[n]; st=l['t']-.06+.85; seg=(l['e']-l['t']-.85)/3
    for i in range(3): mx.add(V.tone(900+i*200,.16),st+i*seg,.8); mx.add(V.tone(700,.08),st+(i+.5)*seg,.35)
t=lambda s:by[s]['t']-.06
for at in(t('hook')+.05,t('rules')+1.15,t('r1')+2.9,t('fired1'),t('k2')+.75,t('k2')+1.15,t('h2')+1.25,t('h2')+1.75): mx.add('hit',at,.55)
for at in(t('r0'),t('d3')): mx.add('whistle',at,.3,length=1)
for at in(t('k1')+.3,t('k2')+.25): mx.add('kick',at,.6,length=1)
for at in(t('r2'),t('k1')+1.5,t('h1')+1.65): mx.add('cheer',at,.5,length=2.2,fout=.8)
mx.add(vo,0,1.0); mx.save('/home/claude/gmgame/a.m4a')
subprocess.run(['ffmpeg','-loglevel','error','-y','-i','v.mp4','-i','a.m4a','-map','0:v','-map','1:a','-c','copy','-movflags','+faststart','Browns GM choices sample.mp4'],check=True)
