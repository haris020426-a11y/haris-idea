import t3,json
ops=json.load(open('code_ops.json'));t3.mock=t3.mock.replace('const D=','const D=Object.assign(',1).replace(',L=[];',',%s),L=[];'%json.dumps({o['path']:o['data'] for o in ops}),1)
def f(t):
    def g(p):
        p.evaluate('__step(3,60)');p.click('#bcode');p.evaluate('__step(2,60)');p.screenshot(path=t+'0.png');p.click('.proj button:has-text("Tengok semua")');p.screenshot(path=t+'1.png');p.click('text=Semua projek');p.click('.proj:has-text("Saudagar Ads") button:has-text("Pergi ke staf")');p.evaluate('__step(20,60)');p.screenshot(path=t+'2.png');print(p.evaluate('__office.men.size'),p.evaluate('document.documentElement.scrollWidth'))
    return g
t3.ARGS=['--disable-gpu','--disable-3d-apis'];t3.run(f('c'),1134,800);t3.run(f('d'),390,780,2,True)
