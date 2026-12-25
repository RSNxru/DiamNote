import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

const maximumCharacters = 2_000_000;

export const extractPdfText = async (data: ArrayBuffer): Promise<string> => {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  const task = pdfjs.getDocument({ data });
  try {
    const document = await task.promise;
    let text = "";
    for (
      let number = 1;
      number <= document.numPages && text.length < maximumCharacters;
      number += 1
    ) {
      const page = await document.getPage(number);
      const content = await page.getTextContent();
      text += content.items
        .map((item) =>
          "str" in item ? item.str + (item.hasEOL ? "\n" : "") : "",
        )
        .join("");
      text += "\n\n";
      page.cleanup();
    }
    return text.slice(0, maximumCharacters);
  } finally {
    await task.destroy();
  }
};
