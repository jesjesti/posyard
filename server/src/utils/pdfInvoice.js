const PDFDocument = require('pdfkit');

function money(val) {
  const num = Number(val || 0);
  return `Rs. ${num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatDate(d) {
  if (!d) return '-';
  const str = String(d).slice(0, 10);
  const parts = str.split('-');
  if (parts.length !== 3) return str;
  return `${parts[2]}-${parts[1]}-${parts[0]}`;
}

function streamSaleInvoicePdf(res, { sale, items, business }) {
  const doc = new PDFDocument({ size: 'A4', margin: 40 });

  const safeInvoice = String(sale.invoice_number).replace(/[^a-zA-Z0-9-_]/g, '_');
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="invoice-${safeInvoice}.pdf"`);
  doc.pipe(res);

  const pageWidth = doc.page.width - 80;
  const startX = 40;

  // Header Banner
  doc.rect(startX, 36, pageWidth, 72).fill('#1E3A5F');
  doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(20)
    .text(business?.business_name || 'PosYard Building Materials', startX + 18, 50, { width: 320 });
  doc.font('Helvetica').fontSize(9).fillColor('#DCE6F2');
  const bizMeta = [
    business?.address,
    business?.phone ? `Ph: ${business.phone}` : null,
    business?.gst_number ? `GSTIN: ${business.gst_number}` : null,
  ].filter(Boolean).join('  |  ');
  doc.text(bizMeta || 'Wholesale & Retail Building Materials Yard', startX + 18, 76, { width: 330 });

  doc.fillColor('#F5B041').font('Helvetica-Bold').fontSize(14)
    .text(sale.is_gst_applied ? 'TAX INVOICE' : 'SALES INVOICE', startX + 340, 50, { width: 155, align: 'right' });
  doc.fillColor('#FFFFFF').font('Helvetica').fontSize(9)
    .text(`Invoice #: ${sale.invoice_number}`, startX + 340, 72, { width: 155, align: 'right' })
    .text(`Date: ${formatDate(sale.sale_date)}`, startX + 340, 86, { width: 155, align: 'right' });

  // Status badge if cancelled
  let y = 128;
  if (sale.status === 'CANCELLED') {
    doc.rect(startX, y, pageWidth, 24).fill('#FDECEA');
    doc.fillColor('#B71C1C').font('Helvetica-Bold').fontSize(10)
      .text('CANCELLED INVOICE', startX, y + 7, { width: pageWidth, align: 'center' });
    y += 34;
  }

  // Customer & Dispatch Box
  doc.roundedRect(startX, y, pageWidth, 74, 6).strokeColor('#CBD5E1').lineWidth(1).stroke();
  doc.fillColor('#64748B').font('Helvetica-Bold').fontSize(8).text('BILL TO', startX + 12, y + 10);
  doc.fillColor('#0F172A').font('Helvetica-Bold').fontSize(11).text(sale.customer_name || 'Walk-in Customer', startX + 12, y + 23);
  doc.font('Helvetica').fontSize(9).fillColor('#334155');
  const custTypeMap = { WALK_IN: 'Walk-in', REGISTERED: 'Registered', DRIVER: 'Vehicle Driver' };
  doc.text(`Type: ${custTypeMap[sale.customer_type] || sale.customer_type}`, startX + 12, y + 39);
  if (sale.customer_phone) doc.text(`Phone: ${sale.customer_phone}`, startX + 12, y + 52);

  doc.fillColor('#64748B').font('Helvetica-Bold').fontSize(8).text('PAYMENT & DELIVERY', startX + 290, y + 10);
  doc.fillColor('#0F172A').font('Helvetica').fontSize(9);
  doc.text(`Payment Mode: ${sale.payment_mode}`, startX + 290, y + 24);
  doc.text(`Payment Status: ${sale.payment_status}`, startX + 290, y + 38);
  if (sale.customer_gst) doc.text(`Customer GST: ${sale.customer_gst}`, startX + 290, y + 52);
  if (sale.vehicle_number) doc.text(`Vehicle #: ${sale.vehicle_number}`, startX + 140, y + 52);

  y += 94;

  // Items Table Header
  const cols = {
    idx: { x: startX, w: 32, align: 'center' },
    name: { x: startX + 32, w: 218, align: 'left' },
    qty: { x: startX + 250, w: 72, align: 'right' },
    unit: { x: startX + 322, w: 50, align: 'center' },
    rate: { x: startX + 372, w: 70, align: 'right' },
    total: { x: startX + 442, w: 73, align: 'right' },
  };

  doc.rect(startX, y, pageWidth, 24).fill('#F1F5F9');
  doc.fillColor('#1E293B').font('Helvetica-Bold').fontSize(9);
  doc.text('#', cols.idx.x, y + 7, { width: cols.idx.w, align: 'center' });
  doc.text('Product / Material', cols.name.x + 4, y + 7, { width: cols.name.w });
  doc.text('Qty', cols.qty.x, y + 7, { width: cols.qty.w, align: 'right' });
  doc.text('Unit', cols.unit.x, y + 7, { width: cols.unit.w, align: 'center' });
  doc.text('Rate', cols.rate.x, y + 7, { width: cols.rate.w, align: 'right' });
  doc.text('Amount', cols.total.x, y + 7, { width: cols.total.w - 4, align: 'right' });

  y += 24;
  doc.font('Helvetica').fontSize(9).fillColor('#0F172A');

  items.forEach((item, index) => {
    const rowHeight = 24;
    if (y > 700) {
      doc.addPage();
      y = 50;
    }
    if (index % 2 === 1) {
      doc.rect(startX, y, pageWidth, rowHeight).fill('#F8FAFC');
    }
    doc.fillColor('#0F172A');
    doc.text(String(index + 1), cols.idx.x, y + 7, { width: cols.idx.w, align: 'center' });
    const label = item.hsn_code ? `${item.product_name} (HSN: ${item.hsn_code})` : item.product_name;
    doc.text(label, cols.name.x + 4, y + 7, { width: cols.name.w - 4 });
    doc.text(Number(item.quantity).toFixed(2).replace(/\.00$/, ''), cols.qty.x, y + 7, { width: cols.qty.w, align: 'right' });
    doc.text(item.unit || 'Unit', cols.unit.x, y + 7, { width: cols.unit.w, align: 'center' });
    doc.text(Number(item.unit_price).toFixed(2), cols.rate.x, y + 7, { width: cols.rate.w, align: 'right' });
    doc.text(Number(item.line_total).toFixed(2), cols.total.x, y + 7, { width: cols.total.w - 4, align: 'right' });

    doc.moveTo(startX, y + rowHeight).lineTo(startX + pageWidth, y + rowHeight).strokeColor('#E2E8F0').lineWidth(0.5).stroke();
    y += rowHeight;
  });

  y += 14;

  // Notes on left, Totals on right
  if (sale.comments) {
    doc.fillColor('#64748B').font('Helvetica-Bold').fontSize(8).text('NOTES / REMARKS', startX, y);
    doc.fillColor('#334155').font('Helvetica').fontSize(9).text(sale.comments, startX, y + 12, { width: 255 });
  }

  const totX = startX + 290;
  const totW = pageWidth - 290;
  const line = (label, value, { bold = false, color = '#0F172A' } = {}) => {
    doc.fillColor(bold ? '#0F172A' : '#475569').font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(bold ? 11 : 9.5);
    doc.text(label, totX, y, { width: 120 });
    doc.fillColor(color).text(value, totX + 120, y, { width: totW - 120, align: 'right' });
    y += bold ? 20 : 16;
  };

  line('Subtotal', money(sale.subtotal));
  if (Number(sale.discount_amount) > 0) {
    const discLabel = sale.discount_type === 'PERCENT' ? `Discount (${sale.discount_value}%)` : 'Discount';
    line(discLabel, `- ${money(sale.discount_amount)}`, { color: '#B45309' });
  }
  if (sale.is_gst_applied) {
    const halfRate = Number(sale.gst_rate || 0) / 2;
    const halfAmt = Number(sale.gst_amount || 0) / 2;
    line(`CGST (${halfRate}%)`, money(halfAmt));
    line(`SGST (${halfRate}%)`, money(halfAmt));
  }

  doc.moveTo(totX, y).lineTo(startX + pageWidth, y).strokeColor('#CBD5E1').lineWidth(1).stroke();
  y += 6;
  line('Grand Total', money(sale.final_amount), { bold: true, color: '#1E3A5F' });
  line('Paid Now', money(sale.paid_amount), { color: '#15803D' });
  if (Number(sale.balance_amount) > 0) {
    line('Balance / Credit', money(sale.balance_amount), { bold: true, color: '#B91C1C' });
  }

  // Footer
  const footerY = Math.max(y + 44, 730);
  doc.moveTo(startX, footerY).lineTo(startX + pageWidth, footerY).strokeColor('#CBD5E1').lineWidth(0.5).stroke();
  doc.fillColor('#64748B').font('Helvetica').fontSize(8)
    .text('Thank you for your business! This is a computer-generated invoice from PosYard.', startX, footerY + 10, { width: 340 });
  doc.fillColor('#1E293B').font('Helvetica-Bold').fontSize(9)
    .text('Authorized Signature', startX + 350, footerY + 18, { width: 165, align: 'right' });

  doc.end();
}

module.exports = { streamSaleInvoicePdf };
