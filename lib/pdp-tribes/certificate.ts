import "server-only";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

export type CertificateTemplate = {
  background_image_url: string;
  name_x: number;
  name_y: number;
  name_font_size: number;
  pdp_title_x: number;
  pdp_title_y: number;
  pdp_title_font_size: number;
  page_width: number;
  page_height: number;
} | null;

// Generates the certificate PDF bytes. `template` null means no template
// has been uploaded yet — draws a plain bordered fallback certificate
// instead of failing, so the feature works before any design exists.
export async function generateCertificatePdf(input: {
  template: CertificateTemplate;
  jmName: string;
  pdpTitle: string;
}): Promise<Uint8Array> {
  const { template, jmName, pdpTitle } = input;
  const pdfDoc = await PDFDocument.create();
  const font = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const regularFont = await pdfDoc.embedFont(StandardFonts.Helvetica);

  if (!template) {
    const width = 800;
    const height = 600;
    const page = pdfDoc.addPage([width, height]);
    page.drawRectangle({
      x: 20,
      y: 20,
      width: width - 40,
      height: height - 40,
      borderColor: rgb(0.33, 0.21, 0.65),
      borderWidth: 4,
    });
    page.drawText("Certificate of Completion", {
      x: width / 2 - font.widthOfTextAtSize("Certificate of Completion", 28) / 2,
      y: height - 140,
      size: 28,
      font,
      color: rgb(0.1, 0.1, 0.1),
    });
    page.drawText("This certifies that", {
      x: width / 2 - regularFont.widthOfTextAtSize("This certifies that", 14) / 2,
      y: height - 190,
      size: 14,
      font: regularFont,
      color: rgb(0.3, 0.3, 0.3),
    });
    page.drawText(jmName, {
      x: width / 2 - font.widthOfTextAtSize(jmName, 26) / 2,
      y: height - 240,
      size: 26,
      font,
      color: rgb(0.1, 0.1, 0.1),
    });
    page.drawText("has successfully completed", {
      x: width / 2 - regularFont.widthOfTextAtSize("has successfully completed", 14) / 2,
      y: height - 280,
      size: 14,
      font: regularFont,
      color: rgb(0.3, 0.3, 0.3),
    });
    page.drawText(pdpTitle, {
      x: width / 2 - font.widthOfTextAtSize(pdpTitle, 20) / 2,
      y: height - 320,
      size: 20,
      font,
      color: rgb(0.33, 0.21, 0.65),
    });
    return pdfDoc.save();
  }

  const page = pdfDoc.addPage([template.page_width, template.page_height]);

  const imageRes = await fetch(template.background_image_url);
  const imageBytes = new Uint8Array(await imageRes.arrayBuffer());
  const contentType = imageRes.headers.get("content-type") ?? "";
  const isPng = contentType.includes("png") || template.background_image_url.toLowerCase().endsWith(".png");
  const image = isPng ? await pdfDoc.embedPng(imageBytes) : await pdfDoc.embedJpg(imageBytes);
  page.drawImage(image, { x: 0, y: 0, width: template.page_width, height: template.page_height });

  page.drawText(jmName, {
    x: template.name_x,
    y: template.name_y,
    size: template.name_font_size,
    font,
    color: rgb(0.1, 0.1, 0.1),
  });
  page.drawText(pdpTitle, {
    x: template.pdp_title_x,
    y: template.pdp_title_y,
    size: template.pdp_title_font_size,
    font,
    color: rgb(0.1, 0.1, 0.1),
  });

  return pdfDoc.save();
}
