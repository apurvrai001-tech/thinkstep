"""Create a synthetic local listening sample and measure warmed synthesis; no Gemini."""
import base64
import io
import json
import subprocess
import wave
from pathlib import Path
from playwright.sync_api import sync_playwright

CHROME = subprocess.check_output(['node', '-e', "process.stdout.write(require('@playwright/test').chromium.executablePath())"], text=True).strip()
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=CHROME,headless=True)
    page=browser.new_page(viewport={'width':1024,'height':768},reduced_motion='reduce')
    page.add_init_script('''window.nomiSamples=[];window.voiceAudio=null;
      const create=URL.createObjectURL;URL.createObjectURL=function(blob){if(blob.type==='audio/wav')window.nomiSamples.push(blob);return create.call(this,blob)};
      const play=HTMLMediaElement.prototype.play;HTMLMediaElement.prototype.play=function(){window.voiceAudio=this;return play.call(this)};''')
    try:
        page.goto('http://127.0.0.1:3199/voice');page.wait_for_load_state('networkidle')
        for name in ['Meet Nomi','Connect Gemini','Continue with Default Gemini']:
            page.get_by_role('button',name=name,exact=True).click()
        page.get_by_text('Nomi’s on-device voice is ready.',exact=True).wait_for(timeout=180000)
        page.get_by_role('button',name='Start Lesson',exact=True).click()
        page.get_by_role('textbox',name='Your reasoning').fill("I'm lost")
        page.get_by_role('button',name='Send This Reasoning',exact=True).click()
        page.wait_for_function("window.nomiSamples.length>=2 && window.voiceAudio.paused && [...document.querySelectorAll('[role=status]')].every(x=>!/(speaking|Starting|Preparing)/.test(x.textContent))",timeout=120000)
        data=page.evaluate('''async()=>Promise.all(window.nomiSamples.map(blob=>new Promise(resolve=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.readAsDataURL(blob)})))''')
        with wave.open('/tmp/thinkstep-kokoro-live-sample.wav','wb') as out:
            out.setnchannels(1);out.setsampwidth(2);out.setframerate(24000)
            for encoded in data:
                with wave.open(io.BytesIO(base64.b64decode(encoded.split(',')[1])),'rb') as part:
                    out.writeframes(part.readframes(part.getnframes()))
        metrics=page.evaluate("performance.getEntriesByName('nomi-kokoro-synthesis').map(x=>({duration:x.duration,...x.detail}))")
        Path('/tmp/thinkstep-kokoro-synthesis.json').write_text(json.dumps(metrics,indent=2))
        print(json.dumps(dict(chunks=len(data),metrics=metrics,sample='/tmp/thinkstep-kokoro-live-sample.wav')),flush=True)
    finally:browser.close()
