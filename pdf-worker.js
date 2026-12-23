import * as pdfjsLib from "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.mjs";
pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.mjs";
self.onmessage = async (event) => {
  const { id, file } = event.data || {};
  try {
    if (!file || typeof file.arrayBuffer !== "function") throw new Error("No PDF file was supplied.");
    const bytes = new Uint8Array(await file.arrayBuffer());
    const pdf = await pdfjsLib.getDocument({ data: bytes }).promise;
    const pages = [];
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
      const page = await pdf.getPage(pageNumber);
      const content = await page.getTextContent();
      const pageText = content.items.map(item => typeof item.str === "string" ? item.str : "").filter(Boolean).join(" ");
      if (pageText.trim()) pages.push("Page " + pageNumber + "\n" + pageText);
      self.postMessage({ id, type: "progress", text: "استخراج نص الصفحة " + pageNumber + " من " + pdf.numPages + "..." });
    }
    self.postMessage({ id, type: "done", text: pages.join("\n\n") });
    await pdf.destroy();
  } catch (error) {
    self.postMessage({ id, type: "error", error: error?.message || "PDF text extraction failed." });
  }
};
