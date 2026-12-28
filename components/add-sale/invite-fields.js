// Keep merge fields atomic on screen and serialise only the original template
// syntax. The sandboxed email and the subject use the same editing behaviour.
const tokens = {address: "Property address", saleWord: "Sale / purchase"};
function chip(doc, name) {
  const el = doc.createElement("span");
  el.contentEditable = "false";
  el.dataset.merge = name;
  el.textContent = tokens[name];
  el.title = "Select to remove " + tokens[name].toLowerCase();
  return el;
}
export function mountField(el, name, value, update, activate) {
  const doc = el.ownerDocument;
  const short = ["subject","headline","cta"].includes(name);
  const limit = short ? 180 : 1600;
  el.contentEditable = "true";
  el.setAttribute("role","textbox");
  el.setAttribute("aria-multiline",String(!short));
  el.replaceChildren(...String(value || "").split(/(\{address\}|\{saleWord\})/g).map(part =>
    part === "{address}" || part === "{saleWord}" ? chip(doc,part.slice(1,-1)) : part));
  const read = node => {
    if (node.nodeType === 3) return node.data;
    if (node.dataset?.merge) return "{" + node.dataset.merge + "}";
    if (node.nodeName === "BR") return node === el.lastChild ? "" : "\n";
    return Array.from(node.childNodes,read).join("");
  };
  let saved;
  function remember() {
    const sel = doc.getSelection();
    if (sel?.rangeCount && el.contains(sel.anchorNode) && el.contains(sel.focusNode)) saved = sel.getRangeAt(0).cloneRange();
  }
  function insert(text, merge) {
    el.focus();
    const range = saved && el.contains(saved.startContainer) && el.contains(saved.endContainer) ? saved : doc.createRange();
    if (!el.contains(range.startContainer)) {range.selectNodeContents(el);range.collapse(false);}
    const node = merge ? chip(doc,merge) : doc.createTextNode(short ? text.replace(/[\r\n]+/g," ") : text);
    range.deleteContents();
    range.insertNode(node);
    range.setStartAfter(node);
    range.collapse(true);
    const sel = doc.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    remember();
    update(read(el));
  }
  el.onfocus = () => activate(token => insert("",token));
  el.onblur = el.onkeyup = el.onpointerup = remember;
  el.oninput = () => {remember(); update(read(el));};
  el.onbeforeinput = e => {
    if (e.inputType.startsWith("format") || e.inputType === "insertFromDrop") e.preventDefault();
    if (e.inputType === "insertParagraph" || e.inputType === "insertLineBreak") {
      e.preventDefault();
      if (!short) insert("\n");
    }
    if (e.inputType === "insertText" && read(el).length >= limit && doc.getSelection()?.isCollapsed) e.preventDefault();
  };
  el.ondrop = e => e.preventDefault();
  el.onpaste = e => {e.preventDefault();insert(e.clipboardData.getData("text/plain"));};
  el.onclick = e => {
    if (!e.target.dataset.merge) return;
    const r = doc.createRange();
    r.selectNode(e.target);
    const sel = doc.getSelection();
    sel.removeAllRanges();
    sel.addRange(r);
    remember();
  };
}
export const fieldStyles = `
.invite-field{position:relative;display:block;pointer-events:auto;min-height:1.3em;box-sizing:border-box;min-width:0;white-space:pre-wrap;overflow-wrap:anywhere;cursor:text;border-radius:7px;box-shadow:0 0 0 1px color-mix(in srgb,currentColor 21%,transparent);padding:6px 8px;transition:box-shadow .16s}
.invite-field:empty:before{content:attr(data-placeholder);opacity:.65}
.invite-field:is(:hover,:focus){outline:none;box-shadow:0 0 0 1.5px currentColor}
.invite-field [data-merge]{display:inline-block;vertical-align:middle;font:550 13px/1.6 system-ui;letter-spacing:normal;white-space:nowrap;padding:0 7px;border-radius:7px;background:#f0f2f6;color:#2d405b;cursor:pointer;box-shadow:inset 0 0 0 1px #1d29421a}
@media(prefers-reduced-motion:reduce){.invite-field{transition:none}}`;
