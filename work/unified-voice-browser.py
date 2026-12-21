"""Local fixtures only. Real Q8/WASM inference; never contacts Gemini."""
import json
import subprocess
import time
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

ORIGIN = 'http://127.0.0.1:3199'
CHROME = subprocess.check_output(['node', '-e', "process.stdout.write(require('@playwright/test').chromium.executablePath())"], text=True).strip()

def rss(browser):
    session = browser.new_browser_cdp_session()
    try:
        processes = session.send('SystemInfo.getProcessInfo')['processInfo']
        ids = [str(int(x['id'])) for x in processes]
        values = subprocess.check_output(['ps', '-o', 'rss=', '-p', ','.join(ids)], text=True)
        return sum(int(x) for x in values.split()) * 1024
    finally:
        session.detach()

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=CHROME, headless=True, args=['--autoplay-policy=user-gesture-required'])
    context = browser.new_context(viewport={'width': 1440, 'height': 960}, reduced_motion='reduce')
    errors, downloads = [], []
    def guard(route):
        host = urlparse(route.request.url).hostname or ''
        if host == '127.0.0.1' or host in ['huggingface.co', 'cdn.jsdelivr.net'] or host.endswith('.hf.co') or host.endswith('.huggingface.co'):
            route.continue_()
        else:
            route.abort()
    context.route('**/*', guard)
    page = context.new_page()
    page.on('pageerror', lambda e: errors.append(str(e)))
    context.on('request', lambda r: downloads.append(r.url) if '.onnx' in r.url else None)
    page.add_init_script('''window.voiceCalls=[];const play=HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play=function(){window.voiceCalls.push(this.src);window.voiceAudio=this;return play.call(this)};''')
    results = []
    try:
        for run in ['cold', 'warm']:
            page.goto(ORIGIN + '/voice')
            page.wait_for_load_state('networkidle')
            assert not page.evaluate("performance.getEntriesByName('nomi-kokoro-load').length")
            before = rss(browser)
            began = time.perf_counter()
            page.get_by_role('button', name='Meet Nomi', exact=True).click()
            page.get_by_role('button', name='Connect Gemini', exact=True).click()
            page.get_by_role('button', name='Continue with Default Gemini', exact=True).click()
            page.get_by_text('Nomi’s on-device voice is ready.', exact=True).wait_for(timeout=180000)
            load = page.evaluate("performance.getEntriesByName('nomi-kokoro-load').map(x=>({duration:x.duration,...x.detail})).at(-1)")
            load['wallMs'] = (time.perf_counter() - began) * 1000
            loaded = rss(browser)
            page.get_by_role('button', name='Start Lesson', exact=True).click()
            text = page.get_by_role('textbox', name='Your reasoning')
            text.wait_for()
            page.wait_for_function("window.voiceCalls.filter(x=>x.endsWith('/lesson.mp3')).length===1")
            text.fill("I'm lost")
            page.get_by_role('button', name='Send This Reasoning', exact=True).click()
            page.wait_for_function("window.voiceCalls.some(x=>x.startsWith('blob:'))", timeout=90000)
            page.wait_for_function("window.voiceAudio.currentTime>0 && !window.voiceAudio.paused", timeout=15000)
            measurements = page.evaluate("performance.getEntriesByName('nomi-kokoro-synthesis').map(x=>({duration:x.duration,...x.detail}))")
            page.get_by_role('button', name='Open settings', exact=True).click()
            count = page.evaluate('window.voiceCalls.length')
            page.get_by_role('button', name='Start New Run', exact=True).click()
            page.wait_for_function("window.voiceAudio.paused && !window.voiceAudio.hasAttribute('src')")
            time.sleep(1)
            assert page.evaluate('window.voiceCalls.length') == count
            result = dict(run=run, load=load, synthesis=measurements, browserRssBefore=before, browserRssLoaded=loaded, browserRssAfter=rss(browser))
            results.append(result)
            print(json.dumps(result), flush=True)
        assert not errors, errors
        Path('/tmp/thinkstep-kokoro-measurements.json').write_text(json.dumps(results, indent=2))
        print('PASS real desktop Q8/WASM, initial clip once, dynamic playback and reset; no Gemini', flush=True)
    except Exception:
        print(json.dumps(dict(errors=errors, status=page.get_by_role('status').all_text_contents(), modelRequests=downloads)), flush=True)
        raise
    finally:
        context.close()
        browser.close()
