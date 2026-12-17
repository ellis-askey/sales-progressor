const assert = require("node:assert/strict");
const sharp = require("sharp");
const home="/agent/clients", base=home+"/sample0";
async function check(p) {
 const go=async path=>{await p.goto("http://127.0.0.1:3198"+path,{timeout:130000,waitUntil:"domcontentloaded"})};
 const wait=ms=>p.waitForTimeout(ms);
 const lightness = rgb => rgb.map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((v,c,i)=>v+c*[.2126,.7152,.0722][i],0);
 const fit=async name=>{
  for(const [width,height,theme] of [[360,740,"light"],[390,670,"dark"],[1280,600,"light"],[1440,800,"dark"]]){
    await p.setViewportSize({width,height});
    await p.evaluate(mode=>document.documentElement.dataset.theme=mode,theme);
    await wait(720);
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),name+" overflow "+width);
    if(name==="portfolio" && width>=1280){
      for(const attr of ["active","pending"]){
        const el=p.locator(".cp-status[data-"+attr+"=true]").first();
        if(!await el.count())continue;
        await el.scrollIntoViewIfNeeded();await wait(400);
        const rgb=await el.evaluate(e=>{
          const ctx=document.createElement("canvas").getContext("2d");
          ctx.fillStyle=getComputedStyle(e).color;ctx.fillRect(0,0,1,1);
          e.style.visibility="hidden";return [...ctx.getImageData(0,0,1,1).data].slice(0,3);
        });
        const rect=await el.boundingBox();
        const image=await p.screenshot();
        await el.evaluate(e=>e.style.removeProperty("visibility"));
        const scale=(await sharp(image).metadata()).width/width;
        const bg=await sharp(image).extract({left:Math.round((rect.x+7)*scale),top:Math.round((rect.y+rect.height/2)*scale),width:1,height:1}).removeAlpha().raw().toBuffer();
        const [lo,hi]=[lightness(rgb),lightness([...bg])].sort((a,b)=>a-b);
        const contrast=(hi+.05)/(lo+.05);
        console.log(theme,attr,contrast.toFixed(2));
        assert.ok(contrast>=4.5,"Status contrast "+attr);
      }
    }
  }
  console.log("fit",name);
 };
 await go(home);await p.locator(".cp-agency").first().waitFor({timeout:60000});
 await p.waitForFunction(()=>getComputedStyle(document.querySelector(".cp-open")).display==="grid",null,{timeout:120000});
 await wait(1500);await fit("portfolio");await go(base);
 const nav=p.locator(".fa-navigation");
 await nav.waitFor({timeout:60000});
 for(const [name,tab] of [["Overview",null],["Sales","sales"],["Reports","reports"],["Fees & invoices","fees"],["Agency settings","settings"]]){
   await nav.getByText(name,{exact:true}).first().click();await wait(690);
   assert.equal(new URL(p.url()).searchParams.get("tab"),tab);
   await fit(name);
 }
 await p.goBack();await wait(850);assert.equal(new URL(p.url()).searchParams.get("tab"),"fees");
 await p.goForward();await wait(850);assert.equal(new URL(p.url()).searchParams.get("section"),"people");
 await p.emulateMedia({reducedMotion:"reduce"});
 for(const name of ["Sales","Reports","Overview","Agency settings"]){
   await nav.getByText(name,{exact:true}).first().evaluate(el=>el.click());await wait(35);
 }
 await p.setViewportSize({width:1370,height:850});
 const settings=p.locator(".ci-nav:visible");
 for(const name of ["Branding","Access and relationship","Signature","Sender","Incoming replies"]){
   await settings.getByText(name,{exact:true}).click();await wait(400);
 }
 assert.equal(new URL(p.url()).searchParams.get("section"),"communications");
 await p.goBack();
 await settings.locator('[aria-current="page"]').filter({hasText:"Sender"}).waitFor();
 assert.equal(new URL(p.url()).searchParams.get("brand"),"sender");
 await go("/agent/team");await p.locator(".client-team").first().waitFor({timeout:60000});await fit("team");
}
module.exports=check;