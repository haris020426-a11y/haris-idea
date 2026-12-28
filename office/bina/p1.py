import t3,sys
t3.H.keywords['directory']='/home/claude/pixel'
exec(open('s12.py').read().split("def f(t,st)")[0])
exec("for k in list(seed2):"+open('s12.py').read().split("for k in list(seed2):")[1].split("if sys.argv")[0])
def f(t):
    def g(p):
        p.evaluate('__step(4,60)');p.wait_for_timeout(5600);p.evaluate('__step(3,60)');p.screenshot(path=t+'0.png');print(p.evaluate('JSON.stringify(__office.stage.info())'))
        for i,n in enumerate(('Hakim','Luqman')):
            p.locator('#sheet .hd button').first.click() if i else 0;p.click('#bstaff');p.click(f'.list button:has-text("{n}")');p.evaluate('__step(80,60)');p.screenshot(path=t+str(i+1)+'.png')
        p.click('#sheet .hd button');p.click('#brep');p.evaluate('__step(300,70)');p.screenshot(path=t+'3.png');p.click('#sheet .hd button')
        p.click('#bwalk');p.keyboard.down('ArrowDown') if t=='q' else 0;p.evaluate('__step(60,30)');p.screenshot(path=t+'4.png');print(p.evaluate('__office.men.size'),p.evaluate('document.documentElement.scrollWidth'))
    return g
t3.ARGS=['--disable-gpu','--disable-3d-apis'];t3.run(f('q'),1366,768);t3.run(f('w'),390,780,3,True)
