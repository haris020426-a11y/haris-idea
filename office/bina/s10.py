import t3,json
N={'quotation':'Hakim','layout':'Azlan','texture':'Nurul','whatsapp':'Faiz','phytopro':'Aina','ebook':'Syafiq','ebay':'Irfan','price':'Siti','buku':'Farah','saurus':'Haziq','ads':'Balqis','affiliate':'Hidayah','solar':'Ridzuan','jarvis':'Danial','mini':'Amir','senja':'Melati','smesy':'Khairul','terjual':'Zaki','trend':'Suria'}
for o in json.load(open('code_ops.json'))+json.load(open('research_ops.json')): t3.seed[o['path']]=o['data']
old=json.dumps(t3.ops)
import re
seed2=dict(t3.seed)
for k,v in N.items(): d=dict(seed2['staff/'+k]);d['app']=d['name'];d['name']=v;seed2['staff/'+k]=d
i=t3.mock.index('const D=')+8;j=t3.mock.index(',L=[];');t3.mock=t3.mock[:i]+json.dumps(seed2)+t3.mock[j:]
def f(t):
    def g(p):
        p.evaluate('__step(4,60)');p.wait_for_timeout(1200);p.screenshot(path=t+'0.png');p.click('#bstaff');p.screenshot(path=t+'1.png');p.click('.list button:has-text("Hakim")');p.evaluate('__step(30,60)');p.screenshot(path=t+'2.png');p.click('#sheet .hd button');p.click('#bcode');p.screenshot(path=t+'3.png');print(p.evaluate('document.documentElement.scrollWidth'))
    return g
t3.ARGS=['--disable-gpu','--disable-3d-apis'];t3.run(f('n'),1280,800);t3.run(f('m'),390,780,2,True)
