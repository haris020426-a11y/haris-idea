import t3,json
N={'quotation':'Hakim','layout':'Azlan','texture':'Nurul','whatsapp':'Faiz','phytopro':'Aina','ebook':'Syafiq','ebay':'Irfan','price':'Siti','buku':'Farah','saurus':'Haziq','ads':'Balqis','affiliate':'Hidayah','solar':'Ridzuan','jarvis':'Danial','mini':'Amir','senja':'Melati','smesy':'Khairul','terjual':'Zaki','trend':'Suria'}
for o in json.load(open('code_ops.json'))+json.load(open('research_ops.json')): t3.seed[o['path']]=o['data']
old=json.dumps(t3.ops)
import re
seed2=dict(t3.seed)
for k,v in N.items(): d=dict(seed2['staff/'+k]);d['app']=d['name'];d['name']=v;seed2['staff/'+k]=d

for o in json.load(open('team_ops.json')): seed2[o['path']]={**(seed2.get(o['path'],{}) if o['op']=='update' else {}),**o['data']}
i=t3.mock.index('const D=')+8;j=t3.mock.index(',L=[];');t3.mock=t3.mock[:i]+json.dumps(seed2)+t3.mock[j:]
import sys
def f(t,st):
    def g(p):
        p.evaluate('for(const k of __office.men.values()){}');p.evaluate('__step(3,60)');p.wait_for_timeout(5600 if st>50 else 100);p.evaluate('__step(2,60)');p.screenshot(path=t+'0.png')
        for i,n in enumerate(('Hakim','Danial','Luqman')):
            p.locator('#sheet .hd button').first.click() if i else 0;p.click('#bstaff');p.click(f'.list button:has-text("{n}")');p.evaluate(f'__step({st},80)');p.screenshot(path=t+str(i+1)+'.png')
        p.click('#sheet .hd button');p.click('#brep');p.evaluate(f'__step({st*3},80)');p.screenshot(path=t+'4.png');print(p.evaluate('__office.men.size'),p.evaluate('document.documentElement.scrollWidth'),p.evaluate('JSON.stringify(__office.stage.info())'))
    return g
for k in list(seed2):
    if k.startswith('staff/') and seed2[k]['dept']==4 or k in('staff/jarvis','staff/quotation'): seed2[k]['status']='kerja'
i=t3.mock.index('const D=')+8;j=t3.mock.index(',L=[];');t3.mock=t3.mock[:i]+json.dumps(seed2)+t3.mock[j:]
if sys.argv[1]=='flat': t3.ARGS=['--disable-gpu','--disable-3d-apis'];t3.run(f('n',90),1280,800);t3.run(f('m',90),390,780,2,True)
else: t3.run(f('o',7),1100,700)
