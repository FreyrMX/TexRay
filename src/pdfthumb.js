/* PDF-Grafiken im Editor: erste Seite mit pdf.js als Bild zeichnen */
import { getDocument, GlobalWorkerOptions } from "pdfjs-dist/build/pdf.min.mjs";

let workerReady = false;
function setupWorker() {
  if (workerReady) return;
  // Der Worker steckt als Text im Programm (__PDF_WORKER__ wird beim Bauen ersetzt) – kein Internet nötig
  GlobalWorkerOptions.workerSrc = URL.createObjectURL(new Blob([__PDF_WORKER__], { type: "text/javascript" }));
  workerReady = true;
}

function bytesOf(src) {
  const b64 = src.slice(src.indexOf(",") + 1);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** PDF-Bytes → pdf.js-Dokument (für das Zeichnen auf der PDF-Vorschau) */
export async function pdfDoc(bytes) {
  setupWorker();
  return getDocument({ data: bytes, isEvalSupported: false, disableFontFace: false }).promise;
}

/** data:application/pdf;base64,… → { url: PNG-Data-URL der ersten Seite, pages } */
export async function pdfFirstPage(src, maxWidth = 1400) {
  setupWorker();
  const doc = await getDocument({ data: bytesOf(src), isEvalSupported: false, disableFontFace: false }).promise;
  try {
    const page = await doc.getPage(1);
    const base = page.getViewport({ scale: 1 });
    const scale = Math.min(3, Math.max(0.5, maxWidth / base.width));
    const vp = page.getViewport({ scale });
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(vp.width); canvas.height = Math.ceil(vp.height);
    const ctx = canvas.getContext("2d");
    await page.render({ canvasContext: ctx, viewport: vp, background: "rgba(0,0,0,0)" }).promise;
    return { url: canvas.toDataURL("image/png"), pages: doc.numPages };
  } finally {
    doc.destroy();
  }
}
