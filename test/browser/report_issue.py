"""A disposable report journey: opt-in capture, review, no silent sends, receipt and save."""
import os
import base64
from playwright.sync_api import expect, sync_playwright
URL = os.getenv('GAME_URL','http://127.0.0.1:4173')
png = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aY4sAAAAASUVORK5CYII=')
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox'])
    for width,height in [(1280,720),(1920,1080),(390,844),(844,390)]:
        page=browser.new_page(viewport={'width':width,'height':height},reduced_motion='reduce',has_touch=width<900)
        errors=[]; reports=[]
        page.on('pageerror',lambda e: errors.append(str(e)))
        def receive(route):
            if route.request.method == 'GET':
                route.fulfill(status=200,json={'available':True}); return
            data=route.request.post_data_json
            reports.append(data)
            route.fulfill(status=201,json={'receipt':data['id']})
        page.route('**/api/report-issue',receive)
        page.goto(URL)
        trigger=page.get_by_role('button',name='Report an issue',exact=True)
        expect(trigger).to_be_in_viewport(timeout=30000)
        trigger.click()
        dialog=page.get_by_role('dialog',name='Report an issue')
        expect(dialog).to_be_visible()
        expect(dialog.get_by_role('button',name='Send report')).to_be_disabled(timeout=15000)
        dialog.get_by_role('textbox',name='What happened?').fill('Synthetic report, no real user data.')
        dialog.locator('input[type=file]').set_input_files({'name':'fixture.png','mimeType':'image/png','buffer':png})
        expect(dialog.get_by_role('checkbox')).not_to_be_checked()
        assert not reports
        dialog.get_by_role('button',name='Send report').click()
        expect(dialog.get_by_text('Report received:',exact=False)).to_be_visible()
        assert len(reports)==1 and reports[0]['attachments']==[]
        dialog.get_by_role('button',name='Done').click()
        expect(dialog).not_to_be_visible()
        trigger.click()
        dialog.get_by_role('textbox',name='What happened?').fill('Synthetic report with chosen evidence.')
        dialog.locator('input[type=file]').set_input_files({'name':'fixture.png','mimeType':'image/png','buffer':png})
        dialog.get_by_role('checkbox').check()
        dialog.get_by_role('button',name='Send report').click()
        expect(dialog.get_by_text('Report received:',exact=False)).to_be_visible()
        assert len(reports)==2 and len(reports[1]['attachments'])==1
        dialog.get_by_role('button',name='Done').click()
        page.get_by_role('button',name='New GM Career',exact=True).click(); page.get_by_role('button',name='Confirm manager profile',exact=True).click()
        page.get_by_role('button',name='View club offer: Bristol Breakers').click()
        page.get_by_role('button',name='Accept job',exact=True).click()
        expect(page.locator('.gm-club-header')).to_contain_text('Bristol Breakers')
        expect(trigger).to_be_visible()
        trigger.click()
        expect(dialog).to_be_visible()
        dialog.get_by_role('button',name='Close report').click()
        expect(page.locator('.gm-club-header')).to_contain_text('Bristol Breakers')
        page.reload()
        expect(page.get_by_role('button',name='Continue',exact=True)).to_be_visible()
        assert not errors,errors
        print(f'{width}x{height}: text-only, explicit screenshot, receipt, and save retained',flush=True)
        page.close()
    page=browser.new_page(viewport={'width':1280,'height':720},reduced_motion='reduce')
    page.add_init_script("""() => {
      const media = navigator.mediaDevices;
      Object.defineProperty(media, 'getDisplayMedia', { configurable: true, value: async options => {
        if (options.audio !== false) throw Error('audio must be off');
        const canvas = document.createElement('canvas');canvas.width=320;canvas.height=180;
        const ctx=canvas.getContext('2d');let tick=0;
        const timer=setInterval(()=>{ctx.fillStyle=tick++%2?'#234':'#346';ctx.fillRect(0,0,320,180);},50);
        const stream=canvas.captureStream(15),track=stream.getVideoTracks()[0];
        const settings=track.getSettings.bind(track);
        track.getSettings=()=>({...settings(),displaySurface:'browser'});
        const stop=track.stop.bind(track);track.stop=()=>{clearInterval(timer);stop();window.captureStopped=true;};
        window.captureStopped=false;window.captureStream=stream;
        return stream;
      }});
    }""")
    page.goto(URL)
    button=page.get_by_role('button',name='Report an issue',exact=True)
    button.click(timeout=30000)
    dialog=page.get_by_role('dialog',name='Report an issue')
    dialog.get_by_role('button',name='Enable last 15 seconds').click()
    # Some headless Chromium builds lack capture encoders. Verify refusal
    # leaves no live capture, then exercise the state machine with a stub.
    indicator=page.locator('.hd-report-recording')
    page.wait_for_timeout(1000)
    if not indicator.is_visible():
        expect(dialog).to_be_visible()
        expect(dialog.locator('[role=status]')).not_to_be_empty()
        assert page.evaluate('!window.captureStream || window.captureStopped')
        page.evaluate("""() => {
          Object.defineProperty(navigator.mediaDevices,'getDisplayMedia',{configurable:true,value:async () => {
            const track={getSettings:()=>({displaySurface:'browser'}),addEventListener:()=>{},stop:()=>{window.captureStopped=true;}};
            window.captureStopped=false;
            return window.captureStream={getVideoTracks:()=>[track],getAudioTracks:()=>[],getTracks:()=>[track]};
          }});
          window.MediaRecorder=class {
            static isTypeSupported(){return true;}
            constructor(_stream,options){this.mimeType=options.mimeType;this.state='inactive';}
            start(){this.state='recording';}
            stop(){this.state='inactive';queueMicrotask(()=>{this.ondataavailable?.({data:new Blob([new Uint8Array([26,69,223,163])],{type:'video/webm'})});this.onstop?.();});}
          };
        }""")
        dialog.get_by_role('button',name='Enable last 15 seconds').click()
        print('Local encoder unsupported; verified graceful fallback, exercising mocked recording transport',flush=True)
    expect(indicator).to_be_visible()
    page.wait_for_timeout(6200)
    button.click()
    expect(dialog).to_be_visible()
    expect(dialog.locator('video')).to_have_count(2)
    assert page.evaluate('window.captureStopped && window.captureStream.getAudioTracks().length===0')
    expect(dialog.get_by_role('checkbox')).not_to_be_checked()
    dialog.get_by_role('button',name='Remove evidence').click()
    expect(dialog.locator('video')).to_have_count(0)
    dialog.get_by_role('button',name='Close report').click()
    print('Capture-state simulation: segment lifetime, freeze, opt-in and discard passed',flush=True)
    page.close()
    browser.close()
