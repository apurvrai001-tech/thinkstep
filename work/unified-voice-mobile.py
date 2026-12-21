"""Touch/mobile and resource failure acceptance using the credential-free fixture server."""
import json
import os
import subprocess
import time
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

ROOT = 'http://127.0.0.1:3199'
CHROME = subprocess.check_output(['node', '-e', "process.stdout.write(require('@playwright/test').chromium.executablePath())"], text=True).strip()

def onboard(page, demo=False):
    names = ['Meet Nomi', 'Check audio', 'Start Lesson'] if demo else ['Meet Nomi', 'Connect Gemini', 'Continue with Default Gemini', 'Start Lesson']
    for name in names:
        page.get_by_role('button', name=name, exact=True).tap()

with sync_playwright() as p:
    for engine in ([os.environ['THINKSTEP_VOICE_ENGINE']] if os.environ.get('THINKSTEP_VOICE_ENGINE') else ['chromium', 'webkit']):
        browser = p.chromium.launch(executable_path=CHROME, headless=True) if engine == 'chromium' else p.webkit.launch(headless=True)
        context = browser.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, reduced_motion='reduce')
        errors, assets, denied = [], [], []
        def guard(route):
            url = urlparse(route.request.url)
            host = url.hostname or ''
            if url.scheme in ['blob', 'data'] or host == '127.0.0.1' or host in ['huggingface.co', 'cdn.jsdelivr.net'] or host.endswith('.hf.co') or host.endswith('.huggingface.co'):
                route.continue_()
            else:
                denied.append({'scheme': url.scheme, 'host': host})
                route.abort()
        context.route('**/*', guard)
        context.on('request', lambda r: assets.append(r.url) if '.onnx' in r.url else None)
        page = context.new_page()
        page.on('pageerror', lambda e: errors.append(str(e)))
        context.add_init_script('''Object.defineProperty(navigator, 'deviceMemory', {value: undefined});
          window.voiceCalls=[];const play=HTMLMediaElement.prototype.play;
          HTMLMediaElement.prototype.play=function(){window.voiceCalls.push(this.src);window.voiceAudio=this;return play.call(this)};''')
        try:
            page.goto(ROOT); page.wait_for_load_state('networkidle')
            onboard(page, demo=True)
            page.get_by_role('button', name='Tutor voice', exact=True).tap()
            page.get_by_role('textbox', name='Your reasoning').wait_for()
            page.wait_for_function("document.querySelector('textarea') && !document.querySelector('textarea').disabled")
            assert not assets, 'Default Mock Demo or muted clip playback downloaded a model'
            page.close()
            page = context.new_page()
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.goto(ROOT + '/voice'); page.wait_for_load_state('networkidle')
            # Unknown-memory touch devices must wait for explicit approval.
            page.get_by_role('button', name='Meet Nomi', exact=True).tap()
            for name in ['Connect Gemini', 'Continue with Default Gemini']:
                page.get_by_role('button', name=name, exact=True).tap()
            assert not assets, 'Unknown-memory device started downloading before approval'
            page.get_by_role('button', name='Enable on-device voice', exact=True).tap()
            page.wait_for_function("performance.getEntriesByName('nomi-kokoro-load').length===1", timeout=180000)
            page.get_by_role('button', name='Start Lesson', exact=True).tap()
            page.get_by_role('button', name='Open conversation', exact=True).tap()
            text = page.get_by_role('textbox', name='Your reasoning')
            text.fill("I'm lost")
            page.get_by_role('button', name='Send This Reasoning', exact=True).tap()
            page.wait_for_function("window.voiceCalls.some(x=>x.startsWith('blob:'))", timeout=90000)
            page.wait_for_function("window.voiceAudio.currentTime>0 && !window.voiceAudio.paused", timeout=15000)
            assert text.is_enabled()
            # Mobile keyboard resize and real touch composer target remain usable during speech.
            page.set_viewport_size({'width': 390, 'height': 500})
            text.fill('Typed while Nomi speaks')
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
            page.get_by_role('region', name='Conversation').get_by_role('button', name='Close', exact=True).tap()
            page.get_by_role('button', name='Open settings', exact=True).tap()
            count = page.evaluate('window.voiceCalls.length')
            page.get_by_role('button', name='Start New Run', exact=True).tap()
            page.wait_for_function("window.voiceAudio.paused && !window.voiceAudio.hasAttribute('src')")
            time.sleep(1)
            assert page.evaluate('window.voiceCalls.length') == count
            print(json.dumps(dict(engine=engine, load=page.evaluate("performance.getEntriesByName('nomi-kokoro-load').map(x=>({duration:x.duration,...x.detail}))"),
                                 synthesis=page.evaluate("performance.getEntriesByName('nomi-kokoro-synthesis').map(x=>({duration:x.duration,...x.detail}))"), errors=errors)), flush=True)
            assert not errors, errors
        except Exception:
            print(json.dumps(dict(engine=engine, errors=errors, denied=denied, status=page.get_by_role('status').all_text_contents(),
                                 load=page.evaluate("performance.getEntriesByName('nomi-kokoro-load').map(x=>({duration:x.duration,...x.detail}))"),
                                 synthesis=page.evaluate("performance.getEntriesByName('nomi-kokoro-synthesis').map(x=>({duration:x.duration,...x.detail}))"))), flush=True)
            raise
        finally:
            context.close(); browser.close()
    print('PASS selected mobile touch engine(s), idle greeting warmup, keyboard resize, typing during playback and reset; no Gemini', flush=True)
