import sys,json,subprocess
from playwright.sync_api import sync_playwright
T=json.load(open('time_am_michael.json')); N=round(T['total']*30); k=int(sys.argv[1]); n=int(sys.argv[2]); a=N*k//n; z=N*(k+1)//n
ff=subprocess.Popen(['ffmpeg','-loglevel','error','-y','-f','image2pipe','-framerate','30','-c:v','mjpeg','-i','-','-vf','format=yuv420p','-c:v','libx264','-crf','19','-preset','veryfast','-threads','1',f'part{k}.mp4'],stdin=subprocess.PIPE)
with sync_playwright() as p:
    b=p.chromium.launch(); g=b.new_page(viewport={'width':1080,'height':1920}); g.goto('file:///home/claude/gmgame/page.html'); g.evaluate('t=>{TM=t;return document.fonts.ready}',T); g.evaluate('draw(1)'); g.wait_for_timeout(600)
    for i in range(a,z): g.evaluate('t=>{draw(t)}',i/30); ff.stdin.write(g.screenshot(type='jpeg',quality=92))
ff.stdin.close(); sys.exit(ff.wait())
