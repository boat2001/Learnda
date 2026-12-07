// Downloads for the lesson plan: an editable Word file (.docx) and a
// print-ready page the browser saves as PDF. Both render the model from
// lessonPlanModel.js. No third-party library: a .docx is a zip of XML parts,
// written here with stored (uncompressed) entries.

const esc = (value) => String(value ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// ---------- zip (stored) ----------

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes) {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

export function zipStored(files) {
  const encoder = new TextEncoder();
  const chunks = [];
  const central = [];
  let offset = 0;
  for (const { name, content } of files) {
    const nameBytes = encoder.encode(name);
    const data = typeof content === 'string' ? encoder.encode(content) : content;
    const crc = crc32(data);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, 0x0800, true); // UTF-8 names
    local.setUint16(8, 0, true); // stored
    local.setUint32(14, crc, true);
    local.setUint32(18, data.length, true);
    local.setUint32(22, data.length, true);
    local.setUint16(26, nameBytes.length, true);
    chunks.push(new Uint8Array(local.buffer), nameBytes, data);

    const entry = new DataView(new ArrayBuffer(46));
    entry.setUint32(0, 0x02014b50, true);
    entry.setUint16(4, 20, true);
    entry.setUint16(6, 20, true);
    entry.setUint16(8, 0x0800, true);
    entry.setUint32(16, crc, true);
    entry.setUint32(20, data.length, true);
    entry.setUint32(24, data.length, true);
    entry.setUint16(28, nameBytes.length, true);
    entry.setUint32(42, offset, true);
    central.push(new Uint8Array(entry.buffer), nameBytes);
    offset += 30 + nameBytes.length + data.length;
  }
  const centralSize = central.reduce((sum, part) => sum + part.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, centralSize, true);
  end.setUint32(16, offset, true);
  return new Blob([...chunks, ...central, new Uint8Array(end.buffer)], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
}

// ---------- Word (WordprocessingML) ----------

const run = (value, { bold = false, size } = {}) =>
  `<w:r><w:rPr>${bold ? '<w:b/>' : ''}${size ? `<w:sz w:val="${size}"/>` : ''}</w:rPr><w:t xml:space="preserve">${esc(value)}</w:t></w:r>`;
const para = (runs, { bullet = false, after = 60 } = {}) =>
  `<w:p><w:pPr><w:spacing w:after="${after}"/>${bullet ? '<w:ind w:left="240" w:hanging="240"/>' : ''}</w:pPr>${bullet ? run('• ') : ''}${runs}</w:p>`;
const cell = (content, width, { shade } = {}) =>
  `<w:tc><w:tcPr><w:tcW w:w="${width}" w:type="dxa"/>${shade ? `<w:shd w:val="clear" w:color="auto" w:fill="${shade}"/>` : ''}</w:tcPr>${content || para('')}</w:tc>`;
const BORDERS = '<w:tblBorders>' + ['top', 'left', 'bottom', 'right', 'insideH', 'insideV']
  .map((side) => `<w:${side} w:val="single" w:sz="6" w:space="0" w:color="555555"/>`).join('') + '</w:tblBorders>';
const table = (widths, rows) =>
  `<w:tbl><w:tblPr><w:tblW w:w="${widths.reduce((a, b) => a + b, 0)}" w:type="dxa"/>${BORDERS}<w:tblLayout w:type="fixed"/></w:tblPr>` +
  `<w:tblGrid>${widths.map((w) => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>` +
  rows.map((cells) => `<w:tr>${cells.join('')}</w:tr>`).join('') + '</w:tbl>';
const bullets = (items) => items.map((item) => para(run(item), { bullet: true })).join('');

function documentXml(plan) {
  const half = (fields) => fields.map(([label, value]) => para(run(`${label}: `, { bold: true }) + run(value || '____________')));
  const pairs = [];
  for (let i = 0; i < plan.header.length; i += 2) {
    pairs.push([cell(half([plan.header[i]]).join(''), 4800), cell(half(plan.header[i + 1] ? [plan.header[i + 1]] : []).join(''), 4800)]);
  }
  const block = (label, items) => [cell(para(run(label, { bold: true })), 2600, { shade: 'F2F2F2' }), cell(bullets(items.length ? items : ['']), 7000)];
  const details = table([2600, 7000], [
    block('Performance indicator', plan.performanceIndicator),
    block('Core competencies', plan.competencies),
    block('Key words', plan.keyWords.length ? [plan.keyWords.join(', ')] : []),
    block('Teaching / learning resources', plan.resources),
    block('References', plan.references.map((r) => `${r.title} (${r.url})`)),
  ]);
  const phaseRows = [
    [cell(para(run('Phase / Duration', { bold: true })), 2400, { shade: 'E8EEF7' }), cell(para(run('Learner activities', { bold: true })), 5000, { shade: 'E8EEF7' }), cell(para(run('Resources', { bold: true })), 2200, { shade: 'E8EEF7' })],
    ...plan.phases.map((phase) => [
      cell(para(run(phase.name, { bold: true })) + para(run(`${phase.minutes} minutes`)) + para(run(phase.purpose, { size: 18 })), 2400),
      cell(bullets(phase.activities), 5000),
      cell(bullets(phase.resources.length ? phase.resources : ['']), 2200),
    ]),
  ];
  const body = [
    para(run('LESSON PLAN', { bold: true, size: 32 }), { after: 40 }),
    para(run(plan.title, { bold: true, size: 26 }), { after: 160 }),
    table([4800, 4800], pairs),
    para('', { after: 120 }),
    details,
    para('', { after: 120 }),
    table([2400, 5000, 2200], phaseRows),
    para('', { after: 120 }),
    para(run('Teacher’s remarks: ', { bold: true }) + run('__________________________________________')),
    para(run('Prepared with Learnda. Edit freely to suit your class.', { size: 16 })),
  ].join('');
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' + body +
    '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1000" w:right="1000" w:bottom="1000" w:left="1000" w:header="500" w:footer="500" w:gutter="0"/></w:sectPr>' +
    '</w:body></w:document>';
}

export function lessonPlanDocx(plan) {
  return zipStored([
    { name: '[Content_Types].xml', content: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>' },
    { name: '_rels/.rels', content: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>' },
    { name: 'word/document.xml', content: documentXml(plan) },
  ]);
}

export function downloadBlob(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ---------- PDF (print page) ----------

export function lessonPlanHtml(plan, fileName) {
  const list = (items) => items.length ? `<ul>${items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>` : '';
  const headerRows = [];
  for (let i = 0; i < plan.header.length; i += 2) {
    const cellHtml = (field) => field ? `<td><b>${esc(field[0])}:</b> ${esc(field[1]) || '<span class="blank"></span>'}</td>` : '<td></td>';
    headerRows.push(`<tr>${cellHtml(plan.header[i])}${cellHtml(plan.header[i + 1])}</tr>`);
  }
  const detail = (label, items) => `<tr><th>${esc(label)}</th><td>${list(items)}</td></tr>`;
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${esc(fileName)}</title><style>
    @page { size: A4; margin: 14mm; }
    body { font: 11pt/1.4 Arial, Helvetica, sans-serif; color: #111; margin: 0; }
    h1 { font-size: 16pt; margin: 0; letter-spacing: .05em; } h2 { font-size: 13pt; margin: 2pt 0 10pt; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 10pt; page-break-inside: auto; }
    th, td { border: 1px solid #555; padding: 5pt 7pt; vertical-align: top; text-align: left; }
    tr { page-break-inside: avoid; }
    .details th { width: 28%; background: #f2f2f2; }
    .phases thead th { background: #e8eef7; }
    .phase b { display: block; } .phase small { color: #444; }
    ul { margin: 0; padding-left: 14pt; } li { margin: 0 0 2pt; }
    .blank { display: inline-block; min-width: 90pt; border-bottom: 1px solid #555; }
    .foot { font-size: 8pt; color: #555; }
  </style></head><body>
    <h1>LESSON PLAN</h1><h2>${esc(plan.title)}</h2>
    <table>${headerRows.join('')}</table>
    <table class="details">
      ${detail('Performance indicator', plan.performanceIndicator)}
      ${detail('Core competencies', plan.competencies)}
      ${detail('Key words', plan.keyWords.length ? [plan.keyWords.join(', ')] : [])}
      ${detail('Teaching / learning resources', plan.resources)}
      ${detail('References', plan.references.map((r) => `${r.title} (${r.url})`))}
    </table>
    <table class="phases"><thead><tr><th style="width:24%">Phase / Duration</th><th>Learner activities</th><th style="width:22%">Resources</th></tr></thead><tbody>
      ${plan.phases.map((p) => `<tr><td class="phase"><b>${esc(p.name)}</b>${p.minutes} minutes<br><small>${esc(p.purpose)}</small></td><td>${list(p.activities)}</td><td>${list(p.resources)}</td></tr>`).join('')}
    </tbody></table>
    <p><b>Teacher’s remarks:</b> <span class="blank" style="min-width:300pt"></span></p>
    <p class="foot">Prepared with Learnda. Edit freely to suit your class.</p>
  </body></html>`;
}

/** Opens the plan on its own page and the print dialog, where "Save as PDF" makes the file. */
export function printLessonPlan(plan, fileName) {
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;';
  document.body.appendChild(frame);
  const doc = frame.contentDocument;
  doc.open();
  doc.write(lessonPlanHtml(plan, fileName));
  doc.close();
  const previousTitle = document.title;
  document.title = fileName; // browsers suggest the page title as the PDF name
  const done = () => { document.title = previousTitle; frame.remove(); };
  frame.contentWindow.addEventListener('afterprint', () => setTimeout(done, 100));
  setTimeout(() => { frame.contentWindow.focus(); frame.contentWindow.print(); }, 50);
  setTimeout(() => { if (frame.isConnected) done(); }, 60000);
}
