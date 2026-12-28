function setTheme(dark){
 const changed=(document.documentElement.dataset.theme==='dark')!==dark
 document.documentElement.dataset.theme=dark?'dark':'light'
 document.querySelector('meta[name="theme-color"]').content=dark?'#101421':'#fbf6f2'
 if(!changed)return
 window.refreshWelcomeTheme?.()
 window.refreshDeskTheme?.()
 window.onWelcomeTheme?.(dark)
}
setTheme(document.documentElement.dataset.theme === "dark")

// Decode the other side of the room before the wipe, without competing with
// the introduction on a slow connection. Keep preference changes local here.
const otherRoom=new Image()
otherRoom.fetchPriority='low'
function prepareRoom(){
 if(otherRoom.src)return
 otherRoom.src=document.documentElement.dataset.theme==='dark'?'/auth-bg-mobile.png':'/welcome/night.png'
 otherRoom.decode().catch(()=>{})
}
if(!navigator.connection?.saveData&&!/2g/.test(navigator.connection?.effectiveType||'')){
 setTimeout(prepareRoom,950)
}
function switchThemeFrom(button){
 prepareRoom()
 window.revealTheme(button,()=>setTheme(document.documentElement.dataset.theme!=='dark'))
}
