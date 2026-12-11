import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import * as zlib from 'zlib';
import { spawn, ChildProcess } from 'child_process';
import { callMcpToolStdio } from './mcpClient';
import { GeneralSettings, BrowserSettings, ToolPermissions } from './settingsStore';

export interface BackgroundTaskSnapshot {
  id: string;
  kind: 'command' | 'subagent';
  label: string;
  command?: string;
  status: 'running' | 'completed' | 'failed' | 'stopped';
  stdout: string;
  stderr: string;
  startedAt: number;
  finishedAt?: number;
}

const activeTaskControllers = new Map<string, () => void>();

export function stopBackgroundTask(taskId: string): boolean {
  const stopFn = activeTaskControllers.get(taskId);
  if (!stopFn) return false;
  stopFn();
  return true;
}

function terminateChildTree(child: ChildProcess): void {
  if (!child.pid) {
    try { child.kill(); } catch { /* ignore */ }
    return;
  }
  if (process.platform === 'win32') {
    try {
      spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true });
      return;
    } catch { /* fallback below */ }
  }
  try { child.kill('SIGTERM'); } catch { /* ignore */ }
}

export type AgentPolicy = Pick<GeneralSettings, 'toolPermissions' | 'networkAllowedDomains' | 'networkDeniedDomains'> & {
  browserJsExecutionPolicy?: BrowserSettings['jsExecutionPolicy'];
  browserActuationRules?: string;
  onTaskUpdate?: (task: BackgroundTaskSnapshot) => void;
};

function describeToolAction(name: string, args: Record<string, unknown>): string {
  if (name === 'run_command') {
    return `Run command: ${String(args.command || '').slice(0, 140)}`;
  }
  if (name === 'write_file' || name === 'edit_file' || name === 'read_file') {
    return `${name}: ${String(args.path || '')}`;
  }
  if (name === 'generate_image' || name === 'generate_pdf' || name === 'generate_office') {
    return `${name}: ${String(args.outputPath || args.filename || '')}`;
  }
  if (name === 'browser_fetch') {
    return `Fetch URL: ${String(args.url || '')}`;
  }
  if (name === 'call_mcp_tool') {
    return `MCP tool: ${String(args.serverName || '')}.${String(args.toolName || '')}`;
  }
  return `Allow ${name}?`;
}

function resolveToolMode(
  name: string,
  args: Record<string, unknown>,
  permissionPreset: 'Turbo' | 'Balanced' | 'Strict',
  policy?: AgentPolicy
): 'Allow' | 'Ask' | 'Deny' {
  const effectiveName =
    (name === 'generate_image' || name === 'generate_pdf' || name === 'generate_office') &&
    typeof args.outputPath === 'string' &&
    args.outputPath.trim().length > 0
      ? 'write_file'
      : name;
  const perms = policy?.toolPermissions as Partial<Record<keyof ToolPermissions, 'Allow' | 'Ask' | 'Deny'>> | undefined;
  const custom = perms?.[effectiveName as keyof ToolPermissions];
  if (custom === 'Allow' || custom === 'Ask' || custom === 'Deny') {
    return custom;
  }
  if (
    (permissionPreset === 'Strict' &&
      (effectiveName === 'write_file' || effectiveName === 'edit_file' || effectiveName === 'run_command' || effectiveName === 'call_mcp_tool')) ||
    (permissionPreset === 'Balanced' && effectiveName === 'run_command')
  ) {
    return 'Ask';
  }
  return 'Allow';
}

