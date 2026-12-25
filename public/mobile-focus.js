// Shared by the app and standalone first-look previews. No field resizing.
(() => {
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  if (!ios) return;

  let restore;
  let timer;
  function release() {
    clearTimeout(timer);
    restore?.();
    restore = undefined;
  }

  // WebKit may decide to magnify before the focus event. Arm on pointer
  // down too, including taps on labels. Focus covers keyboard and JS focus.
  function guard(event) {
    if (!(event.target instanceof Element) || event.isPrimary === false) return;
    const field = event.target.closest("label")?.control ?? event.target;
    if (!field.matches("input:not([type=checkbox],[type=radio],[type=range],[type=button],[type=submit],[type=reset],[type=file],[type=color]), select, textarea") &&
        !field.isContentEditable) return;
    if (field.disabled || (window.visualViewport?.scale ?? 1) > 1.01) return;
    const meta = document.querySelector('meta[name="viewport"]');
    if (!meta) return;
    if (!restore) {
      const original = meta.content;
      const guarded = original.replace(/,?\s*maximum-scale\s*=\s*[^,;]+/i, "") + ", maximum-scale=1";
      meta.content = guarded;
      restore = () => {
        // Navigation may have replaced the viewport while the keyboard opened.
        if (meta.content === guarded) meta.content = original;
      };
    }
    clearTimeout(timer);
    timer = setTimeout(release, 800);
  }

  document.addEventListener("pointerdown", guard, true);
  document.addEventListener("focus", guard, true);
  // Embedded browsers may honour scale limits for pinch gestures too.
  document.addEventListener("touchstart", (event) => {
    if (event.touches.length > 1) release();
  }, { capture: true, passive: true });
  window.addEventListener("pagehide", release);
})();
