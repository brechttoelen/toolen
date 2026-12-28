// pdf.js enkel laden als iemand een PDF- of AI-bestand inleest.
export async function laadPdfjs() { const lib = await import('pdfjs-dist'); lib.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString(); return lib; }
