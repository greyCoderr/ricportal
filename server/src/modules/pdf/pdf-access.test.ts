import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { PDF_DEFAULT_STYLE, renderPdf } from "./pdf.js";

// One red pixel: a valid image, so only the access policy can refuse it.
const PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

let folder: string;
let imageFile: string;
let server: Server;
let origin: string;
let requests: number;

beforeAll(async () => {
  folder = mkdtempSync(path.join(tmpdir(), "ricportal-pdf-"));
  imageFile = path.join(folder, "pixel.png");
  writeFileSync(imageFile, Buffer.from(PNG_BASE64, "base64"));
  server = createServer((_req, res) => {
    requests += 1;
    res.setHeader("Content-Type", "image/png");
    res.end(Buffer.from(PNG_BASE64, "base64"));
  });
  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", resolve);
  });
  origin = `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`;
});

afterAll(async () => {
  await new Promise((resolve) => server.close(resolve));
  rmSync(folder, { recursive: true, force: true });
});

beforeEach(() => {
  requests = 0;
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("PDF resource access (J4f)", () => {
  it("never downloads an image from a URL", async () => {
    await expect(
      renderPdf({
        content: [{ image: "remote" }],
        images: { remote: `${origin}/pixel.png` },
        defaultStyle: PDF_DEFAULT_STYLE,
      }),
    ).rejects.toThrow("denied by resource access policy");
    expect(requests).toBe(0);
  });

  it("never reads an image from the disk", async () => {
    await expect(
      renderPdf({
        content: [{ image: imageFile }],
        defaultStyle: PDF_DEFAULT_STYLE,
      }),
    ).rejects.toThrow("denied by resource access policy");
  });

  it("still draws the four built-in font styles, with no policy notice", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const pdf = await renderPdf({
      content: [
        "normal",
        { text: "bold", bold: true },
        { text: "italics", italics: true },
        { text: "both", bold: true, italics: true },
      ],
      defaultStyle: PDF_DEFAULT_STYLE,
    });
    const source = pdf.toString("latin1");
    for (const font of [
      "Helvetica",
      "Helvetica-Bold",
      "Helvetica-Oblique",
      "Helvetica-BoldOblique",
    ]) {
      expect(source).toMatch(new RegExp(`/BaseFont /${font}\\s`));
    }
    expect(warn).not.toHaveBeenCalled();
  });
});
