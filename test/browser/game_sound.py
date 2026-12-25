"""Sound: menus, music, the live match and the volume settings. A browser cannot say how a sound comes across, so this
checks which files are played and when, that a real signal reaches the output, that mute is silence, that the choices
outlast a reload, and that missing files never stop the game. Uses a disposable fictional career.
Run against a built preview: GAME_URL=http://127.0.0.1:4173 python test/browser/game_sound.py"""
import os
import re
import sys
from playwright.sync_api import expect, sync_playwright

URL = os.getenv('GAME_URL', 'http://127.0.0.1:4173')
LISTEN = """(() => {
  const heard = window.heard = [], names = new WeakMap(), bytes = new WeakMap();
  const read = Response.prototype.arrayBuffer;
  Response.prototype.arrayBuffer = async function() { const data = await read.call(this); bytes.set(data, this.url.split('/').pop()); return data; };
  const decode = BaseAudioContext.prototype.decodeAudioData;
  BaseAudioContext.prototype.decodeAudioData = async function(data) { const name = bytes.get(data); const sound = await decode.call(this, data); names.set(sound, name); return sound; };
  const start = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function(...at) { heard.push({name: names.get(this.buffer), loop: this.loop, seconds: this.buffer.duration}); return start.apply(this, at); };
  const connect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function(to, ...rest) {
    if (to instanceof AudioDestinationNode) {
      const meter = this.context.createAnalyser(); meter.fftSize = 32768; connect.call(this, meter); (window.meters ??= []).push(meter);
    }
    return connect.call(this, to, ...rest);
  };
  window.loudness = () => Math.max(0, ...(window.meters ?? []).map(meter => { const wave = new Float32Array(meter.fftSize); meter.getFloatTimeDomainData(wave); return Math.sqrt(wave.reduce((sum, v) => sum + v * v, 0) / wave.length); }));
  window.tracks = [];
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function() { if (!tracks.includes(this)) tracks.push(this); return play.call(this); };
  window.playing = () => tracks.filter(t => !t.paused && t.volume > 0 && t.currentTime > 0).map(t => t.src.split('/').pop());
})()"""


def open_game(browser, **options):
    page = browser.new_page(viewport={'width': 1600, 'height': 1000}, **options)
    page.set_default_timeout(20000)
    page.errors = []
    page.on('pageerror', lambda error: page.errors.append(str(error)))
    page.add_init_script(LISTEN)
    page.goto(URL)
    return page


def button(page, name):
    return page.get_by_role('button', name=name, exact=True)


def heard(page, name, more_than=0):
    page.wait_for_function('([name, n]) => heard.filter(s => s.name === name + ".ogg").length > n', arg=[name, more_than])


def journey(browser):
    page = open_game(browser, reduced_motion='reduce')
    page.wait_for_timeout(300)
    assert page.evaluate('heard.length + tracks.length') == 0, 'silent until the player does something'
    button(page, 'Settings').click()
    heard(page, 'ui-press')
    page.wait_for_function('playing().includes("music-tip-off.ogg")')
    overall = page.get_by_role('slider', name='Overall volume')
    music = page.get_by_role('slider', name='Music')
    expect(overall).to_have_value('80')
    # The slider changes what is playing, and nothing is louder than the slider allows.
    page.wait_for_function('Math.abs(tracks[0].volume - .64 * .2025) < .001')
    music.fill('20')
    page.wait_for_function('Math.abs(tracks[0].volume - .64 * .04) < .001')
    # Off is off: the music stops where it is, and presses make no sound.
    page.get_by_role('checkbox', name='Sound', exact=True).uncheck()
    page.wait_for_function('tracks[0].paused')
    expect(music).to_be_disabled()
    count = page.evaluate('heard.length')
    button(page, 'Back to main menu').click()
    button(page, 'Settings').click()
    page.wait_for_timeout(300)
    assert page.evaluate('heard.length') == count
    page.reload()
    button(page, 'Settings').click()
    expect(page.get_by_role('checkbox', name='Sound', exact=True)).not_to_be_checked()
    expect(music).to_have_value('20')
    page.wait_for_timeout(300)
    assert page.evaluate('heard.length + tracks.length') == 0, 'a muted game stays silent after a reload'
    page.get_by_role('checkbox', name='Sound', exact=True).check()
    page.wait_for_function('playing().includes("music-tip-off.ogg")')
    button(page, 'Restore default preferences').click()
    expect(music).to_have_value('45')
    button(page, 'Back to main menu').click()
    heard(page, 'ui-back')

    # A career has its own music; a quieter existing track plays under the match crowd.
    for name in ('New GM Career', 'Confirm manager profile', 'View club offer: Bristol Breakers', 'Accept job'):
        button(page, name).click()
    heard(page, 'ui-confirm')
    page.wait_for_function('playing().length === 1 && playing()[0] === "music-front-office.ogg"')
    page.get_by_role('navigation', name='Main navigation').get_by_role('button', name='Roster', exact=True).click()
    heard(page, 'ui-page')
    button(page, 'GM Office').click()
    button(page, 'Match preview').click()
    button(page, 'Coach Live').click()
    heard(page, 'crowd')
    crowd = page.evaluate('heard.find(s => s.name === "crowd.ogg")')
    assert crowd['loop'] and abs(crowd['seconds'] - 14) < .01, crowd
    page.wait_for_function('playing().length === 1 && ["music-tip-off.ogg","music-road-trip.ogg"].includes(playing()[0])')
    page.wait_for_function('tracks.some(t => !t.paused && Math.abs(t.volume - .64 * .2025 * .4) < .001)')
    page.wait_for_function('loudness() > .002')
    for _ in range(80):
        if button(page, 'View Results').count():
            break
        if button(page, 'Advance to next period').count():
            horns = page.evaluate('heard.filter(s => s.name === "buzzer.ogg").length')
            assert horns, 'a period ends with the horn'
            button(page, 'Advance to next period').click()
        else:
            button(page, 'Play Next Minute').click()
    heard(page, 'buzzer', 3)
    heard(page, 'whistle', 3)
    assert page.evaluate('heard.some(s => ["cheer.ogg", "groan.ogg"].includes(s.name))')
    # The quick mute silences the hall at once and is the same setting as the one in Settings.
    page.get_by_role('button', name='Sound', exact=True).click()
    page.wait_for_function('loudness() < .00001')
    assert page.evaluate('JSON.parse(localStorage["hardwood-display-settings-v1"]).sound.on') is False
    page.get_by_role('button', name='Sound', exact=True).click()
    page.wait_for_function('loudness() > .002')
    button(page, 'View Results').click()
    page.wait_for_function('playing().length === 1')
    assert not page.errors, page.errors
    page.close()