function buildSimplePdf(title: string, bodyText: string): Buffer {
  const esc = (s: string) =>
    s.replace(/[^\x20-\x7E]/g, ' ').replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
  const xmlClean = (s: string) => s.replace(/[`*_]/g, '').trimEnd();

  interface PdfRow {
    kind: 'text' | 'table' | 'hr';
    text?: string;
    bold?: boolean;
    size?: number;
    cells?: string[];
    isHeader?: boolean;
  }
  const rows: PdfRow[] = [];
  if (title.trim()) {
    rows.push({ kind: 'text', text: title.trim(), bold: true, size: 15 });
    rows.push({ kind: 'hr' });
  }
  const rawLines = bodyText.split(/\r?\n/);
  for (let i = 0; i < rawLines.length; i++) {
    const rawLine = rawLines[i];
    const trim = rawLine.trim();
    if (/^\|.*\|$/.test(trim)) {
      if (/^\|[\s:|-]+\|$/.test(trim)) continue;
      const cells = trim.slice(1, -1).split('|').map((c) => xmlClean(c.trim()));
      const isHeader = i + 1 < rawLines.length && /^\|[\s:|-]+\|$/.test(rawLines[i + 1].trim());
      rows.push({ kind: 'table', cells, isHeader });
      continue;
    }
    if (/^---+$/.test(trim)) {
      rows.push({ kind: 'hr' });
      continue;
    }
    const headingMatch = rawLine.match(/^(#{1,3})\s+(.*)$/);
    const bold = Boolean(headingMatch);
    const size = headingMatch ? (headingMatch[1].length === 1 ? 13 : 11.5) : 10;
    const bulletMatch = !headingMatch && rawLine.match(/^\s*[-*]\s+(.*)$/);
    const clean = bulletMatch ? `- ${xmlClean(bulletMatch[1])}` : xmlClean(headingMatch ? headingMatch[2] : rawLine);
    if (!clean) {
      rows.push({ kind: 'text', text: '', bold: false, size: 10 });
      continue;
    }
    const maxChars = bold ? 72 : 88;
    for (let c = 0; c < clean.length; c += maxChars) {
      rows.push({ kind: 'text', text: clean.slice(c, c + maxChars), bold, size });
    }
  }
  const perPage = 46;
  const pages: PdfRow[][] = [];
  for (let i = 0; i < Math.max(1, rows.length); i += perPage) {
    pages.push(rows.slice(i, i + perPage));
  }

  const objects: string[] = ['', '', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>'];
  const pageKids: string[] = [];

  pages.forEach((pageRows, idx) => {
    const pageNum = 5 + idx * 2;
    const contentNum = pageNum + 1;
    pageKids.push(`${pageNum} 0 R`);
    const cmds: string[] = [];
    let y = 785;
    for (const r of pageRows) {
      if (r.kind === 'hr') {
        cmds.push(`0.75 w 50 ${y + 4} m 545 ${y + 4} l S`);
        y -= 10;
      } else if (r.kind === 'table' && r.cells && r.cells.length > 0) {
        const colW = Math.floor(495 / r.cells.length);
        cmds.push(`0.4 w 50 ${y - 4} 495 16 re S`);
        r.cells.forEach((cell, ci) => {
          const cx = 54 + ci * colW;
          if (ci > 0) cmds.push(`${50 + ci * colW} ${y - 4} m ${50 + ci * colW} ${y + 12} l S`);
          const clipped = cell.slice(0, Math.max(4, Math.floor(colW / 5.5)));
          cmds.push(`BT /${r.isHeader ? 'F2' : 'F1'} 9 Tf 1 0 0 1 ${cx} ${y} Tm (${esc(clipped)}) Tj ET`);
        });
        y -= 16;
      } else if (r.text) {
        cmds.push(`BT /${r.bold ? 'F2' : 'F1'} ${r.size || 10} Tf 1 0 0 1 50 ${y} Tm (${esc(r.text)}) Tj ET`);
        y -= r.bold ? 16 : 14;
      } else {
        y -= 10;
      }
    }
    const stream = cmds.join('\n');
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentNum} 0 R >>`);
    objects.push(`<< /Length ${Buffer.byteLength(stream, 'latin1')} >>\nstream\n${stream}\nendstream`);
  });

  objects[0] = '<< /Type /Catalog /Pages 2 0 R >>';
  objects[1] = `<< /Type /Pages /Kids [${pageKids.join(' ')}] /Count ${pageKids.length} >>`;

  const chunks: string[] = ['%PDF-1.4\n'];
  const offsets: number[] = [0];
  let bytePos = Buffer.byteLength(chunks[0], 'latin1');
  objects.forEach((body, idx) => {
    offsets.push(bytePos);
    const entry = `${idx + 1} 0 obj\n${body}\nendobj\n`;
    chunks.push(entry);
    bytePos += Buffer.byteLength(entry, 'latin1');
  });
  const xrefOffset = bytePos;
  chunks.push(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`);
  for (let i = 1; i <= objects.length; i++) {
    chunks.push(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }
  chunks.push(`trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`);
  return Buffer.from(chunks.join(''), 'latin1');
}

function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function buildZipBuffer(entries: Array<{ name: string; content: string }>): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;
  for (const e of entries) {
    const nameBuf = Buffer.from(e.name, 'utf8');
    const rawBuf = Buffer.from(e.content, 'utf8');
    const compBuf = zlib.deflateRawSync(rawBuf);
    const crc = crc32(rawBuf);
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0);
    lh.writeUInt16LE(20, 4);
    lh.writeUInt16LE(0, 6);
    lh.writeUInt16LE(8, 8);
    lh.writeUInt16LE(0, 10);
    lh.writeUInt16LE(0, 12);
    lh.writeUInt32LE(crc, 14);
    lh.writeUInt32LE(compBuf.length, 18);
    lh.writeUInt32LE(rawBuf.length, 22);
    lh.writeUInt16LE(nameBuf.length, 26);
    lh.writeUInt16LE(0, 28);
    localParts.push(lh, nameBuf, compBuf);

    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0);
    ch.writeUInt16LE(20, 4);
    ch.writeUInt16LE(20, 6);
    ch.writeUInt16LE(0, 8);
    ch.writeUInt16LE(8, 10);
    ch.writeUInt16LE(0, 12);
    ch.writeUInt16LE(0, 14);
    ch.writeUInt32LE(crc, 16);
    ch.writeUInt32LE(compBuf.length, 20);
    ch.writeUInt32LE(rawBuf.length, 24);
    ch.writeUInt16LE(nameBuf.length, 28);
    ch.writeUInt16LE(0, 30);
    ch.writeUInt16LE(0, 32);
    ch.writeUInt16LE(0, 34);
    ch.writeUInt16LE(0, 36);
    ch.writeUInt32LE(0, 38);
    ch.writeUInt32LE(offset, 42);
    centralParts.push(ch, nameBuf);
    offset += lh.length + nameBuf.length + compBuf.length;
  }
  const cdBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(cdBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);
  return Buffer.concat([...localParts, cdBuf, eocd]);
}

function xmlEsc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function buildDocxBuffer(title: string, bodyText: string): Buffer {
  const paras: string[] = [];
  if (title.trim()) {
    paras.push(`<w:p><w:r><w:rPr><w:b/><w:sz w:val="32"/></w:rPr><w:t>${xmlEsc(title.trim())}</w:t></w:r></w:p>`);
  }
  for (const ln of bodyText.split(/\r?\n/)) {
    const h = ln.match(/^#{1,3}\s+(.*)$/);
    if (h) {
      paras.push(`<w:p><w:r><w:rPr><w:b/><w:sz w:val="26"/></w:rPr><w:t>${xmlEsc(h[1].replace(/[`*_]/g, ''))}</w:t></w:r></w:p>`);
    } else {
      paras.push(`<w:p><w:r><w:t xml:space="preserve">${xmlEsc(ln.replace(/[`*_]/g, ''))}</w:t></w:r></w:p>`);
    }
  }
  const docXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${paras.join('')}</w:body></w:document>`;
  return buildZipBuffer([
    { name: '[Content_Types].xml', content: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>' },
    { name: '_rels/.rels', content: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>' },
    { name: 'word/document.xml', content: docXml }
  ]);
}

function buildXlsxBuffer(title: string, bodyText: string): Buffer {
  const rawLines = bodyText.split(/\r?\n/).filter((l) => l.trim().length > 0 && !/^\|[\s:|-]+\|$/.test(l.trim()));
  const rows: string[][] = rawLines.map((ln) => {
    const t = ln.trim();
    if (/^\|.*\|$/.test(t)) return t.slice(1, -1).split('|').map((c) => c.trim());
    if (t.includes('\t')) return t.split('\t').map((c) => c.trim());
    if (t.includes(',')) return t.split(',').map((c) => c.trim());
    return [t];
  });
  const colName = (idx: number) => {
    let s = '';
    let n = idx + 1;
    while (n > 0) {
      const rem = (n - 1) % 26;
      s = String.fromCharCode(65 + rem) + s;
      n = Math.floor((n - 1) / 26);
    }
    return s;
  };
  const rowXml = rows.map((cells, rIdx) => {
    const cXml = cells.map((val, cIdx) => {
      const ref = `${colName(cIdx)}${rIdx + 1}`;
      if (val !== '' && !Number.isNaN(Number(val))) {
        return `<c r="${ref}"><v>${Number(val)}</v></c>`;
      }
      return `<c r="${ref}" t="inlineStr"><is><t>${xmlEsc(val)}</t></is></c>`;
    }).join('');
    return `<row r="${rIdx + 1}">${cXml}</row>`;
  }).join('');
  const sheetName = xmlEsc((title || 'Sheet1').slice(0, 28) || 'Sheet1');
  return buildZipBuffer([
    { name: '[Content_Types].xml', content: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.worksheet+xml"/></Types>' },
    { name: '_rels/.rels', content: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>' },
    { name: 'xl/workbook.xml', content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${sheetName}" sheetId="1" r:id="rId1"/></sheets></workbook>` },
    { name: 'xl/_rels/workbook.xml.rels', content: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>' },
    { name: 'xl/worksheets/sheet1.xml', content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rowXml}</sheetData></worksheet>` }
  ]);
}

function buildPptxBuffer(title: string, bodyText: string): Buffer {
  const sections = bodyText.split(/\n---+\n|\n(?=##\s+)/).map((s) => s.trim()).filter(Boolean);
  if (sections.length === 0) sections.push(title || 'Presentation');
  const entries: Array<{ name: string; content: string }> = [
    { name: '_rels/.rels', content: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/></Relationships>' },
    { name: 'ppt/slideLayouts/slideLayout1.xml', content: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:sldLayout xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" type="blank"><p:cSld name="Blank"><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld></p:sldLayout>' },
    { name: 'ppt/slideMasters/slideMaster1.xml', content: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:sldMaster xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst></p:sldMaster>' },
    { name: 'ppt/slideMasters/_rels/slideMaster1.xml.rels', content: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/></Relationships>' },
  ];
  const slideRels: string[] = [];
  const slideIds: string[] = [];
  const typeOverrides: string[] = [
    '<Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>',
    '<Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/>',
    '<Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/>'
  ];
  sections.forEach((sec, idx) => {
    const num = idx + 1;
    const lines = sec.split(/\r?\n/);
    const heading = (lines[0] || '').replace(/^#+\s*/, '') || title || `Slide ${num}`;
    const bullets = lines.slice(1).map((l) => l.replace(/[`*_]/g, '').trim()).filter(Boolean);
    const paras = [
      `<a:p><a:r><a:rPr lang="en-US" sz="2800" b="1"/><a:t>${xmlEsc(heading)}</a:t></a:r></a:p>`,
      ...bullets.map((b) => `<a:p><a:r><a:rPr lang="en-US" sz="1800"/><a:t>${xmlEsc(b)}</a:t></a:r></a:p>`)
    ].join('');
    entries.push({
      name: `ppt/slides/slide${num}.xml`,
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/><p:sp><p:nvSpPr><p:cNvPr id="2" name="Content"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="457200" y="457200"/><a:ext cx="8229600" cy="5943600"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr><p:txBody><a:bodyPr wrap="square"/><a:lstStyle/>${paras}</p:txBody></p:sp></p:spTree></p:cSld></p:sld>`
    });
    entries.push({
      name: `ppt/slides/_rels/slide${num}.xml.rels`,
      content: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/></Relationships>'
    });
    slideRels.push(`<Relationship Id="rId${num + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide${num}.xml"/>`);
    slideIds.push(`<p:sldId id="${256 + idx}" r:id="rId${num + 1}"/>`);
    typeOverrides.push(`<Override PartName="/ppt/slides/slide${num}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`);
  });
  entries.push({
    name: '[Content_Types].xml',
    content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${typeOverrides.join('')}</Types>`
  });
  entries.push({
    name: 'ppt/presentation.xml',
    content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:presentation xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>${slideIds.join('')}</p:sldIdLst><p:sldSz cx="9144000" cy="6858000" type="screen4x3"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`
  });
  entries.push({
    name: 'ppt/_rels/presentation.xml.rels',
    content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="slideMasters/slideMaster1.xml"/>${slideRels.join('')}</Relationships>`
  });
  return buildZipBuffer(entries);
}

function matchesDomainPattern(urlStr: string, pattern: string): boolean {
  const p = pattern.trim().toLowerCase();
  if (!p) return false;
  if (p === '*') return true;
  const urlLower = urlStr.toLowerCase();
  let host = urlLower;
  try {
    host = new URL(urlStr).hostname.toLowerCase();
  } catch {
    // Keep raw urlLower fallback
  }
  if (p.startsWith('*.')) {
    const suffix = p.slice(2);
    return host === suffix || host.endsWith('.' + suffix);
  }
  if (p.includes('://')) {
    return urlLower.startsWith(p);
  }
  if (p.includes('/')) {
    return urlLower.includes(p);
  }
  return host === p || host.endsWith('.' + p);
}

export interface ToolResult {
  name: string;
  result: Record<string, unknown>;
}

export const GEMINI_TOOLS = [
  {
    functionDeclarations: [
      {
        name: 'read_file',
        description: 'Read the contents of a file in the workspace or conversation artifacts. Supports optional 1-based startLine/endLine for large files.',
        parameters: {
          type: 'OBJECT',
          properties: {
            path: { type: 'STRING', description: 'Relative or absolute path to the file.' },
            startLine: { type: 'INTEGER', description: 'Optional 1-based start line number.' },
            endLine: { type: 'INTEGER', description: 'Optional 1-based inclusive end line number.' }
          },
          required: ['path']
        }
      },
      {
        name: 'write_file',
        description: 'Create or overwrite a file in the workspace.',
        parameters: {
          type: 'OBJECT',
          properties: {
            path: { type: 'STRING', description: 'Relative or absolute path to the file.' },
            content: { type: 'STRING', description: 'Full file content to write.' }
          },
          required: ['path', 'content']
        }
      },
      {
        name: 'edit_file',
        description: 'Replace an exact target string (with automatic CRLF/LF normalization) or optional 1-based startLine/endLine range in a file.',
        parameters: {
          type: 'OBJECT',
          properties: {
            path: { type: 'STRING', description: 'Relative or absolute path to the file.' },
            target: { type: 'STRING', description: 'Exact text to replace.' },
            replacement: { type: 'STRING', description: 'Replacement text.' },
            startLine: { type: 'INTEGER', description: 'Optional 1-based fallback start line if exact text differs slightly.' },
            endLine: { type: 'INTEGER', description: 'Optional 1-based fallback end line.' }
          },
          required: ['path', 'target', 'replacement']
        }
      },
      {
        name: 'list_dir',
        description: 'List files and subdirectories in a workspace directory.',
        parameters: {
          type: 'OBJECT',
          properties: {
            path: { type: 'STRING', description: 'Relative or absolute directory path (default ".").' }
          }
        }
      },
      {
        name: 'grep_search',
        description: 'Search for a text pattern across workspace files and return matching file paths and line numbers.',
        parameters: {
          type: 'OBJECT',
          properties: {
            pattern: { type: 'STRING', description: 'Text or regex pattern to search for.' },
            path: { type: 'STRING', description: 'Optional relative subdirectory to search in (default ".").' }
          },
          required: ['pattern']
        }
      },
      {
        name: 'run_command',
        description: 'Run a shell command in the workspace root. Provide a concise description for Background Tasks and set isBackground true for long-running processes.',
        parameters: {
          type: 'OBJECT',
          properties: {
            command: { type: 'STRING', description: 'Shell command to execute.' },
            description: { type: 'STRING', description: 'Short 3-8 word summary of what this command does (e.g. "Analyze point module and update graphify").' },
            isBackground: { type: 'BOOLEAN', description: 'Set true to run asynchronously in the background without blocking the turn.' }
          },
          required: ['command']
        }
      },
      {
        name: 'browser_fetch',
        description: 'Fetch text content from a URL or open it in VS Code Simple Browser.',
        parameters: {
          type: 'OBJECT',
          properties: {
            url: { type: 'STRING', description: 'The http/https URL to fetch or open.' },
            openInEditor: { type: 'BOOLEAN', description: 'If true, also open the URL in VS Code Simple Browser.' }
          },
          required: ['url']
        }
      },
      {
        name: 'generate_image',
        description: 'Generate or edit an image using Gemini Nano Banana (supports text-to-image, referenceImagePath image-to-image, and aspectRatio) and save to conversation artifacts (or workspace outputPath if requested).',
        parameters: {
          type: 'OBJECT',
          properties: {
            prompt: { type: 'STRING', description: 'Detailed image generation or editing prompt.' },
            referenceImagePath: { type: 'STRING', description: 'Optional path to an existing/attached image for image-to-image editing.' },
            aspectRatio: { type: 'STRING', description: 'Optional aspect ratio (1:1, 16:9, 9:16, 4:3, 3:4).' },
            outputPath: { type: 'STRING', description: 'Optional relative path in workspace. Omit to store in conversation artifacts.' }
          },
          required: ['prompt']
        }
      },
      {
        name: 'generate_pdf',
        description: 'Generate a formatted PDF document (supports headings, bullet lists, tables, dividers) and save it to conversation artifact storage (or workspace outputPath if requested).',
        parameters: {
          type: 'OBJECT',
          properties: {
            filename: { type: 'STRING', description: 'PDF filename (e.g. report.pdf).' },
            title: { type: 'STRING', description: 'Document title shown at top of PDF and on the Artifact card.' },
            content: { type: 'STRING', description: 'Markdown (headings, tables, lists) or plain text body content.' },
            outputPath: { type: 'STRING', description: 'Optional relative path in workspace. Omit to store in conversation artifacts.' }
          },
          required: ['content']
        }
      },
      {
        name: 'generate_office',
        description: 'Generate a native Office file (.docx, .xlsx, or .pptx) and save it to conversation artifact storage (or workspace outputPath if requested).',
        parameters: {
          type: 'OBJECT',
          properties: {
            format: { type: 'STRING', description: 'Target format: docx, xlsx, or pptx.' },
            filename: { type: 'STRING', description: 'Optional filename (e.g. summary.docx, budget.xlsx, deck.pptx).' },
            title: { type: 'STRING', description: 'Document/sheet/deck title.' },
            content: { type: 'STRING', description: 'Markdown paragraphs (docx), CSV/markdown table rows (xlsx), or ---/## separated slides (pptx).' },
            outputPath: { type: 'STRING', description: 'Optional relative path in workspace. Omit to store in conversation artifacts.' }
          },
          required: ['format', 'content']
        }
      },
      {
        name: 'call_mcp_tool',
        description: 'Invoke a tool on a configured external MCP server (stdio or HTTP/SSE) from mcp_config.json.',
        parameters: {
          type: 'OBJECT',
          properties: {
            serverName: { type: 'STRING', description: 'MCP server name in mcp_config.json.' },
            toolName: { type: 'STRING', description: 'Tool name to invoke.' },
            arguments: { type: 'OBJECT', description: 'Tool arguments object.' }
          },
          required: ['serverName', 'toolName']
        }
      },
      {
        name: 'invoke_subagent',
        description: 'Run an isolated subagent with its own context window for focused research or subtasks.',
        parameters: {
          type: 'OBJECT',
          properties: {
            role: { type: 'STRING', description: 'Subagent role (e.g. Codebase Researcher).' },
            prompt: { type: 'STRING', description: 'Task instructions for the subagent.' }
          },
          required: ['role', 'prompt']
        }
      },
      {
        name: 'write_artifact',
        description: 'Create a conversation-only markdown/report/document artifact stored in conversation artifact storage outside the user project directory.',
        parameters: {
          type: 'OBJECT',
          properties: {
            filename: { type: 'STRING', description: 'Artifact filename (e.g. plan.md, change_report_v2.md).' },
            title: { type: 'STRING', description: 'Short human-readable title for the Artifact card (e.g. Change Report V2).' },
            summary: { type: 'STRING', description: '1-2 sentence summary shown on the Artifact card.' },
            content: { type: 'STRING', description: 'Full markdown content of the artifact.' }
          },
          required: ['filename', 'content']
        }
      },
      {
        name: 'list_artifacts',
        description: 'List all reports, markdown files, and media stored in the current conversation artifact directory.',
        parameters: {
          type: 'OBJECT',
          properties: {}
        }
      },
      {
        name: 'update_steps',
        description: 'Display or update a live step-by-step checklist card above the activity log during multi-step tasks (3+ steps).',
        parameters: {
          type: 'OBJECT',
          properties: {
            steps: {
              type: 'ARRAY',
              description: 'Ordered checklist items with title and status (pending, in_progress, done, skipped, failed).',
              items: {
                type: 'OBJECT',
                properties: {
                  title: { type: 'STRING', description: 'Short imperative step title (2-6 words).' },
                  status: { type: 'STRING', description: 'One of: pending, in_progress, done, skipped, failed.' }
                },
                required: ['title', 'status']
              }
            }
          },
          required: ['steps']
        }
      }
    ]
  }
];

function resolveWorkspacePath(inputPath: string): string {
  const root = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath || process.cwd();
  if (path.isAbsolute(inputPath)) {
    return inputPath;
  }
  return path.resolve(root, inputPath);
}

function resolveReadablePath(inputPath: string, artifactDir?: string): string {
  const direct = resolveWorkspacePath(inputPath);
  if (!fs.existsSync(direct) && artifactDir && !path.isAbsolute(inputPath)) {
    const artPath = path.join(artifactDir, path.basename(inputPath));
    if (fs.existsSync(artPath)) return artPath;
  }
  return direct;
}

export async function executeTool(
  name: string,
  args: Record<string, unknown>,
  permissionPreset: 'Turbo' | 'Balanced' | 'Strict' = 'Turbo',
  apiKey?: string,
  artifactDir?: string,
  policy?: AgentPolicy,
  signal?: AbortSignal
): Promise<Record<string, unknown>> {
  const root = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath || process.cwd();
  if (signal?.aborted) {
    const abortErr = new Error('Aborted');
    abortErr.name = 'AbortError';
    throw abortErr;
  }

  const mode = resolveToolMode(name, args, permissionPreset, policy);
  if (mode === 'Deny') {
    return { success: false, error: `Tool "${name}" is denied by Tool Permissions settings.` };
  }
  if (mode === 'Ask') {
    const choice = await vscode.window.showWarningMessage(
      `RiDa Code (${permissionPreset}): ${describeToolAction(name, args)}`,
      { modal: true },
      'Allow',
      'Deny'
    );
    if (choice !== 'Allow') {
      return { success: false, error: `Action ${name} denied by user.` };
    }
  }

  try {
    switch (name) {
      case 'read_file': {
        const filePath = resolveReadablePath(String(args.path || ''), artifactDir);
        const content = await fs.promises.readFile(filePath, 'utf8');
        const allLines = content.split(/\r?\n/);
        if (args.startLine !== undefined || args.endLine !== undefined) {
          const s = Math.max(1, Number(args.startLine || 1));
          const e = Math.min(allLines.length, Number(args.endLine || s + 299));
          const sliceText = allLines
            .slice(s - 1, e)
            .map((ln, i) => `${s + i}: ${ln}`)
            .join('\n')
            .slice(0, 30000);
          return { path: filePath, startLine: s, endLine: e, totalLines: allLines.length, content: sliceText };
        }
        const truncated = content.length > 30000 ? content.slice(0, 30000) + '\n...[truncated]' : content;
        return { path: filePath, totalLines: allLines.length, content: truncated };
      }

      case 'write_file': {
        const filePath = resolveWorkspacePath(String(args.path || ''));
        const newContent = String(args.content ?? '');
        const existedBefore = fs.existsSync(filePath);
        let prevContent = '';
        if (existedBefore) {
          try {
            prevContent = await fs.promises.readFile(filePath, 'utf8');
          } catch {
            prevContent = '';
          }
        }
        await fs.promises.mkdir(path.dirname(filePath), { recursive: true });
        await fs.promises.writeFile(filePath, newContent, 'utf8');
        const added = newContent ? newContent.split('\n').length : 0;
        const removed = prevContent ? prevContent.split('\n').length : 0;
        return { success: true, path: filePath, existedBefore, added, removed, beforeContent: prevContent, afterContent: newContent };
      }

      case 'edit_file': {
        const filePath = resolveReadablePath(String(args.path || ''), artifactDir);
        const original = await fs.promises.readFile(filePath, 'utf8');
        const target = String(args.target ?? '');
        const replacement = String(args.replacement ?? '');
        const hasCrlf = original.includes('\r\n');
        let updated: string | null = null;
        if (target && original.includes(target)) {
          const occurrences = original.split(target).length - 1;
          if (occurrences > 1) {
            return {
              success: false,
              error: `Target text appears ${occurrences} times. Provide more surrounding context or startLine/endLine.`
            };
          }
          updated = original.replace(target, replacement);
        } else if (target) {
          const normOrig = original.replace(/\r\n/g, '\n');
          const normTarget = target.replace(/\r\n/g, '\n');
          const normRepl = replacement.replace(/\r\n/g, '\n');
          if (normOrig.includes(normTarget)) {
            const occurrences = normOrig.split(normTarget).length - 1;
            if (occurrences === 1) {
              const normUpdated = normOrig.replace(normTarget, normRepl);
              updated = hasCrlf ? normUpdated.replace(/\n/g, '\r\n') : normUpdated;
            }
          }
        }
        if (updated === null && args.startLine !== undefined) {
          const eol = hasCrlf ? '\r\n' : '\n';
          const lines = original.split(/\r?\n/);
          const s = Math.max(1, Number(args.startLine));
          const e = Math.max(s, Math.min(lines.length, Number(args.endLine || s)));
          const replLines = replacement.split(/\r?\n/);
          lines.splice(s - 1, e - s + 1, ...replLines);
          updated = lines.join(eol);
        }
        if (updated === null) {
          return { success: false, error: 'Target text not found in file.' };
        }
        await fs.promises.writeFile(filePath, updated, 'utf8');
        const added = replacement.split('\n').length;
        const removed = target.split('\n').length;
        return { success: true, path: filePath, added, removed, beforeContent: original, afterContent: updated };
      }

      case 'list_dir': {
        const dirPath = resolveWorkspacePath(String(args.path || '.'));
        const entries = await fs.promises.readdir(dirPath, { withFileTypes: true });
        const items = entries
          .filter((e) => !e.name.startsWith('.git') && e.name !== 'node_modules')
          .slice(0, 100)
          .map((e) => ({ name: e.name, type: e.isDirectory() ? 'dir' : 'file' }));
        return { path: dirPath, items };
      }

      case 'grep_search': {
        const baseDir = resolveWorkspacePath(String(args.path || '.'));
        const pattern = String(args.pattern || '');
        let regex: RegExp;
        try {
          regex = new RegExp(pattern, 'i');
        } catch {
          regex = new RegExp(pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
        }
        const matches: Array<{ file: string; line: number; text: string }> = [];

        const walk = async (dir: string): Promise<void> => {
          if (matches.length >= 50) return;
          const entries = await fs.promises.readdir(dir, { withFileTypes: true });
          for (const e of entries) {
            if (matches.length >= 50) break;
            if (e.name.startsWith('.git') || e.name === 'node_modules' || e.name === 'out' || e.name === 'dist') continue;
            const full = path.join(dir, e.name);
            if (e.isDirectory()) {
              await walk(full);
            } else if (e.isFile()) {
              const stat = await fs.promises.stat(full);
              if (stat.size > 500_000) continue;
              const raw = await fs.promises.readFile(full, 'utf8');
              const lines = raw.split('\n');
              for (let i = 0; i < lines.length && matches.length < 50; i++) {
                if (regex.test(lines[i])) {
                  matches.push({
                    file: path.relative(root, full).replace(/\\/g, '/'),
                    line: i + 1,
                    text: lines[i].trim().slice(0, 160)
                  });
                }
              }
            }
          }
        };

        await walk(baseDir);
        return { pattern, count: matches.length, matches };
      }

      case 'run_command': {
        const command = String(args.command || '');
        const description = String(args.description || '').trim();
        const isBackground = Boolean(args.isBackground);
        const label = description || command.slice(0, 64) || 'Run command';
        const taskId = `task-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const startedAt = Date.now();
        let stdout = '';
        let stderr = '';
        let stoppedByUser = false;
        let lastEmit = 0;

        const emitTask = (status: BackgroundTaskSnapshot['status'], force = false, finishedAt?: number) => {
          const now = Date.now();
          if (!force && status === 'running' && now - lastEmit < 250) return;
          lastEmit = now;
          policy?.onTaskUpdate?.({
            id: taskId,
            kind: 'command',
            label,
            command,
            status,
            stdout: stdout.slice(-8000),
            stderr: stderr.slice(-4000),
            startedAt,
            ...(finishedAt !== undefined ? { finishedAt } : {}),
          });
        };

        emitTask('running', true);

        const child = spawn(command, { cwd: root, shell: true, windowsHide: true });
        let settled = false;

        const completion = new Promise<Record<string, unknown>>((resolve, reject) => {
          const maxMs = isBackground ? 10 * 60 * 1000 : 30 * 1000;
          const timer = setTimeout(() => {
            terminateChildTree(child);
            if (!settled) {
              settled = true;
              emitTask('failed', true, Date.now());
              activeTaskControllers.delete(taskId);
              resolve({
                taskId,
                label,
                command,
                stdout: stdout.slice(0, 8000),
                stderr: (stderr + '\n[Timed out]').slice(0, 4000),
                exitCode: -1,
                error: `Command timed out after ${Math.round(maxMs / 1000)}s.`,
              });
            }
          }, maxMs);

          const cleanup = () => {
            clearTimeout(timer);
            activeTaskControllers.delete(taskId);
            if (signal && !isBackground) {
              signal.removeEventListener('abort', onAbort);
            }
          };

          const onAbort = () => {
            stoppedByUser = true;
            terminateChildTree(child);
            cleanup();
            if (!settled) {
              settled = true;
              emitTask('stopped', true, Date.now());
              const abortErr = new Error('Aborted');
              abortErr.name = 'AbortError';
              reject(abortErr);
            }
          };

          if (signal && !isBackground) {
            signal.addEventListener('abort', onAbort, { once: true });
          }

          activeTaskControllers.set(taskId, () => {
            stoppedByUser = true;
            terminateChildTree(child);
          });

          child.stdout?.on('data', (chunk: Buffer) => {
            if (stdout.length < 32768) stdout += chunk.toString('utf8');
            emitTask('running');
          });
          child.stderr?.on('data', (chunk: Buffer) => {
            if (stderr.length < 16384) stderr += chunk.toString('utf8');
            emitTask('running');
          });

          child.on('error', (err) => {
            cleanup();
            stderr += (stderr ? '\n' : '') + err.message;
            if (!settled) {
              settled = true;
              emitTask('failed', true, Date.now());
              resolve({
                taskId,
                label,
                command,
                stdout: stdout.slice(0, 8000),
                stderr: stderr.slice(0, 4000),
                exitCode: -1,
                error: err.message,
              });
            }
          });

          child.on('close', (code) => {
            cleanup();
            const status: BackgroundTaskSnapshot['status'] = stoppedByUser
              ? 'stopped'
              : code === 0
                ? 'completed'
                : 'failed';
            emitTask(status, true, Date.now());
            if (!settled) {
              settled = true;
              resolve({
                taskId,
                label,
                command,
                stdout: stdout.slice(0, 8000),
                stderr: stderr.slice(0, 4000),
                exitCode: code ?? -1,
                ...(stoppedByUser
                  ? { stopped: true, error: 'Command stopped by user.' }
                  : code !== 0
                    ? { error: `Command exited with code ${code}` }
                    : {}),
              });
            }
          });
        });

        if (isBackground) {
          completion.catch(() => {});
          return {
            taskId,
            status: 'running',
            label,
            command,
            isBackground: true,
            message: 'Command started in background. User can monitor or stop it from Background Tasks.',
          };
        }

        return await completion;
      }

      case 'browser_fetch': {
        const url = String(args.url || '');
        const ruleLines = String(policy?.browserActuationRules || '')
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean);
        const browserDenied = ruleLines
          .filter((l) => l.startsWith('!') || /^deny:/i.test(l))
          .map((l) => l.replace(/^!|^deny:/i, '').trim())
          .filter(Boolean);
        const browserAllowed = ruleLines
          .filter((l) => !l.startsWith('!') && !/^deny:/i.test(l))
          .map((l) => l.replace(/^allow:/i, '').trim())
          .filter(Boolean);
        const denied = [...(policy?.networkDeniedDomains || []), ...browserDenied];
        if (denied.some((pat) => matchesDomainPattern(url, pat))) {
          return { success: false, error: `Blocked by Network / Browser Access Rules (denied): ${url}` };
        }
        const netAllowed = policy?.networkAllowedDomains || ['*'];
        if (netAllowed.length > 0 && !netAllowed.includes('*') && !netAllowed.some((pat) => matchesDomainPattern(url, pat))) {
          return { success: false, error: `Blocked by Network Access Rules (not in allowlist): ${url}` };
        }
        if (browserAllowed.length > 0 && !browserAllowed.includes('*') && !browserAllowed.some((pat) => matchesDomainPattern(url, pat))) {
          return { success: false, error: `Blocked by Browser Actuation Rules (not in allowlist): ${url}` };
        }
        if (args.openInEditor) {
          const jsPolicy = policy?.browserJsExecutionPolicy || 'Request Review';
          if (jsPolicy === 'Deny') {
            return { success: false, error: 'Opening built-in browser blocked by Browser JS execution policy (Deny).' };
          }
          if (jsPolicy === 'Request Review') {
            const openChoice = await vscode.window.showWarningMessage(
              `RiDa Code Browser: Open ${url} in editor browser?`,
              { modal: true },
              'Allow',
              'Deny'
            );
            if (openChoice !== 'Allow') {
              return { success: false, error: `Browser actuation denied for: ${url}` };
            }
          }
          await vscode.commands.executeCommand('simpleBrowser.show', url);
        }
        const res = await fetch(url, { headers: { 'User-Agent': 'RidaCode-VSCode/0.1' }, signal });
        const html = await res.text();
        const text = html
          .replace(/<script[\s\S]*?<\/script>/gi, ' ')
          .replace(/<style[\s\S]*?<\/style>/gi, ' ')
          .replace(/<[^>]+>/g, ' ')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 15000);
        return { url, status: res.status, text };
      }

      case 'generate_image': {
        if (!apiKey) {
          return { success: false, error: 'Gemini API Key is required for image generation.' };
        }
        const aspectRatio = typeof args.aspectRatio === 'string' ? args.aspectRatio.trim() : '';
        const imgPrompt = aspectRatio ? `${String(args.prompt || '')}\n[Aspect ratio: ${aspectRatio}]` : String(args.prompt || '');
        const refImgInput = typeof args.referenceImagePath === 'string' ? args.referenceImagePath.trim() : '';
        const customOut = typeof args.outputPath === 'string' ? args.outputPath.trim() : '';
        const defaultName = `generated_${Date.now()}.png`;
        const outPath = !customOut && artifactDir
          ? path.join(artifactDir, defaultName)
          : resolveWorkspacePath(customOut || defaultName);

        const partsOut: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }> = [];
        if (refImgInput) {
          const refPath = resolveReadablePath(refImgInput, artifactDir);
          if (fs.existsSync(refPath)) {
            const ext = path.extname(refPath).toLowerCase();
            const mimeMap: Record<string, string> = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' };
            const refMime = mimeMap[ext] || 'image/png';
            const refBuf = await fs.promises.readFile(refPath);
            partsOut.push({ inlineData: { mimeType: refMime, data: refBuf.toString('base64') } });
          }
        }
        partsOut.push({ text: imgPrompt });

        let imageModel = 'gemini-2.5-flash-image';
        try {
          const listRes = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models?pageSize=100&key=${encodeURIComponent(apiKey)}`,
            { signal }
          );
          if (listRes.ok) {
            const listData = (await listRes.json()) as {
              models?: Array<{ name: string; supportedGenerationMethods?: string[] }>;
            };
            const candidates = (listData.models || []).filter(
              (m) =>
                m.supportedGenerationMethods?.includes('generateContent') &&
                /(image|nano-banana)/i.test(m.name)
            );
            if (candidates.length > 0) {
              imageModel = candidates[candidates.length - 1].name.replace(/^models\//, '');
            }
          }
        } catch {
          // Fallback to default imageModel
        }

        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(imageModel)}:generateContent?key=${encodeURIComponent(apiKey)}`;
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal,
          body: JSON.stringify({
            contents: [{ role: 'user', parts: partsOut }],
            generationConfig: { responseModalities: ['TEXT', 'IMAGE'] }
          })
        });
        if (!res.ok) {
          return { success: false, error: `Image API ${res.status}: ${await res.text()}` };
        }
        const data = (await res.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ inlineData?: { mimeType: string; data: string } }> } }>;
        };
        const imgPart = data.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data);
        if (!imgPart?.inlineData) {
          return { success: false, error: 'No image returned by Gemini API.' };
        }
        await fs.promises.mkdir(path.dirname(outPath), { recursive: true });
        await fs.promises.writeFile(outPath, Buffer.from(imgPart.inlineData.data, 'base64'));
        return {
          success: true,
          path: outPath,
          imageDataUrl: `data:${imgPart.inlineData.mimeType};base64,${imgPart.inlineData.data}`
        };
      }

      case 'generate_pdf': {
        const customOut = typeof args.outputPath === 'string' ? args.outputPath.trim() : '';
        const rawName = path.basename(String(args.filename || customOut || `report_${Date.now()}.pdf`));
        const safeName = rawName.toLowerCase().endsWith('.pdf') ? rawName : `${rawName}.pdf`;
        const outPath = !customOut && artifactDir
          ? path.join(artifactDir, safeName)
          : resolveWorkspacePath(customOut || safeName);
        const title = String(args.title || safeName.replace(/\.pdf$/i, '')).trim();
        const bodyContent = String(args.content || '');
        const pdfBuf = buildSimplePdf(title, bodyContent);
        await fs.promises.mkdir(path.dirname(outPath), { recursive: true });
        await fs.promises.writeFile(outPath, pdfBuf);
        const plain = bodyContent.replace(/[#`*_>]/g, '').replace(/\s+/g, ' ').trim();
        return {
          success: true,
          path: outPath,
          filename: path.basename(outPath),
          title,
          summary: plain.length > 160 ? plain.slice(0, 157) + '...' : plain,
          isPdf: true
        };
      }

      case 'generate_office': {
        const fmt = String(args.format || 'docx').toLowerCase().replace(/^\./, '');
        if (fmt !== 'docx' && fmt !== 'xlsx' && fmt !== 'pptx') {
          return { success: false, error: `Unsupported format "${fmt}". Use docx, xlsx, or pptx.` };
        }
        const customOut = typeof args.outputPath === 'string' ? args.outputPath.trim() : '';
        const rawName = path.basename(String(args.filename || customOut || `document_${Date.now()}.${fmt}`));
        const safeName = rawName.toLowerCase().endsWith(`.${fmt}`) ? rawName : `${rawName}.${fmt}`;
        const outPath = !customOut && artifactDir
          ? path.join(artifactDir, safeName)
          : resolveWorkspacePath(customOut || safeName);
        const title = String(args.title || safeName.replace(/\.[^.]+$/, '')).trim();
        const bodyContent = String(args.content || '');
        const buf = fmt === 'xlsx'
          ? buildXlsxBuffer(title, bodyContent)
          : fmt === 'pptx'
            ? buildPptxBuffer(title, bodyContent)
            : buildDocxBuffer(title, bodyContent);
        await fs.promises.mkdir(path.dirname(outPath), { recursive: true });
        await fs.promises.writeFile(outPath, buf);
        const plain = bodyContent.replace(/[#`*_>]/g, '').replace(/\s+/g, ' ').trim();
        return {
          success: true,
          path: outPath,
          filename: path.basename(outPath),
          title,
          summary: plain.length > 160 ? plain.slice(0, 157) + '...' : plain,
          format: fmt,
          isOffice: true
        };
      }

      case 'write_artifact': {
        if (!artifactDir) {
          return { success: false, error: 'Artifact directory unavailable.' };
        }
        const safeName = path.basename(String(args.filename || 'artifact.md'));
        const outPath = path.join(artifactDir, safeName);
        const rawContent = String(args.content ?? '');
        const title = String(args.title || '').trim() ||
          safeName.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
        const plainSummary = rawContent.replace(/^#+\s*/gm, '').replace(/[`*_>#]/g, '').replace(/\s+/g, ' ').trim();
        const summary = String(args.summary || '').trim() ||
          (plainSummary.length > 180 ? plainSummary.slice(0, 177) + '...' : plainSummary);
        await fs.promises.mkdir(artifactDir, { recursive: true });
        await fs.promises.writeFile(outPath, rawContent, 'utf8');
        return { success: true, path: outPath, filename: safeName, title, summary, isArtifact: true };
      }

      case 'list_artifacts': {
        if (!artifactDir || !fs.existsSync(artifactDir)) {
          return { artifacts: [] };
        }
        const entries = await fs.promises.readdir(artifactDir, { withFileTypes: true });
        return {
          artifacts: entries
            .filter((e) => e.isFile())
            .map((e) => ({ filename: e.name, path: path.join(artifactDir, e.name) }))
        };
      }

      case 'update_steps': {
        const steps = Array.isArray(args.steps) ? args.steps : [];
        return { success: true, steps };
      }

      case 'call_mcp_tool': {
        return callMcpToolStdio(
          String(args.serverName || ''),
          String(args.toolName || ''),
          (args.arguments as Record<string, unknown>) || {}
        );
      }

      case 'invoke_subagent': {
        if (!apiKey) {
          return { error: 'Gemini API Key is required to invoke a subagent.' };
        }
        const role = String(args.role || 'Assistant');
        const subPrompt = String(args.prompt || '');
        const taskId = `sub-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const startedAt = Date.now();
        const subAbort = new AbortController();
        let stoppedByUser = false;
        const onParentAbort = () => subAbort.abort();
        signal?.addEventListener('abort', onParentAbort, { once: true });
        activeTaskControllers.set(taskId, () => {
          stoppedByUser = true;
          subAbort.abort();
        });
        policy?.onTaskUpdate?.({
          id: taskId,
          kind: 'subagent',
          label: role,
          command: subPrompt.slice(0, 120),
          status: 'running',
          stdout: '',
          stderr: '',
          startedAt,
        });
        try {
          const subModel = vscode.workspace.getConfiguration('ridaCode').get<string>('model', 'gemini-2.5-flash');
          const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(subModel)}:generateContent?key=${encodeURIComponent(apiKey)}`;
          const res = await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: subAbort.signal,
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: `You are a focused subagent: ${role}. Be concise and accurate.` }] },
              contents: [{ role: 'user', parts: [{ text: subPrompt }] }],
              generationConfig: { temperature: 0.2 }
            })
          });
          if (!res.ok) {
            const errTxt = await res.text();
            policy?.onTaskUpdate?.({
              id: taskId,
              kind: 'subagent',
              label: role,
              command: subPrompt.slice(0, 120),
              status: 'failed',
              stdout: '',
              stderr: `Subagent API ${res.status}: ${errTxt}`,
              startedAt,
              finishedAt: Date.now(),
            });
            return { error: `Subagent API ${res.status}: ${errTxt}` };
          }
          const data = (await res.json()) as {
            candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
          };
          const reply = data.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('\n').trim() || '';
          policy?.onTaskUpdate?.({
            id: taskId,
            kind: 'subagent',
            label: role,
            command: subPrompt.slice(0, 120),
            status: 'completed',
            stdout: reply.slice(0, 8000),
            stderr: '',
            startedAt,
            finishedAt: Date.now(),
          });
          return { role, reply };
        } catch (err) {
          if (signal?.aborted) {
            policy?.onTaskUpdate?.({
              id: taskId,
              kind: 'subagent',
              label: role,
              command: subPrompt.slice(0, 120),
              status: 'stopped',
              stdout: '',
              stderr: 'Stopped by user.',
              startedAt,
              finishedAt: Date.now(),
            });
            throw err;
          }
          const errMsg = stoppedByUser ? 'Subagent stopped by user.' : err instanceof Error ? err.message : String(err);
          policy?.onTaskUpdate?.({
            id: taskId,
            kind: 'subagent',
            label: role,
            command: subPrompt.slice(0, 120),
            status: stoppedByUser ? 'stopped' : 'failed',
            stdout: '',
            stderr: errMsg,
            startedAt,
            finishedAt: Date.now(),
          });
          return { error: errMsg };
        } finally {
          activeTaskControllers.delete(taskId);
          signal?.removeEventListener('abort', onParentAbort);
        }
      }

      default:
        return { error: `Unknown tool: ${name}` };
    }
  } catch (err: unknown) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw err;
    }
    const message = err instanceof Error ? err.message : String(err);
    return { error: message };
  }
}
