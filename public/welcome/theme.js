function setTheme(dark){
 document.documentElement.dataset.theme=dark?'dark':'light'
 document.querySelector('meta[name="theme-color"]').content=dark?'#101421':'#fbf6f2'
}
setTheme(document.documentElement.dataset.theme === "dark")