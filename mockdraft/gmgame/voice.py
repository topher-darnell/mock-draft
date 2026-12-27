import json,sys,numpy as np,soundfile as sf
from kokoro_onnx import Kokoro
from script import L
K=Kokoro('/home/claude/tts/kokoro-v1.0.onnx','/home/claude/tts/voices-v1.0.bin'); v=sys.argv[1] if len(sys.argv)>1 else 'am_michael'
t=.05; out=[]; T=[]
for sc,cap,say,gap in L:
    a,sr=K.create(say or cap,voice=v,speed=1.18,lang='en-us'); nz=np.where(np.abs(a)>.012)[0]; a=a[max(0,nz[0]-200):nz[-1]+900]; d=len(a)/sr
    ws=cap.split(); w=[len(x.strip(".,!?'"))+1.6+(3.2 if x[-1] in '.?!' else 1.4 if x[-1]==',' else 0) for x in ws]; 
    if w: w[-1]-=min(3.2,w[-1]-1)
    c=0; words=[]
    for x,k in zip(ws,w): words.append([x,round(t+c/sum(w)*d,3)]); c+=k
    T.append(dict(s=sc,t=round(t,3),d=round(d,3),e=round(t+d+gap,3),w=words)); out.append((t,a)); t+=d+gap
buf=np.zeros(int((t+.1)*24000),np.float32)
for at,a in out: i=int(at*24000); buf[i:i+len(a)]+=a[:len(buf)-i]
sf.write(f'voice_{v}.wav',buf,24000); json.dump(dict(total=round(t,2),L=T),open(f'time_{v}.json','w')); print(v,round(t,1)); [print(x['s'],x['t'],x['d']) for x in T]
