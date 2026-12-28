import t3,json,sys,time
ops=json.load(open('code_ops.json'))+json.load(open('research_ops.json'));t3.mock=t3.mock.replace('const D=','const D=Object.assign(',1).replace(',L=[];',',%s),L=[];'%json.dumps({o['path']:o['data'] for o in ops}),1)
card=lambda i,d,t,p,loc:f'@@ITM:{i}\nSold  {d}\n@@ITM:{i}\n{t}\nBrand New\n{p}\nBuy It Now\n+$9.00 delivery\n{loc}\n'
import datetime;D=datetime.date.today();d=D.strftime('%b %-d, %Y');o=(D.replace(day=1)-datetime.timedelta(days=2)).strftime('%b %-d, %Y')
P=card(111111111111,d,'Batik sarong cotton hand drawn blue','$20.00','Located in Malaysia')+card(111111111112,d,'Batik sarong cotton hand drawn red','$22.00','Located in Malaysia')+card(111111111113,d,'Proton Saga door handle set','$15.00','Located in China')+card(111111111114,o,'Songket lama bulan lepas','$30.00','Located in Malaysia')
def f(t):
    def g(p):
        s=lambda n=1,ms=60:p.evaluate(f'__step({n},{ms})');shot=lambda n:p.screenshot(path=f'{t}{n}.png')
        s(3);s(2);shot(0);p.click('#brep');s(STEP,80);s(2);shot(1);print(p.inner_text('#sheet')[:900]);p.click('#sheet .hd button');s(3)
        p.click('#bres');shot(2);p.evaluate('t=>{const e=document.getElementById("rp");e.closest("details").open=true;e.focus();const c=new DataTransfer();c.setData("text/plain",t);e.dispatchEvent(new ClipboardEvent("paste",{clipboardData:c,bubbles:true,cancelable:true}))}',P);print(p.inner_text('#sheet details'));p.click('text=Simpan 2 jualan');p.wait_for_timeout(500);s(2);print(p.inner_text('#sheet')[:420]);p.evaluate('document.getElementById("sheet").scrollTop=0');shot(3)
        print(p.evaluate('__office.men.size'),p.evaluate('document.documentElement.scrollWidth'),p.evaluate('JSON.stringify(__office.stage.info())'))
    return g
if sys.argv[1]=='flat': STEP=260;t3.ARGS=['--disable-gpu','--disable-3d-apis'];t3.run(f('g'),1280,800);t3.run(f('h'),390,780,2,True)
else: STEP=9;t3.run(f('i'),960,600)
