const PDFDocument = require('pdfkit');

function money(val) {
  const num = Number(val || 0);
  return `Rs. ${num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function qty(val) {
  const num = Number(val || 0);
  return Number.isInteger(num) ? String(num) : num.toFixed(3).replace(/\.?0+$/, '');
}

function fmtDate(val) {
  if (!val) return '-';
  const str = String(val).slice(0, 10);
  const parts = str.split('-');
  if (parts.length !== 3) return str;
  return `${parts[2]}-${parts[1]}-${parts[0]}`;
}

/**
 * Generates and streams a clean, paginated tabular PDF report.
 * Supports automatic landscape/portrait layout, repeated headers, totals row, and page numbering.
 */
function streamTabularReportPdf(res, {
  filename = 'report.pdf',
  title,
  businessName = 'PosYard',
  subtitle = '',
  filterSummary = [],
  columns = [],
  rows = [],
  totals = [],
  orientation = 'landscape',
}) {
  const doc = new PDFDocument({
    size: 'A4',
    layout: orientation,
    margin: 32,
    bufferPages: true,
  });

  const safeFile = String(filename).replace(/[^a-zA-Z0-9-_]/g, '_');
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="${safeFile}.pdf"`);
  doc.pipe(res);

  const margin = 32;
  const contentWidth = doc.page.width - margin * 2;
  const bottomLimit = doc.page.height - 46;

  // Compute absolute column widths proportional to column.weight (or width)
  const totalWeight = columns.reduce((sum, c) => sum + (c.weight || 1), 0);
  let cursorX = margin;
  const layoutCols = columns.map((c) => {
    const w = ((c.weight || 1) / totalWeight) * contentWidth;
    const col = { ...c, x: cursorX, w };
    cursorX += w;
    return col;
  });

  const generatedAt = new Date().toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const rawTenantName = String(businessName || '').trim();
  const globalName = String(res.locals?.globalBusinessName || '').trim();
  const primaryBusinessName = globalName || rawTenantName || 'PosYard';
  const showTenantLine = Boolean(
    globalName && rawTenantName && globalName.toLowerCase() !== rawTenantName.toLowerCase()
  );
  const displayFooterName = showTenantLine ? `${globalName} - ${rawTenantName}` : primaryBusinessName;

  const drawHeader = (isFirstPage = false) => {
    if (isFirstPage) {
      const headerHeight = showTenantLine ? 62 : 56;
      doc.rect(margin, margin, contentWidth, headerHeight).fill('#1E3A5F');
      doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(15)
        .text(title, margin + 14, margin + 12, { width: contentWidth - 260 });
      doc.fillColor('#DCE6F2').font('Helvetica').fontSize(9)
        .text(subtitle || displayFooterName, margin + 14, margin + 33, { width: contentWidth - 260 });

      doc.fillColor('#FBBF24').font('Helvetica-Bold').fontSize(11)
        .text(primaryBusinessName, margin + contentWidth - 250, margin + 10, { width: 236, align: 'right' });
      if (showTenantLine) {
        doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(8.5)
          .text(rawTenantName, margin + contentWidth - 250, margin + 26, { width: 236, align: 'right' });
      }
      doc.fillColor('#DCE6F2').font('Helvetica').fontSize(7.5)
        .text(`Generated: ${generatedAt}`, margin + contentWidth - 250, margin + (showTenantLine ? 41 : 31), { width: 236, align: 'right' });

      let y = margin + headerHeight + 10;
      if (filterSummary.length > 0) {
        doc.roundedRect(margin, y, contentWidth, 22, 4).fill('#F1F5F9');
        doc.fillColor('#334155').font('Helvetica').fontSize(8)
          .text(`Filters: ${filterSummary.join('   |   ')}`, margin + 10, y + 7, { width: contentWidth - 20 });
        y += 30;
      }
      return y;
    }

    doc.fillColor('#1E3A5F').font('Helvetica-Bold').fontSize(10)
      .text(`${title} (continued)`, margin, margin);
    return margin + 20;
  };

  const drawTableHeader = (y) => {
    const headerHeight = 24;
    doc.rect(margin, y, contentWidth, headerHeight).fill('#142740');
    doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(8);
    layoutCols.forEach((col) => {
      doc.text(col.label, col.x + 5, y + 8, {
        width: col.w - 10,
        align: col.align || 'left',
        lineBreak: false,
        ellipsis: true,
      });
    });
    return y + headerHeight;
  };

  let y = drawHeader(true);
  y = drawTableHeader(y);

  if (rows.length === 0) {
    doc.rect(margin, y, contentWidth, 36).fill('#F8FAFC');
    doc.fillColor('#64748B').font('Helvetica').fontSize(10)
      .text('No records match the selected filters.', margin, y + 12, { width: contentWidth, align: 'center' });
    y += 40;
  } else {
    rows.forEach((row, index) => {
      // Measure row height based on wrapped text
      doc.font('Helvetica').fontSize(8);
      let rowHeight = 20;
      layoutCols.forEach((col) => {
        const val = row[col.key] === undefined || row[col.key] === null ? '' : String(row[col.key]);
        const h = doc.heightOfString(val, { width: col.w - 10 });
        if (h + 10 > rowHeight) rowHeight = h + 10;
      });
      if (rowHeight > 46) rowHeight = 46;

      if (y + rowHeight > bottomLimit) {
        doc.addPage();
        y = drawHeader(false);
        y = drawTableHeader(y);
      }

      if (index % 2 === 1) {
        doc.rect(margin, y, contentWidth, rowHeight).fill('#F8FAFC');
      }

      doc.fillColor('#0F172A').font('Helvetica').fontSize(8);
      layoutCols.forEach((col) => {
        const val = row[col.key] === undefined || row[col.key] === null ? '' : String(row[col.key]);
        doc.text(val, col.x + 5, y + 6, {
          width: col.w - 10,
          align: col.align || 'left',
          height: rowHeight - 8,
          ellipsis: true,
        });
      });

      doc.moveTo(margin, y + rowHeight)
        .lineTo(margin + contentWidth, y + rowHeight)
        .strokeColor('#E2E8F0')
        .lineWidth(0.5)
        .stroke();
      y += rowHeight;
    });
  }

  // Totals / Summary strip
  if (totals.length > 0) {
    if (y + 42 > bottomLimit) {
      doc.addPage();
      y = drawHeader(false);
    }
    y += 10;
    doc.roundedRect(margin, y, contentWidth, 34, 4).fill('#EEF2F6');
    const itemW = contentWidth / totals.length;
    totals.forEach((t, idx) => {
      const tx = margin + idx * itemW + 10;
      doc.fillColor('#475569').font('Helvetica-Bold').fontSize(7)
        .text(t.label.toUpperCase(), tx, y + 7, { width: itemW - 20, align: 'left' });
      doc.fillColor(t.color || '#0F172A').font('Helvetica-Bold').fontSize(10)
        .text(t.value, tx, y + 17, { width: itemW - 20, align: 'left' });
    });
  }

  // Add Page X of Y footer to every page
  const pageCount = doc.bufferedPageRange().count;
  for (let i = 0; i < pageCount; i += 1) {
    doc.switchToPage(i);
    doc.fillColor('#64748B').font('Helvetica').fontSize(7.5)
      .text(
        `${displayFooterName} Report  •  Total Records: ${rows.length}`,
        margin,
        doc.page.height - 26,
        { width: contentWidth / 2, align: 'left' }
      );
    doc.text(
      `Page ${i + 1} of ${pageCount}`,
      margin + contentWidth / 2,
      doc.page.height - 26,
      { width: contentWidth / 2, align: 'right' }
    );
  }

  doc.end();
}

module.exports = {
  streamTabularReportPdf,
  money,
  qty,
  fmtDate,
};
