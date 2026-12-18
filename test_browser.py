"""Run after local.py. Requires Playwright Chromium, openpyxl, Pillow, PyMuPDF."""
from playwright.sync_api import sync_playwright
import json,openpyxl,io,os,tempfile
from pathlib import Path
from PIL import Image
import fitz
with tempfile.TemporaryDirectory() as folder, sync_playwright() as p:
 root=Path(folder)
 im=Image.open('sample.png').convert('RGB')
 im.save(root/'photo.jpg',quality=70)
 im.save(root/'scanned.pdf','PDF')
 doc=fitz.open('sample.pdf')
 with fitz.open(root/'scanned.pdf') as scan: doc.insert_pdf(scan)
 doc.save(root/'mixed.pdf')
 b=p.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox'])
 t=b.new_page(viewport=dict(width=1350,height=870));t.set_default_timeout(60000)
 errors=[]
 t.on('pageerror',lambda e:errors.append(str(e)))
 t.goto(os.environ.get('URL','http://127.0.0.1:8765/scan.html'))
 for x in ['pdf','png','photo.jpg','mixed.pdf']:
  if '.' in x:t.locator('#file').set_input_files(root/x)
  else:t.locator('#'+x).click()
  t.wait_for_selector('#review:not([hidden]),#error:not(:empty)')
  assert not t.locator('#error').inner_text()
  assert t.locator('#total').input_value()=='4600'
  assert 'Разница 200' in t.locator('#issue').inner_text()
  if x=='png':
   t.locator('#confirmed').check()
   for k in ['excel','json']:
    with t.expect_download() as d:t.locator('#'+k).click()
    raw=Path(d.value.path()).read_bytes()
    if k=='excel':
     w=openpyxl.load_workbook(io.BytesIO(raw));assert w.active['F3'].value==3200
    else:
     data=json.loads(raw);assert data['items'][0]['verified'] and data['flagged']==1
   t.locator('#field-amount').fill('3000');assert '200' in t.locator('#warn').inner_text()
   assert not t.locator('#confirmed').is_checked()
   assert t.evaluate('report().items[0].original.amount')=='3200'
  if x=='mixed.pdf':
   assert t.locator('.line').count()==7
   t.locator('#page').select_option('1');assert 'повтор' in t.locator('#issue').inner_text()
   t.set_viewport_size(dict(width=390,height=840));assert t.evaluate('document.documentElement.scrollWidth<=innerWidth')
  t.locator('#again').click()
  print(x,'OK')
 assert not errors,errors
 b.close()
