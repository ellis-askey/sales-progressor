import fs from "node:fs";
import path from "node:path";

const source = fs.readFileSync(path.resolve("public/mobile-focus.js"), "utf8");
const original = "width=device-width, initial-scale=1, viewport-fit=cover";
const meta = document.createElement("meta");
meta.name = "viewport";

beforeAll(() => {
  document.head.append(meta);
  // Run the same standalone script the app loads, with a simulated iPhone UA.
  new Function("navigator", source)({ userAgent: "iPhone" });
});
beforeEach(() => {
  jest.useFakeTimers();
  meta.content = original;
});
afterEach(() => {
  window.dispatchEvent(new Event("pagehide"));
  document.body.replaceChildren();
  jest.useRealTimers();
});
afterAll(() => meta.remove());

test.each(["input", "select", "textarea"])("protects %s on focus without restyling", tag => {
  const field = document.createElement(tag);
  field.style.fontSize = "13px";
  document.body.append(field);
  field.focus();
  expect(meta.content).toBe(original + ", maximum-scale=1");
  expect(field.style.fontSize).toBe("13px");
  jest.advanceTimersByTime(900);
  expect(meta.content).toBe(original);
});

test("label taps guard early and a pinch immediately releases the guard", () => {
  document.body.innerHTML = '<label for="x">Date</label><input id="x" type="date">';
  document.querySelector("label")!.dispatchEvent(new Event("pointerdown"));
  expect(meta.content).toContain("maximum-scale=1");
  document.dispatchEvent(Object.assign(new Event("touchstart"), { touches: [{}, {}] }));
  expect(meta.content).toBe(original);
});

test("ignores buttons, respects existing zoom and preserves navigation changes", () => {
  document.body.innerHTML = "<button>Open</button><input>";
  document.querySelector("button")!.focus();
  expect(meta.content).toBe(original);
  const input = document.querySelector("input")!;
  Object.defineProperty(window, "visualViewport", { configurable: true, value: { scale: 2 } });
  input.focus();
  expect(meta.content).toBe(original);
  Reflect.deleteProperty(window, "visualViewport");
  input.dispatchEvent(new Event("pointerdown"));
  meta.content = "width=device-width";
  jest.advanceTimersByTime(900);
  expect(meta.content).toBe("width=device-width");
});

test("root loads the shared guard and layouts never lock pinch zoom", () => {
  expect(fs.readFileSync("app/layout.tsx", "utf8")).toContain('src="/mobile-focus.js"');
  for (const file of fs.readdirSync("app", { recursive: true, encoding: "utf8" })) {
    if (!/(?:^|[\\/])(?:layout|page)\.tsx?$/.test(file)) continue;
    expect(fs.readFileSync(path.join("app", file), "utf8")).not.toMatch(/userScalable\s*:\s*false|maximumScale\s*:\s*1\b/);
  }
});
