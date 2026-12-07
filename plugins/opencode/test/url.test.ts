import { expect, test } from "bun:test"
import { editorUrl } from "../src/url"

const READY = "feega: editor ready on http://127.0.0.1:5392/  (Ctrl+C to stop)\n\nOpen Feega → http://127.0.0.1:5392/\n"

test("reads the URL from the ready line", () => {
  expect(editorUrl("feega: editor ready on http://127.0.0.1:5392/  (Ctrl+C to stop)")).toBe("http://127.0.0.1:5392/")
})

test("reads the URL from the Open Feega line", () => {
  expect(editorUrl("Open Feega → http://localhost:4801/\n")).toBe("http://localhost:4801/")
})

test("ignores the dev server URL printed earlier", () => {
  const out = "  ➜  Local:   http://127.0.0.1:5391/\nfeega: started the dev server on http://127.0.0.1:5391/\n" + READY
  expect(editorUrl(out)).toBe("http://127.0.0.1:5392/")
})

test("returns nothing before the editor is ready", () => {
  expect(editorUrl("feega: starting its dev server…\n")).toBeUndefined()
})
