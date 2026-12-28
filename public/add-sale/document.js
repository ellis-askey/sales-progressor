(function () {
  const err = (text) => Object.assign(new Error(text), { publicReason: true });
  const tidy = (s) => s.replace(/[’‘]/g, "'").trim().replace(/\s+/g, " ");
  const empty =
    /^(?:unknown|not (?:yet )?(?:known|available|supplied)|tbc|n\/a|to (?:follow|be (?:agreed|confirmed|advised))|pending|none|-+)$/i;
  const pc = /\b[A-Z]{1,2}\d[A-Z0-9]?\s?\d[A-Z]{2}\b/i;
  function collect(pages) {
    const normalise = (r) => {
      let s = tidy(r.s);
      if (!r.ocr) return { ...r, s };
      // Camera copies may have a property photo to the left of the address and price.
      // Only discard a noisy prefix when a complete street, postcode or a price label follows.
      s = s
        .replace(
          /\b([A-Z]{1,2})([SOI])\s+([0-9][A-Z]{2})\b/g,
          (_, a, b, c) => a + { S: "5", O: "0", I: "1" }[b] + " " + c,
        )
        .replace(
          /\b([A-Z]{1,2}\d[A-Z0-9]?)\s+([SOI])([A-Z]{2})\b/g,
          (_, a, b, c) => a + " " + { S: "5", O: "0", I: "1" }[b] + c,
        );
      const tail = s.match(
        /\b(\d{1,5}[a-z]?\s+[a-z .'-]{2,38}\b(?:road|lane|place|way|avenue|terrace|close|drive|street|crescent|gardens|court|hill)\b.*)$/i,
      );
      if (tail && pc.test(tail[1])) s = tail[1];
      else if (/agreed price\s*[£0-9]/i.test(s)) s = s.slice(s.search(/agreed price/i));
      return { ...r, s };
    };
    const lines = pages
      .flatMap(({ lines }, p) => lines.map((r) => ({ ...normalise(r), p })))
      .filter((r) => r.s)
      .slice(0, 2600);
    const values = {},
      refs = {},
      extra = [];
    const issues = new Set();
    const record = (k, v, r) => {
      const val = tidy(v || "").slice(0, 130);
      if (!val || empty.test(val) || !r) return;
      if (values[k]) {
        if (values[k] !== val) issues.add(k);
        return;
      }
      values[k] = val;
      // Use the printed word bounds where available, so the lens does not stop on a field label.
      const keyText = k === "price" ? r.s.match(/(?:£|GBP)?\s*[\d,]{4,}(?:\.\d+)?/)?.[0]?.trim() : val;
      const match = r.s.toLowerCase().lastIndexOf((keyText || "").toLowerCase());
      let { x, y, w, h } = r;
      if (r.words?.length && match >= 0) {
        const count = keyText.split(" ").length,
          nTail = tidy(r.s.slice(match + keyText.length))
            .replace(/^[ ,]+/, "")
            .split(" ")
            .filter(Boolean).length;
        const section = r.words.slice(Math.max(0, r.words.length - nTail - count), r.words.length - nTail);
        if (section.length) {
          x = Math.min(...section.map((b) => b.x));
          w = Math.max(...section.map((b) => b.x + b.w)) - x;
          y = Math.min(...section.map((b) => b.y));
          h = Math.max(...section.map((b) => b.y + b.h)) - y;
        }
      } else if (match > 0 && r.s.length > val.length && r.h > 0 && !r.ocr) {
        const delta = Math.min(0.84, match / r.s.length);
        w *= 1 - delta;
        x += r.w * delta;
      }
      refs[k] = { p: r.p, x, y, w, h };
      if (r.ocr || r.h <= 0) issues.add(k);
    };
    let ids = {};
    function take(i, regex) {
      let r = lines[i],
        s = r.s.replace(regex, "").replace(/^[\s,.:—–-]+/, "");
      if (s) return [s, r];
      const next = lines[i + 1];
      if (
        next?.p === r.p &&
        !/^(?:buyer|vendor|seller|purchaser|price|property|address|phone|tenure|contact|e-?mail|solicitor|tel|agreed price|date)\b/i.test(
          next.s,
        )
      )
        return [next.s, next];
      return ["", null];
    }
    for (let i = 0; i < lines.length; i++) {
      let r = lines[i],
        s = r.s;
      const ad = /^(?:property(?: address| for sale)?|address of (?:the )?property|address)\b/i;
      const streetLine =
        /^\d{1,5}[a-z]?\s+[^\d]{1,64}\b(?:street|close|crescent|way|avenue|lane|road|place|court|drive|house|gardens|hill|terrace)\b/i;
      if ((ad.test(s) && (!values.street || /^property/i.test(s))) || (!values.street && streetLine.test(s))) {
        let [v, z] = take(i, ad.test(s) ? ad : /^$/);
        if (z) {
          const parts = [v];
          let last = z;
          for (
            let n = z === r ? i + 1 : i + 2;
            n < Math.min(lines.length, i + 5) && !pc.test(parts.join(" "));
            n++
          ) {
            let a = lines[n];
            if (
              a.p !== z.p ||
              !a.s ||
              /^(?:£|agreed|sale|purchase|price|guide|vendor|seller|buyer|tenure|leasehold|freehold|contact|solicitor|subject|date|[£$])/i.test(
                a.s,
              )
            )
              break;
            last = a;
            parts.push(a.s);
          }
          let addr = parts
            .join(", ")
            .replace(
              /\b([A-Z]{1,2})([SOI])\s+([0-9][A-Z]{2})\b/g,
              (_, a, b, c) => a + { S: "5", O: "0", I: "1" }[b] + " " + c,
            );
          let code = addr.match(pc)?.[0]?.replace(/\s/g, "").toUpperCase();
          if (code) record("pc", code.slice(0, -3) + " " + code.slice(-3), last);
          const street = addr.split(pc)[0].replace(/[ ,]+$/, "");
          const items = street.split(/,\s*/);
          record("street", items.shift(), z);
          record("town", items.join(", "), last);
        }
      }
      let price =
        s.match(
          /(?:purchase price|agreed price|offer price|price agreed|sale price|price|consideration|amount agreed)\s*[:\-–]?\s*(?:£|GBP|E)?\s*([\d,]{4,14}(?:\.\d+)?)/i,
        ) || s.match(/£\s*([\d,]{4,14}(?:\.\d+)?)/);
      if (price) {
        let v = price[1].replaceAll(",", "").replace(/\.00?$/, "");
        if (/^\d{4,10}(?:\.\d{1,2})?$/.test(v) && Number(v) > 0) record("price", v, r);
        else issues.add("price");
      }
      let t = s.match(/\b(share of (?:the )?freehold|freehold|leasehold)\b/i);
      if (t) {
        let share = /share/i.test(t[1]);
        record("tenure", share || /leasehold/i.test(t[1]) ? "Leasehold" : "Freehold", r);
        if (share) values.share = true;
      }
      const who = /^(buyer|purchaser|vendor|seller)(?:'?s|\(s\))?(?:\s*(?:no\.?|#)?\s*([1-9]))?\b\s*/i;
      const m = s.match(who);
      if (!m || /^(?:buyer|purchaser|seller|vendor)\b.*\b(?:to be supplied|to follow)$/i.test(s)) continue;
      let main = /^(buyer|purchaser)$/i.test(m[1]) ? "buyer" : "seller";
      const rest = s.slice(m[0].length).replace(/^(?:'s)?[\s:.-]*/, "");
      const pro = /^(?:solicitors?|conveyancers?|lawyers?)(?: firm| name)?\b/i,
        mail = /^e-?mail(?: address)?\b/i;
      const tel = /^(?:phone|tel(?:ephone)?|mobile)(?: number)?\b/i;
      const counsel =
        /^(?:solicitors?|conveyancers?|lawyers?)\s+(case handler|contact name|e-?mail|phone|tel(?:ephone)?|mobile)\b/i;
      if (pro.test(rest) || mail.test(rest) || tel.test(rest)) {
        const solicitor = counsel.exec(rest);
        const rule = solicitor ? counsel : pro.test(rest) ? pro : mail.test(rest) ? mail : tel;
        let [v, z] = take(
          i,
          new RegExp("^" + who.source.slice(1) + "(?:'s)?[:.\\s-]*" + rule.source.slice(1), "i"),
        );
        const pos = Number(m[2] || ids[main] || 1);
        if (pos > 4) {
          extra.push(main);
          continue;
        }
        let key = main + (pos === 1 ? "" : pos);
        const field = solicitor ? solicitor[1] : rest;
        if (pro.test(rest)) {
          key = (main === "buyer" ? "b" : "s") + "Firm" + (solicitor || pos === 1 ? "" : pos);
          if (!solicitor) {
            record(key, v, z);
            continue;
          }
        }
        if (tel.test(field)) record(key + "Phone", v?.match(/\+?\d[\d ()-]{6,20}/)?.[0], z);
        else if (mail.test(field)) record(key + "Email", v?.match(/[^\s<>@:]+@[^\s<>@,]+\.[a-z]{2,}/i)?.[0], z);
        else record(key + "Handler", v, z);
        continue;
      }
      if (/^(?:phone|address|tel|mobile|contact|ref|signed|information|details|position)\b/i.test(rest)) continue;
      let [v, z] = take(i, new RegExp(who.source + "(?:(?:full |company )?name)?", "i"));
      if (!z || !v || empty.test(v)) continue;
      let names = v.split(/\s+(?:tel|mobile|phone|e-?mail|address|postcode|solicitor|date)\b/i)[0].trim();
      if (!names || /^(?:phone|email|tel|address|date|firm|ref)\b/i.test(names)) continue;
      const both = /\s+(?:and|&)\s+/i;
      if (both.test(names) && !/(?:limited|ltd|plc|llp|company|partnership)\b/i.test(names)) {
        if (names.split(both).every((n) => n.trim().includes(" "))) {
          const members = names.split(both);
          members.forEach((name, index) => {
            const n = Number(m[2] || 1) + index;
            if (n > 4) {
              extra.push(main);
              return;
            }
            const k = main + (n > 1 ? n : "");
            record(k, name, z);
            issues.add(k);
          });
          ids[main] = Number(m[2] || 1) + members.length - 1;
          continue;
        }
        issues.add(main);
      }
      const indexes = [1, 2, 3, 4],
        valueAt = (n) => values[main + (n > 1 ? n : "")];
      let n = Number(m[2]) || indexes.find((i) => valueAt(i) === names) || indexes.find((i) => !valueAt(i)) || 5;
      if (n > 4) {
        extra.push(main);
        issues.add(main);
        continue;
      }
      record(main + (n > 1 ? n : ""), names, z);
      ids[main] = n;
    }
    const joined = lines
      .slice(0, 120)
      .map((o) => o.s)
      .join("\n");
    return { ...values, refs, checks: [...issues], pages: pages.map(({ src, w, h }) => ({ src, w, h })) };
  }
  function surface(width, height) {
    const c = document.createElement("canvas");
    c.width = Math.round(width);
    c.height = Math.round(height);
    return c;
  }
  async function scanPDF(bytes, signal, update, preview) {
    const engine = await import("/add-sale/read/pdf.js");
    signal.throwIfAborted();
    engine.GlobalWorkerOptions.workerSrc = new URL("/add-sale/read/pdf.worker.js", location.href).href;
    const loading = engine.getDocument({
      data: bytes,
      isEvalSupported: false,
      useWasm: false,
      enableXfa: false,
      maxImageSize: 16000000,
      disableFontFace: true,
      verbosity: 0,
    });
    const password = new Promise((resolve, reject) => {
      loading.onPassword = () =>
        reject(err("This PDF needs a password. Choose an unlocked copy or use the postcode."));
    });
    const stop = () => loading.destroy().catch(() => {});
    signal.addEventListener("abort", stop, { once: true });
    try {
      const doc = await Promise.race([loading.promise, password]);

      if (doc.numPages > 20)
        throw err("Use a memorandum of up to 20 pages. A shorter copy containing the sale details will work too.");
      const pages = [];
      for (let j = 1; j <= doc.numPages; j++) {
        const page = await doc.getPage(j);
        signal.throwIfAborted();
        update(doc.numPages > 1 ? "Reading page " + j + " of " + doc.numPages : "Reading the memorandum");
        const items = (await page.getTextContent()).items.filter((k) => k.str?.trim());
        const v = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({
          scale: Math.min(3.4, (doc.numPages < 6 ? 1830 : 1260) / Math.max(v.width, v.height)),
        });
        const w = viewport.width,
          h = viewport.height;
        let canvas = surface(w, h);
        await page.render({ canvasContext: canvas.getContext("2d"), viewport }).promise;
        signal.throwIfAborted();
        const sheet = { src: canvas.toDataURL("image/jpeg", 0.88), w, h, lines: [] };
        if (!pages.length) preview(sheet);
        for (const item of items) {
          const m = engine.Util.transform(viewport.transform, item.transform);
          let ht = Math.hypot(m[2], m[3]) / h,
            top = m[5] / h - ht * 0.89,
            x = m[4] / w,
            wide = (item.width * viewport.scale) / w;
          const words = Array.from(item.str.matchAll(/\S+/g), (m) => ({
            x: x + (wide * m.index) / item.str.length,
            y: top,
            w: (wide * m[0].length) / item.str.length,
            h: ht * 1.14,
          }));
          const prev = sheet.lines.at(-1);
          if (prev && Math.abs(prev.y - top) < Math.max(0.003, ht * 0.38) && x >= prev.x - 0.002) {
            prev.s += " " + item.str;
            prev.words.push(...words);
            prev.w = Math.max(prev.w, x + wide - prev.x);
            prev.h = Math.max(prev.h, ht * 1.14);
          } else sheet.lines.push({ s: item.str, words, x, y: top, w: wide, h: ht * 1.14 });
        }
        pages.push(sheet);
        canvas.width = 0;
        canvas.height = 0;
        page.cleanup();
      }
      return pages;
    } finally {
      signal.removeEventListener("abort", stop);
      await stop();
    }
  }
  async function scanPhoto(file, signal, update, preview) {
    const url = URL.createObjectURL(file);
    try {
      const pic = new Image();
      pic.src = url;
      await pic.decode();
      signal.throwIfAborted();
      const w = pic.naturalWidth,
        h = pic.naturalHeight;
      if (!w || !h || w * h > 30000000) throw err("Try a smaller picture or the original PDF.");
      const scale = Math.min(2, 1950 / Math.max(w, h));
      const c = surface(w * scale, h * scale);
      const ctx = c.getContext("2d");
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(pic, 0, 0, c.width, c.height);
      const obj = { src: c.toDataURL("image/jpeg", 0.88), w: c.width, h: c.height };
      preview(obj);
      return [obj];
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  window.readLocalMemo = async (file, signal, update, preview) => {
    if (!file.size || file.size > 10485760) throw err("Choose a PDF or photo up to 10 MB.");
    const bytes = new Uint8Array(await file.arrayBuffer());
    const tag = String.fromCharCode(...bytes.slice(0, 12));
    const pdf = tag.startsWith("%PDF-"),
      image = tag.startsWith("\x89PNG") || tag.startsWith("\xff\xd8") || tag.endsWith("WEBP");
    if (!pdf && !image) throw err("Choose a PDF, JPG, PNG or WebP. For an iPhone HEIC photo, try a screenshot.");
    const text = pdf
      ? await scanPDF(bytes, signal, update, preview)
      : await scanPhoto(file, signal, update, preview);
    signal.throwIfAborted();
    try {
      return collect(text);
    } catch {
      return { refs: {}, pages: text.map(({ src, w, h }) => ({ src, w, h })) };
    }
  };
})();
