import { jsPDF } from 'jspdf';
import { activeModel, visiblePanels } from '../../core/configuration';
import { imageDpi, renderPanelToCanvas } from '../../core/render/compositor';
import type { Configuration, ProductDefinition } from '../../core/types';
import type { PriceQuote } from '../pricing/types';

export interface PdfPreview {
  label: string;
  dataUrl: string;
}

/**
 * Production summary PDF: everything the print shop needs, plus the machine-readable
 * configuration. It is generated client-side from the same compositor used on screen and
 * uploaded next to the order (URL stored in the `_production_pdf` line item property).
 */
export async function generateProductionPdf(product: ProductDefinition, config: Configuration, quote: PriceQuote | null, previews: PdfPreview[]): Promise<Blob> {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  const W = 210, H = 297, M = 14;
  const model = activeModel(product, config.selections);
  const money = (n: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: quote?.currency ?? product.currency }).format(n);
  const optionLabel = (id: string) => product.options.find((o) => o.id === id)?.values.find((v) => v.id === config.selections[id])?.label ?? config.selections[id];
  const created = new Date().toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });

  doc.setProperties({ title: `Production summary ${config.id}`, subject: `${product.id}:${config.id}`, creator: 'Product Configurator', keywords: `configuration ${config.id} quote ${quote?.quoteId ?? ''}` });

  const header = (subtitle: string) => {
    doc.setFillColor(20, 32, 54);
    doc.rect(0, 0, W, 24, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold').setFontSize(15).text('Production Summary', M, 11);
    doc.setFont('helvetica', 'normal').setFontSize(9).text(`${product.name} · ${subtitle}`, M, 17.5);
    doc.setFontSize(8).text([`Configuration: ${config.id}`, `Generated: ${created}`], W - M, 10, { align: 'right' });
    doc.setTextColor(30, 30, 30);
  };
  const heading = (t: string, y: number) => {
    doc.setFont('helvetica', 'bold').setFontSize(11).setTextColor(20, 32, 54).text(t, M, y);
    doc.setDrawColor(220, 224, 230).setLineWidth(0.3).line(M, y + 1.8, W - M, y + 1.8);
    doc.setTextColor(30, 30, 30).setFont('helvetica', 'normal');
    return y + 7;
  };

  // ---------------- Page 1: previews, selections, price ----------------
  header('Order overview');
  let y = 30;
  const [hero, ...rest] = previews;
  if (hero) {
    const hh = 92;
    doc.setFillColor(242, 244, 247).roundedRect(M, y, W - 2 * M, hh, 2, 2, 'F');
    const props = doc.getImageProperties(hero.dataUrl);
    const iw = Math.min(W - 2 * M, (hh * props.width) / props.height);
    doc.addImage(hero.dataUrl, 'JPEG', W / 2 - iw / 2, y, iw, hh);
    y += hh + 3;
  }
  if (rest.length) {
    const gap = 3;
    const tw = (W - 2 * M - gap * (rest.length - 1)) / rest.length;
    const th = tw * 0.75;
    rest.forEach((p, i) => {
      const x = M + i * (tw + gap);
      doc.setFillColor(242, 244, 247).roundedRect(x, y, tw, th, 1.5, 1.5, 'F');
      const props = doc.getImageProperties(p.dataUrl);
      const iw = Math.min(tw, (th * props.width) / props.height);
      doc.addImage(p.dataUrl, 'JPEG', x + tw / 2 - iw / 2, y, iw, th);
      doc.setFontSize(7).setTextColor(110, 110, 110).text(p.label, x + 2, y + th - 2);
    });
    doc.setTextColor(30, 30, 30);
    y += th + 6;
  }

  const colW = (W - 2 * M - 8) / 2;
  let ly = heading('Selections', y);
  const rows: [string, string][] = [...product.options.map((o) => [o.label, optionLabel(o.id)] as [string, string]), ['Quantity', String(config.quantity)]];
  doc.setFontSize(9);
  rows.forEach(([k, v]) => {
    doc.setTextColor(110, 110, 110).text(k, M, ly);
    doc.setTextColor(30, 30, 30).text(doc.splitTextToSize(v, colW - 34), M + 34, ly);
    ly += 5.6;
  });

  // price column (drawn to the right of the selections, same top)
  let py = y + 7;
  const px = M + colW + 8;
  doc.setFont('helvetica', 'bold').setFontSize(11).setTextColor(20, 32, 54).text('Price', px, y);
  doc.setFont('helvetica', 'normal').setTextColor(30, 30, 30).setFontSize(8.5);
  if (quote) {
    for (const l of quote.lines) {
      const label = doc.splitTextToSize(`${l.label}${l.units > 1 ? ` × ${l.units}` : ''}`, colW - 26);
      doc.text(label, px, py);
      doc.text(money(l.amount), W - M, py, { align: 'right' });
      py += 4.6 * label.length;
    }
    doc.setDrawColor(220, 224, 230).line(px, py - 2, W - M, py - 2);
    py += 2;
    doc.text(`Per unit`, px, py); doc.text(money(quote.unitTotal), W - M, py, { align: 'right' }); py += 4.6;
    doc.text(`Quantity`, px, py); doc.text(`× ${quote.quantity}`, W - M, py, { align: 'right' }); py += 4.6;
    if (quote.discount) { doc.setTextColor(5, 120, 85).text(quote.discount.label, px, py); doc.text(`−${money(quote.discount.amount)}`, W - M, py, { align: 'right' }); doc.setTextColor(30, 30, 30); py += 4.6; }
    doc.setFont('helvetica', 'bold').setFontSize(11).text('Total', px, py + 2); doc.text(money(quote.total), W - M, py + 2, { align: 'right' });
    doc.setFont('helvetica', 'normal').setFontSize(7).setTextColor(130, 130, 130).text(`Quote ${quote.quoteId} · valid until ${new Date(quote.expiresAt).toLocaleString('en-GB')}`, px, py + 8);
  } else {
    doc.text('Price unavailable', px, py);
  }

  // ---------------- Panels ----------------
  doc.addPage();
  header('Artwork per panel');
  y = heading('Printed panels', 32);
  const warnings: string[] = [];
  for (const panel of visiblePanels(product, config.selections)) {
    const mapping = model.panels[panel.id];
    const design = config.panels[panel.id];
    const isWide = mapping.aspect > 2.2;
    const imgW = isWide ? W - 2 * M : 78;
    const imgH = imgW / mapping.aspect;
    const blockH = isWide ? imgH + 8 + Math.max(1, design.layers.length) * 4.4 + 10 : Math.max(imgH, 14 + design.layers.length * 4.4 * 2) + 10;
    if (y + blockH > H - 16) {
      doc.addPage();
      header('Artwork per panel (cont.)');
      y = 32;
    }
    const canvas = renderPanelToCanvas(design, mapping, config.assets, 1400, { clip: true });
    // transparent outside the outline -> composite on white for JPEG
    const flat = document.createElement('canvas');
    flat.width = canvas.width; flat.height = canvas.height;
    const fctx = flat.getContext('2d')!;
    fctx.fillStyle = '#ffffff'; fctx.fillRect(0, 0, flat.width, flat.height); fctx.drawImage(canvas, 0, 0);
    doc.addImage(flat.toDataURL('image/jpeg', 0.9), 'JPEG', M, y, imgW, imgH);
    doc.setDrawColor(200, 204, 210).setLineWidth(0.2);
    const outline = mapping.outline.map(([ox, oy]) => [M + ox * imgW, y + oy * imgH]);
    outline.forEach((p, i) => { const q = outline[(i + 1) % outline.length]; doc.line(p[0], p[1], q[0], q[1]); });

    let tx = M + imgW + 6, ty = y + 3;
    if (isWide) { tx = M; ty = y + imgH + 5; }
    doc.setFont('helvetica', 'bold').setFontSize(10).text(panel.label, tx, ty);
    doc.setFont('helvetica', 'normal').setFontSize(8).setTextColor(100, 100, 100);
    const [r, g, b] = hexToRgb(design.fill);
    doc.text(`Print area ${mapping.printSizeIn.width}" × ${mapping.printSizeIn.height}"  ·  Background`, tx, ty + 4.6);
    const bgX = tx + doc.getTextWidth(`Print area ${mapping.printSizeIn.width}" × ${mapping.printSizeIn.height}"  ·  Background`) + 1.5;
    doc.setFillColor(r, g, b).setDrawColor(150, 150, 150).rect(bgX, ty + 2.2, 3, 3, 'FD');
    doc.text(design.fill.toUpperCase(), bgX + 4.5, ty + 4.6);
    doc.setTextColor(30, 30, 30);
    ty += 10;
    if (!design.layers.length) { doc.setTextColor(130, 130, 130).text('No artwork – solid colour', tx, ty); doc.setTextColor(30, 30, 30); }
    design.layers.forEach((l, i) => {
      const pos = `at ${(l.x * 100).toFixed(0)}% / ${(l.y * 100).toFixed(0)}%${l.rotation ? `, ${l.rotation.toFixed(0)}°` : ''}`;
      let line: string;
      if (l.type === 'text') {
        const capIn = (l.fontSize * mapping.printSizeIn.height).toFixed(1);
        line = `${i + 1}. Text "${l.text.replace(/\n/g, ' / ')}" – ${l.fontFamily} ${l.fontWeight}, ${capIn}" tall, ${l.color.toUpperCase()}${l.strokeColor && l.strokeWidth ? `, outline ${l.strokeColor.toUpperCase()}` : ''} ${pos}`;
      } else {
        const a = config.assets[l.assetId];
        const dpi = imageDpi(l, a, mapping);
        const wIn = (l.width * mapping.printSizeIn.width).toFixed(1);
        line = `${i + 1}. Image "${a?.name ?? l.assetId}" – ${wIn}" wide, ${a?.width}×${a?.height}px (${dpi} DPI) ${pos}`;
        if (dpi !== null && dpi < 72) warnings.push(`${panel.label}: "${a?.name}" prints at ${dpi} DPI – request higher-resolution artwork.`);
      }
      const wrapped = doc.splitTextToSize(line, isWide ? W - 2 * M : W - M - tx);
      doc.text(wrapped, tx, ty);
      ty += 4.4 * wrapped.length;
    });
    y = Math.max(isWide ? ty : y + imgH, ty) + 7;
  }

  // ---------------- Production notes + data ----------------
  doc.addPage();
  header('Production notes & data');
  y = heading('Prepress checks', 32);
  doc.setFontSize(9);
  (warnings.length ? warnings : ['All artwork meets the minimum print resolution.']).forEach((w) => {
    const t = doc.splitTextToSize(`• ${w}`, W - 2 * M);
    doc.text(t, M, y);
    y += 5 * t.length;
  });
  y = heading('Artwork files', y + 4);
  const used = Object.values(config.assets);
  (used.length ? used.map((a) => `• ${a.name} – ${a.width}×${a.height}px (${a.id})`) : ['• No uploaded files']).forEach((t) => { doc.text(t, M, y); y += 5; });

  y = heading('Machine-readable configuration', y + 4);
  const json = JSON.stringify({ ...config, assets: Object.fromEntries(Object.entries(config.assets).map(([k, a]) => [k, { ...a, src: a.src.startsWith('data:') ? '(embedded data URL omitted)' : a.src }])) }, null, 1);
  doc.setFont('courier', 'normal').setFontSize(6.2);
  for (const line of doc.splitTextToSize(json, W - 2 * M)) {
    if (y > H - 14) { doc.addPage(); header('Production notes & data (cont.)'); y = 32; doc.setFont('courier', 'normal').setFontSize(6.2); }
    doc.text(line, M, y);
    y += 2.7;
  }

  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal').setFontSize(7).setTextColor(140, 140, 140);
    doc.text(`${product.name} · ${config.id}`, M, H - 7);
    doc.text(`Page ${i} / ${pages}`, W - M, H - 7, { align: 'right' });
  }
  return doc.output('blob');
}

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
