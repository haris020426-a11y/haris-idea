import t3,sys
t3.mock+=''';window.__p=[];{const u=claude.use;const s=async(i,o={})=>{__p.push(i);const t="Quotation: Aku belum nampak data quotation terkini, tapi format invoice dah ada. Bos nak semak yang mana belum confirm?\\nPhytoPro Ads: Angka iklan hari ni belum ada dalam office. Hantar export harian, baru boleh putuskan scale atau cut.\\nWhatsApp Bot: Aku tersangkut sebab nombor API belum ada.";let a='';for(const c of t.match(/.{1,30}|\\n/g)){a+=c;o.onText?.({text:a,delta:c});await 0}return{text:t,truncated:false}};s.json=async p=>{__p.push(p);return{ringkasan:'Team minta data sebelum buat keputusan.',tugasan:[{staf:'WhatsApp Bot',tugas:'Dapatkan nombor API'},{staf:'Siapa',tugas:'x'}]}};claude.use=async n=>n==='sample'?s:u(n)}'''
def go(tag,mob):
    def f(g):
        g.evaluate('__step(4,60)');g.wait_for_timeout(300);print(tag,g.evaluate("__office.stage.info()"));g.screenshot(path=tag+'1.png',timeout=120000)
        g.click('#bmeet');g.screenshot(path=tag+'2.png',timeout=120000);g.click('.pri:has-text("Mula meeting")');g.evaluate('__step(%d,80)'%(260 if sys.argv[1]=='flat' else 8)+'')
        g.click('text=Update ringkas dari semua orang');g.wait_for_timeout(400);g.evaluate('__step(%d,80)'%(30 if sys.argv[1]=='flat' else 3)+'');g.screenshot(path=tag+'3.png',timeout=120000)
        print(g.evaluate("[...__office.men.values()].filter(m=>!m.at).length+' masih jalan; bertindih: '+(()=>{const a=[...__office.men.values()];let n=0;a.forEach((x,i)=>a.slice(i+1).forEach(y=>{if(Math.hypot(x.x-y.x,x.y-y.y)<.3)n++}));return n})()"))
        g.click('text=Tamat meeting');g.wait_for_timeout(300);g.screenshot(path=tag+'4.png',timeout=120000);g.click('text=Simpan minit');g.wait_for_timeout(500);g.evaluate('__step(5,80)');print(g.inner_text('#chips').replace('\n',' '),g.inner_text('#blog'),g.is_hidden('#sheet'))
        g.click('#bmeet');print(g.inner_text('#sheet')[-120:].replace('\n',' | '));print(len(g.evaluate('__p[0]')))
    return f
if sys.argv[1]=='flat': t3.ARGS=['--disable-gpu','--disable-3d-apis'];t3.run(go('x',0),1134,985);t3.run(go('y',1),390,780,2,True)
else: t3.run(go('z',0),1134,800)
