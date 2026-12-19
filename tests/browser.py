from playwright.sync_api import sync_playwright
from pathlib import Path
import os,subprocess,re,tempfile,json
root=Path(__file__).resolve().parents[1]
i=json.loads((root/'application.json').read_text('utf-8-sig'))['id']
output=root/'screenshots'
output.mkdir(exist_ok=True)
errors=[]
def shot(name):
 page.evaluate('window.scrollTo(0,0)')
 page.wait_for_timeout(160)
 assert not page.evaluate("document.documentElement.scrollWidth>innerWidth"),name
 page.screenshot(path=output/(name+'.png'))
def saved():
 for _ in range(100):
  if page.evaluate('saving===0 && !dirty'):return
  page.wait_for_timeout(50)
 raise RuntimeError(page.inner_text('#state'))
def click(t):
 page.get_by_role('button',name=t,exact=True).click()
def mobile():
 page.set_viewport_size({'width':390,'height':844})
def desktop():
 page.set_viewport_size({'width':1440,'height':980})
with tempfile.TemporaryDirectory() as tmp,sync_playwright() as run:
 proc=subprocess.Popen(['node','backend/server.cjs'],cwd=root,stdout=subprocess.PIPE,env={**os.environ,'BIND_HOST':'127.0.0.1','PORT':'0','DB_PATH':str(Path(tmp)/'test.sqlite')})
 try:
  url=re.search(r'http:.+',proc.stdout.readline().decode()).group().strip()
  browser=run.chromium.launch(channel='chrome',headless=True)
  page=browser.new_page(locale='zh-CN',color_scheme='light',timezone_id='Asia/Shanghai')
  page.set_default_timeout(5000)
  page.on('pageerror',lambda error: (errors.append(str(error)),print(error)))
  page.on('dialog',lambda dialog:dialog.accept())
  desktop()
  page.goto(url)
  page.wait_for_selector('main:not([inert])')


  if i==21:
   assert page.locator('#stats .number').all_inner_texts()==['5','2 / 4','50.0%']
   shot('01-会员与复购')
   mobile()
   page.fill('#nick','松子')
   page.select_option('#month','10')
   page.select_option('#channel','站内信')
   shot('02-手机入会')
   click('同意并加入会员')
   saved()
   page.click('#themeToggle')
   click('模拟发送站内信')
   saved()
   click('一键退订')
   saved()
   page.locator('#detail').scroll_into_view_if_needed()
   page.screenshot(path=output/'03-手机退订.png')
   desktop()
   page.locator('#people button').filter(has_text='面面').click()
   page.select_option('#coupon','b')
   page.wait_for_selector('#note',state='hidden',timeout=6000)
   shot('04-生日券预览')
   click('模拟结账并核销')
   saved()
   page.select_option('#coupon','p')
   click('模拟结账并核销')
   saved()
   assert page.evaluate('data[current].p')==49
   page.click('#themeToggle')
   shot('05-积分与核销记录')
  for width in [320,375,428,768,1024]:
   page.set_viewport_size({'width':width,'height':850})
   assert not page.evaluate("document.documentElement.scrollWidth>innerWidth"),width
  assert not errors,errors
  print('PASS',i)
  browser.close()
 finally:
  proc.terminate()
  proc.wait()

