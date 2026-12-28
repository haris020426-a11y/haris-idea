import t3
def f(tag):
    def g(p):
        c=lambda:p.inner_text('#chips').replace('\n',' ')+' | '+p.inner_text('#brest')+' | '+p.inner_text('#blog')
        p.evaluate('__step(3,60)');print(c());p.screenshot(path=tag+'0.png');p.click('#brest');p.wait_for_timeout(400);p.evaluate('__step(200,80)');print(c());p.screenshot(path=tag+'1.png');p.click('#brest');p.wait_for_timeout(400);p.evaluate('__step(3,80)');print(c())
        p.click('#bstaff');p.click('.list button:has-text("Layout")');print(p.input_value('#task'))
    return g
t3.ARGS=['--disable-gpu','--disable-3d-apis'];t3.run(f('r'),1134,800);t3.run(f('q'),390,780,2,True)
