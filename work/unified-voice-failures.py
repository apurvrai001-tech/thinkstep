"""Synthetic worker failures and cancellations; no model download or Gemini."""
import json
import subprocess
import time
from playwright.sync_api import sync_playwright, expect

ROOT = 'http://127.0.0.1:3199'
CHROME = subprocess.check_output(['node', '-e', "process.stdout.write(require('@playwright/test').chromium.executablePath())"], text=True).strip()
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=CHROME, headless=True)
    try:
        for scenario in ['unsupported', 'low-memory', 'reset-loading', 'engine-failure', 'asset-integrity', 'muted-selection']:
            context = browser.new_context(viewport={'width': 1024, 'height': 768}, reduced_motion='reduce')
            page = context.new_page()
            errors, model_requests = [], []
            page.on('pageerror', lambda e: errors.append(str(e)))
            context.on('request', lambda r: model_requests.append(r.url) if '.onnx' in r.url else None)
            page.add_init_script('''window.deviceSpeechCalls=0;window.voiceCalls=[];window.fakeWorkers=[];
              speechSynthesis.speak=()=>{window.deviceSpeechCalls++};
              const play=HTMLMediaElement.prototype.play;
              HTMLMediaElement.prototype.play=function(){window.voiceAudio=this;window.voiceCalls.push(this.src);return play.call(this)};''')
            if scenario == 'unsupported':
                page.add_init_script('window.Worker=undefined')
            elif scenario == 'low-memory':
                page.add_init_script("Object.defineProperty(navigator, 'deviceMemory', {value: 2}); window.Worker=class {constructor(){window.fakeWorkers.push(this)}}")
            elif scenario in ['reset-loading', 'muted-selection']:
                page.add_init_script('''window.Worker=class {
                  constructor(){window.fakeWorkers.push(this)}
                  postMessage(){setTimeout(()=>this.onmessage?.({data:{type:'progress',progress:30}}),10)}
                  terminate(){this.terminated=true}
                };''')
            elif scenario == 'engine-failure':
                context.route('**/nomi-engine/espeak-engine.mjs', lambda route: route.abort())
            else:
                context.route('**/voices/af_heart.bin', lambda route: route.fulfill(status=200, content_type='application/octet-stream', body=b'corrupted fixture'))
            try:
                page.goto(ROOT if scenario == 'muted-selection' else ROOT + '/voice'); page.wait_for_load_state('networkidle')
                names = ['Meet Nomi', 'Check audio', 'Start Lesson'] if scenario == 'muted-selection' else ['Meet Nomi', 'Connect Gemini', 'Continue with Default Gemini', 'Start Lesson']
                for name in names:
                    page.get_by_role('button', name=name, exact=True).click()
                if scenario == 'muted-selection':
                    page.get_by_role('button', name='Tutor voice', exact=True).click()
                    page.get_by_role('button', name='Open settings', exact=True).click()
                    page.get_by_label('Nomi’s voice', exact=True).select_option('kokoro')
                    assert page.evaluate('window.fakeWorkers.length') == 0
                    assert not model_requests
                    page.get_by_role('button', name='Start New Run', exact=True).click()
                    expect(page.get_by_role('textbox', name='Your reasoning')).to_be_enabled()
                    assert page.evaluate('window.fakeWorkers.length') == 0
                    print(json.dumps({'scenario': scenario, 'modelDownloads': 0, 'resetStillMuted': True}), flush=True)
                    continue
                text = page.get_by_role('textbox', name='Your reasoning')
                text.fill("I'm lost")
                with page.expect_response(lambda r: r.url.endswith('/api/tutor/submit')) as reply:
                    page.get_by_role('button', name='Send This Reasoning', exact=True).click()
                page.get_by_text(reply.value.json()['guidance'], exact=True).wait_for()
                if scenario != 'reset-loading':
                    page.get_by_text('Narration could not play. Try replay or read Nomi’s reply.', exact=True).wait_for()
                    expect(text).to_be_enabled()
                    text.fill('Typing still works')
                else:
                    page.get_by_text('Preparing Nomi on this device… 30%. You can keep typing.', exact=True).first.wait_for()
                    expect(text).to_be_enabled()
                    text.fill('Typing during download')
                    assert page.evaluate('window.fakeWorkers.length===2 && window.fakeWorkers.every(x=>!x.terminated)'), 'Submitting should preserve background preparation'
                page.get_by_role('button', name='Open settings', exact=True).click()
                count = page.evaluate('window.voiceCalls.length')
                page.get_by_role('button', name='Start New Run', exact=True).click()
                if scenario == 'reset-loading':
                    assert page.evaluate('window.fakeWorkers.every(x=>x.terminated)')
                    page.evaluate("window.fakeWorkers.forEach(x=>x.onmessage?.({data:{type:'ready',loadMs:1,downloadedBytes:0,cacheHits:5}}))")
                time.sleep(0.3)
                assert page.evaluate('window.voiceCalls.length') == count, {'scenario': scenario, 'before': count, 'after': page.evaluate('window.voiceCalls')}
                assert page.evaluate('window.deviceSpeechCalls') == 0
                assert not errors, errors
                assert not model_requests
                if scenario == 'low-memory':
                    assert page.evaluate('window.fakeWorkers.length') == 0
                print(json.dumps({'scenario': scenario, 'typing': True, 'noSilentVoiceSubstitution': True, 'resetFenced': True}), flush=True)
            finally:
                context.close()
    finally:
        browser.close()
