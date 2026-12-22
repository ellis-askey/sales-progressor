// Restyle a rendered email's HTML for ON-SCREEN preview only: white page + the
// fixed 560px inbox card made fluid, so it fills its container instead of
// sitting thin. The real send is untouched — this only affects what renders in
// a preview iframe. Our templates wrap the body in <table width="560"> on a
// grey page, so overriding those two things is all it takes. Injected into
// <head> so it wins.
//
// Shared by every "true email preview" surface (the automated-emails detail
// drawer, the chase-timeline next-email drawer, …) so they render identically.
export function previewSrcDoc(html: string, fluid = false): string {
  // Narrow inbox previews only. Leave the original sent markup and other previews intact.
  const fit = fluid ? 'table[width="600"]{width:100%!important;max-width:600px!important}body{overflow-wrap:anywhere}body,table:not([width="600"]),div,img{max-width:100%!important;box-sizing:border-box}img{object-fit:contain} @media(max-width:440px){td,th{white-space:normal!important;overflow-wrap:anywhere}}' : '';
  const css = '<style>' + fit + 'html,body{background:#ffffff!important;margin:0!important;}table[width="560"]{width:100%!important;}</style>';
  return html.includes("</head>") ? html.replace("</head>", css + "</head>") : css + html;
}
