import "server-only";
import { PDFDocument, StandardFonts, rgb, type PDFFont } from "pdf-lib";
import type { PdpCertificateFontFamily } from "@/lib/validation/pdp-tribes";

export type CertificateTemplate = {
  background_image_url: string;
  name_x: number;
  name_y: number;
  name_font_size: number;
  name_font_family: PdpCertificateFontFamily;
  name_bold: boolean;
  name_italic: boolean;
  name_color: string;
  pdp_title_x: number;
  pdp_title_y: number;
  pdp_title_font_size: number;
  pdp_title_font_family: PdpCertificateFontFamily;
  pdp_title_bold: boolean;
  pdp_title_italic: boolean;
  pdp_title_color: string;
  page_width: number;
  page_height: number;
} | null;

// Maps a (family, bold, italic) combination to the matching pdf-lib
// StandardFonts constant — pdf-lib only embeds the 14 base-14 PDF fonts,
// so there's no separate "weight"/"style" axis to set independently.
const STANDARD_FONT_BY_STYLE: Record<PdpCertificateFontFamily, Record<"regular" | "bold" | "italic" | "boldItalic", StandardFonts>> = {
  helvetica: {
    regular: StandardFonts.Helvetica,
    bold: StandardFonts.HelveticaBold,
    italic: StandardFonts.HelveticaOblique,
    boldItalic: StandardFonts.HelveticaBoldOblique,
  },
  times: {
    regular: StandardFonts.TimesRoman,
    bold: StandardFonts.TimesRomanBold,
    italic: StandardFonts.TimesRomanItalic,
    boldItalic: StandardFonts.TimesRomanBoldItalic,
  },
  courier: {
    regular: StandardFonts.Courier,
    bold: StandardFonts.CourierBold,
    italic: StandardFonts.CourierOblique,
    boldItalic: StandardFonts.CourierBoldOblique,
  },
};

function resolveStandardFont(family: PdpCertificateFontFamily, bold: boolean, italic: boolean): StandardFonts {
  const key = bold && italic ? "boldItalic" : bold ? "bold" : italic ? "italic" : "regular";
  return STANDARD_FONT_BY_STYLE[family][key];
}

function hexToRgb(hex: string) {
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  return rgb(r, g, b);
}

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

  const embeddedFonts = new Map<StandardFonts, PDFFont>();
  async function fontFor(family: PdpCertificateFontFamily, bold: boolean, italic: boolean) {
    const standardFont = resolveStandardFont(family, bold, italic);
    let embedded = embeddedFonts.get(standardFont);
    if (!embedded) {
      embedded = await pdfDoc.embedFont(standardFont);
      embeddedFonts.set(standardFont, embedded);
    }
    return embedded;
  }

  // Template X/Y are entered as "distance from the top-left corner" — the
  // convention every design tool (Canva, Figma, Photoshop) shows — not
  // PDF's native bottom-left/baseline coordinate system. Convert here so
  // org managers can copy coordinates straight out of their design tool.
  // ascent-only height approximates the top of the glyphs above the
  // baseline; subtracting it turns a "top of text" Y into a baseline Y.
  const nameFont = await fontFor(template.name_font_family, template.name_bold, template.name_italic);
  const nameAscent = nameFont.heightAtSize(template.name_font_size, { descender: false });
  page.drawText(jmName, {
    x: template.name_x,
    y: template.page_height - template.name_y - nameAscent,
    size: template.name_font_size,
    font: nameFont,
    color: hexToRgb(template.name_color),
  });

  const pdpTitleFont = await fontFor(template.pdp_title_font_family, template.pdp_title_bold, template.pdp_title_italic);
  const pdpTitleAscent = pdpTitleFont.heightAtSize(template.pdp_title_font_size, { descender: false });
  page.drawText(pdpTitle, {
    x: template.pdp_title_x,
    y: template.page_height - template.pdp_title_y - pdpTitleAscent,
    size: template.pdp_title_font_size,
    font: pdpTitleFont,
    color: hexToRgb(template.pdp_title_color),
  });

  return pdfDoc.save();
}
