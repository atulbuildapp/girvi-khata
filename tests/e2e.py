# डेमो मोड में पूरा flow browser में चलाता है:  python3 tests/e2e.py [screenshot-folder]
import sys, threading, functools, http.server, pathlib
from playwright.sync_api import sync_playwright
root = pathlib.Path(__file__).resolve().parent.parent / 'app'
out = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else '.')
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Q, directory=str(root)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
base = f'http://127.0.0.1:{srv.server_port}'
with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page(viewport={'width': 412, 'height': 900}, device_scale_factor=2, accept_downloads=True)
    errors = []
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.on('dialog', lambda d: d.accept())
    def fill(**kw):
        for k, v in kw.items(): pg.fill(f'[name={k}]', v)
    save = lambda: pg.click('button:has-text("Save करें")')

    # developer: ID बनाओ और password reset करो
    pg.goto(base + '/developer/index.html'); fill(email='a@b.com', password='admin123'); pg.click('text=लॉगिन करें')
    fill(shopName='श्री बालाजी ज्वेलर्स', loginId='balaji', password='secret1'); pg.click('text=ID बनाएँ >> nth=-1')
    pg.wait_for_selector('text=ID: balaji')
    pg.locator('.card', has_text='balaji').locator('[data-act=reset]').click(); fill(password='newpass1') if False else pg.fill('dialog [name=password]', 'newpass1'); save()
    pg.wait_for_selector('dialog', state='detached'); pg.screenshot(path=out / '1-developer.png')

    # गिरवी: पुराना password fail, नया चले
    pg.goto(base + '/girvi/index.html'); fill(loginId='balaji', password='secret1'); pg.click('text=लॉगिन करें')
    pg.wait_for_selector('.toast'); assert pg.locator('#q').count() == 0
    fill(password='newpass1'); pg.click('text=लॉगिन करें'); pg.wait_for_selector('#q')

    pg.click('[data-act=addClient]')
    fill(name='रमेश कुमार', mobile='9876543210', khata='A-101', idNo='XXXX 1234'); pg.fill('[name=address]', 'मेन बाज़ार, जयपुर')
    from PIL import Image
    Image.effect_noise((2400, 1800), 90).convert('RGB').save(out / 'noise.jpg', quality=95)
    pg.set_input_files('[name=photo]', out / 'noise.jpg'); save()
    pg.wait_for_selector('[data-act=newLoan]')
    size = pg.evaluate("Object.values(JSON.parse(localStorage['girvi-demo']).data).flatMap(d=>Object.values(d.photos))[0].photo.length*0.75/1024")
    print('photo KB', round(size, 1)); assert size <= 20

    pg.click('[data-act=newLoan]')
    fill(iname='सोने की चेन', iweight='12.5', ivalue='80000', itag='CH-1')
    pg.click('#more'); pg.locator('[name=iname]').nth(1).fill('चांदी की पायल'); pg.locator('[name=iweight]').nth(1).fill('80'); pg.locator('[name=ivalue]').nth(1).fill('6000')
    fill(amount='50000', date='2025-06-10'); save()
    pg.wait_for_selector('[data-act=pay]')

    pg.click('[data-act=pay]'); fill(date='2025-09-09'); assert pg.inner_text('#due') == '₹53,000'
    fill(amount='13000'); save(); pg.wait_for_selector('dialog', state='detached')
    pg.click('[data-act=pay]'); fill(amount='999999'); save(); pg.wait_for_selector('text=रकम बाकी से ज्यादा है'); pg.click('[data-x]')
    pg.locator('[data-act=release]').nth(1).click(); save(); pg.wait_for_selector('[data-act=unrelease]')
    pg.wait_for_timeout(3200); pg.screenshot(path=out / '2-client.png', full_page=True)
    pg.click('[data-act=ledger]'); pg.wait_for_selector('table')
    text = pg.inner_text('table'); assert 'साल पूरा' in text and 'सामान वापस' in text
    pg.set_viewport_size({'width': 900, 'height': 800}); pg.screenshot(path=out / '3-ledger.png', full_page=True)
    with pg.expect_download() as dl:
        pg.evaluate("navigator.canShare = undefined"); pg.click('[data-act=shareLedger]')
    dl.value.save_as(out / '4-share.png')
    pg.evaluate("window.print = () => {}"); pg.click('[data-act=printLedger]')
    pg.emulate_media(media='print'); pg.pdf(path=str(out / 'print.pdf'), format='A4', print_background=True); pg.emulate_media(media='screen')
    pg.set_viewport_size({'width': 412, 'height': 900})
    pg.click('[data-act=back]'); pg.click('[data-act=back]'); pg.wait_for_selector('.stats')
    pg.fill('#q', 'a-101'); assert pg.locator('.client').count() == 1
    pg.fill('#q', '98765'); assert pg.locator('.client').count() == 1
    pg.fill('#q', 'zzz'); assert pg.locator('.client').count() == 0
    pg.fill('#q', ''); pg.screenshot(path=out / '5-dashboard.png')

    # खाता नं. unique
    pg.click('[data-act=addClient]'); fill(name='सुरेश', mobile='9000000000', khata='a-101'); pg.fill('[name=address]', 'x'); save()
    pg.wait_for_selector('text=पहले से किसी क्लाइंट'); pg.click('[data-act=back]')
    # दूसरी ID को पहली का डाटा नहीं दिखे
    pg.click('[data-act=logout]'); fill(loginId='demo', password='demo123'); pg.click('text=लॉगिन करें'); pg.wait_for_selector('#q')
    assert pg.locator('.client').count() == 0
    pg.click('[data-act=lang]'); assert 'Total clients' in pg.inner_text('.stats')
    print('errors', errors); assert not errors
    b.close()
print('OK')