def match_music_optout(browser):
    page=open_game(browser,reduced_motion='reduce')
    button(page,'Settings').click()
    page.get_by_role('checkbox',name='Background music during matches').uncheck()
    button(page,'Back to main menu').click()
    for name in ('New GM Career', 'Confirm manager profile','View club offer: Bristol Breakers','Accept job','GM Office','Match preview','Coach Live'):
        button(page,name).click()
    heard(page,'crowd')
    page.wait_for_function('playing().length === 0')
    assert page.evaluate('JSON.parse(localStorage["hardwood-display-settings-v1"]).sound.matchMusic') is False
    page.wait_for_function('loudness() > .002')
    assert not page.errors,page.errors
    page.close()


def play_by_play(browser):
    """With motion on, each sound belongs to the play that has just been shown."""
    page = open_game(browser)
    button(page, 'Skip').click() if button(page, 'Skip').count() else page.keyboard.press('Escape')
    for name in ('New GM Career', 'Confirm manager profile', 'View club offer: Bristol Breakers', 'Accept job', 'GM Office', 'Match preview', 'Coach Live'):
        button(page, name).click()
    page.get_by_label('Playback speed').select_option('Fast')
    page.get_by_label('Court coverage').select_option('all')
    button(page, 'Tip Off').click()
    heard(page, 'whistle')
    page.wait_for_function('["swish.ogg", "rim.ogg"].every(name => heard.some(s => s.name === name))', timeout=60000)
    button(page, 'Pause and Coach').click()
    # Every basket shown so far was heard once: scores and swishes agree, free throws one point at a time.
    page.wait_for_timeout(1200)
    feed = page.locator('.live-feed li').all_inner_texts()
    points = sum(int(m.group(1)) for line in feed if (m := re.search(r'makes (\d)/\d free', line)))
    baskets = sum(1 for line in feed if ' scores ' in line) + points
    swishes = page.evaluate('heard.filter(s => s.name === "swish.ogg").length')
    assert baskets and swishes == baskets, (swishes, baskets, feed)
    assert not page.errors, page.errors
    page.close()


def broken_files(browser):
    """Damaged or missing sound files leave a silent game that still works."""
    page = browser.new_page(viewport={'width': 1600, 'height': 1000}, reduced_motion='reduce')
    page.set_default_timeout(20000)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.add_init_script(LISTEN)
    asked = []
    page.route('**/audio/ui-*.ogg', lambda route: (asked.append(route.request.url), route.fulfill(status=404)))
    page.route(re.compile(r'/audio/(?!ui-).*\.ogg'), lambda route: (asked.append(route.request.url), route.fulfill(status=200, body='not a sound')))
    page.goto(URL)
    for name in ('New GM Career', 'Confirm manager profile', 'View club offer: Bristol Breakers', 'Accept job', 'GM Office', 'Match preview', 'Coach Live', 'Play Next Minute'):
        button(page, name).click()
    expect(page.locator('.lead-track li')).to_have_count(1)
    page.wait_for_timeout(1500)
    tunes = [url for url in asked if 'music' in url]
    assert 1 <= len(tunes) <= 6, f'a bad track must not be asked for over and over: {tunes}'
    assert not errors, errors
    page.close()


with sync_playwright() as pw:
    chrome = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox'])
    for part in (journey, match_music_optout, play_by_play, broken_files):
        if len(sys.argv) < 2 or part.__name__ in sys.argv[1:]:
            part(chrome)
    chrome.close()
print('Sound: menus, music, match cues, volumes, mute, reload and broken files behave.')
