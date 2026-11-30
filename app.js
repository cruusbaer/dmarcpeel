document.addEventListener('DOMContentLoaded', () => {
  const openFileBtn = document.getElementById('openFileBtn');
  const singleFileInput = document.getElementById('singleFileInput');
  const openDirBtn = document.getElementById('openDirBtn');
  const dirInput = document.getElementById('dirInput');
  const loadingStatus = document.getElementById('loadingStatus');
  const fileInfo = document.getElementById('fileInfo');
  const summarySection = document.getElementById('summarySection');
  const top5Section = document.getElementById('top5Section');
  const top5Tabs = document.getElementById('top5Tabs');
  const top5Body = document.getElementById('top5Body');
  const warningsWrapper = document.getElementById('warningsWrapper');
  const reportersDetails = document.getElementById('reportersDetails');
  const resultTable = document.getElementById('resultTable');
  const tableHeaderRow = document.getElementById('tableHeaderRow');
  const tableBody = document.getElementById('tableBody');
  const detailNav = document.getElementById('detailNav');
  const backToOverviewBtn = document.getElementById('backToOverviewBtn');
  const detailTitle = document.getElementById('detailTitle');
  const rawDetails = document.getElementById('rawDetails');
  const output = document.getElementById('output');

  let directoryCache = {};
  let currentRecords = [];
  let activeTop5Tab = 'failed';
  let parserReady = false;

  function markParserReady(msg) {
    if (parserReady) return;
    parserReady = true;
    openFileBtn.disabled = false;
    openDirBtn.disabled = false;
    if (loadingStatus) {
      loadingStatus.textContent = msg;
      setTimeout(() => loadingStatus.classList.add('hidden'), 1000);
    }
  }

  if (window.__msgreaderReady || window.MsgReader) {
    markParserReady('MSG parser ready.');
  } else {
    window.addEventListener('msgreader:ready', () => markParserReady('MSG parser ready.'), { once: true });
    setTimeout(() => {
      if (!parserReady) {
        markParserReady('MSG parser timeout; fallback extraction active.');
      }
    }, 3000);
  }

  openFileBtn.addEventListener('click', () => singleFileInput.click());
  openDirBtn.addEventListener('click', () => dirInput.click());
  backToOverviewBtn.addEventListener('click', () => renderOverviewTable());

  top5Tabs.addEventListener('click', (e) => {
    const btn = e.target.closest('.top5-tab');
    if (!btn) return;
    activeTop5Tab = btn.dataset.tab;
    top5Tabs.querySelectorAll('.top5-tab').forEach(b => b.classList.toggle('active', b === btn));
    renderTop5Table(currentRecords);
  });

  function getText(parent, tagName, fallback = '–') {
    if (!parent) return fallback;
    const el = parent.getElementsByTagName(tagName)[0];
    return el && el.textContent ? el.textContent.trim() : fallback;
  }

  function createBadge(value) {
    if (!value) value = 'none';
    const val = value.toLowerCase();
    let cls = 'neutral';
    if (val === 'pass') cls = 'pass';
    else if (val === 'fail' || val === 'reject' || val === 'quarantine') cls = 'fail';
    return `<span class="badge ${cls}">${value}</span>`;
  }

  function getPercentBadgeClass(pct) {
    if (pct >= 100) return 'pass';
    if (pct >= 90) return 'warn';
    return 'fail';
  }

  function formatUnixDate(unixStr) {
    const ts = parseInt(unixStr, 10);
    if (isNaN(ts)) return '–';
    return new Date(ts * 1000).toISOString().slice(0, 16).replace('T', ' ') + ' UTC';
  }

  function compareIPs(ipA, ipB) {
    const parseIPv4 = (ip) => {
      if (!ip.includes('.')) return null;
      const parts = ip.split('.').map(Number);
      if (parts.length === 4 && parts.every(p => !isNaN(p))) return parts;
      return null;
    };
    const v4A = parseIPv4(ipA);
    const v4B = parseIPv4(ipB);
    if (v4A && v4B) {
      for (let i = 0; i < 4; i++) {
        if (v4A[i] !== v4B[i]) return v4A[i] - v4B[i];
      }
      return 0;
    }
    return ipA.localeCompare(ipB);
  }

  function parseRecordNode(record) {
    const row = record.getElementsByTagName('row')[0];
    const identifiers = record.getElementsByTagName('identifiers')[0];
    const authResults = record.getElementsByTagName('auth_results')[0];
    const policyEval = row ? row.getElementsByTagName('policy_evaluated')[0] : null;

    const sourceIp = getText(row, 'source_ip');
    const count = parseInt(getText(row, 'count', '0'), 10);
    const disposition = getText(policyEval, 'disposition', 'none').toLowerCase();

    const spfAligned = getText(policyEval, 'spf', 'fail').toLowerCase();
    const dkimAligned = getText(policyEval, 'dkim', 'fail').toLowerCase();
    const dmarcPassed = (dkimAligned === 'pass' || spfAligned === 'pass') ? 'pass' : 'fail';

    const headerFrom = getText(identifiers, 'header_from');

    const spfNode = authResults ? authResults.getElementsByTagName('spf')[0] : null;
    const rawSpfResult = getText(spfNode, 'result', 'none').toLowerCase();

    const dkimNodes = authResults ? Array.from(authResults.getElementsByTagName('dkim')) : [];
    let rawDkimResult = 'none';
    if (dkimNodes.length > 0) {
      const results = dkimNodes.map(n => getText(n, 'result', 'none').toLowerCase());
      rawDkimResult = results.includes('pass') ? 'pass' : results[0];
    }

    return {
      sourceIp,
      count,
      headerFrom,
      disposition,
      dmarcPassed,
      rawSpfResult,
      spfAligned,
      rawDkimResult,
      dkimAligned
    };
  }

  function aggregateRecords(records) {
    const map = new Map();

    records.forEach(rec => {
      const key = [
        rec.sourceIp,
        rec.headerFrom,
        rec.disposition,
        rec.dmarcPassed,
        rec.rawSpfResult,
        rec.spfAligned,
        rec.rawDkimResult,
        rec.dkimAligned
      ].join('|');

      if (map.has(key)) {
        map.get(key).count += rec.count;
      } else {
        map.set(key, { ...rec });
      }
    });

    return Array.from(map.values());
  }

  function computeMetrics(records) {
    let total = 0;
    let dmarcPass = 0;
    let spfAuthPass = 0;
    let spfAlignPass = 0;
    let dkimAuthPass = 0;
    let dkimAlignPass = 0;
    let dispNone = 0;
    let dispQuarantine = 0;
    let dispReject = 0;

    records.forEach(r => {
      const c = r.count || 0;
      total += c;
      if (r.dmarcPassed === 'pass') dmarcPass += c;
      if (r.rawSpfResult === 'pass') spfAuthPass += c;
      if (r.spfAligned === 'pass') spfAlignPass += c;
      if (r.rawDkimResult === 'pass') dkimAuthPass += c;
      if (r.dkimAligned === 'pass') dkimAlignPass += c;

      if (r.disposition === 'reject') dispReject += c;
      else if (r.disposition === 'quarantine') dispQuarantine += c;
      else dispNone += c;
    });

    const pct = (part) => (total > 0 ? ((part / total) * 100).toFixed(1) : '0.0');

    return {
      total,
      dmarcPct: parseFloat(pct(dmarcPass)),
      spfAuthPct: parseFloat(pct(spfAuthPass)),
      spfAlignPct: parseFloat(pct(spfAlignPass)),
      dkimAuthPct: parseFloat(pct(dkimAuthPass)),
      dkimAlignPct: parseFloat(pct(dkimAlignPass)),
      dispText: `none ${pct(dispNone)}% · q ${pct(dispQuarantine)}% · r ${pct(dispReject)}%`
    };
  }

  function renderTop5Table(records) {
    const grouped = new Map();

    records.forEach(r => {
      const key = `${r.sourceIp}|${r.headerFrom}`;
      if (!grouped.has(key)) {
        grouped.set(key, {
          sourceIp: r.sourceIp,
          headerFrom: r.headerFrom,
          messages: 0,
          passed: 0,
          failed: 0,
          spfAuthFail: 0,
          spfAlignFail: 0,
          dkimAuthFail: 0,
          dkimAlignFail: 0
        });
      }
      const g = grouped.get(key);
      const c = r.count || 0;
      g.messages += c;
      if (r.dmarcPassed === 'pass') g.passed += c;
      else g.failed += c;

      if (r.rawSpfResult !== 'pass') g.spfAuthFail += c;
      if (r.spfAligned !== 'pass') g.spfAlignFail += c;
      if (r.rawDkimResult !== 'pass') g.dkimAuthFail += c;
      if (r.dkimAligned !== 'pass') g.dkimAlignFail += c;
    });

    const rows = Array.from(grouped.values()).map(g => ({
      ...g,
      passPct: g.messages > 0 ? (g.passed / g.messages) * 100 : 0
    }));

    let filtered = [];
    if (activeTop5Tab === 'low_pct') {
      filtered = rows
        .filter(r => r.messages >= 10 && r.passPct < 100)
        .sort((a, b) => a.passPct - b.passPct || b.failed - a.failed);
    } else if (activeTop5Tab === 'volume') {
      filtered = rows
        .filter(r => r.messages > 0)
        .sort((a, b) => b.messages - a.messages);
    } else {
      const fieldMap = {
        failed: 'failed',
        spf_auth: 'spfAuthFail',
        spf_align: 'spfAlignFail',
        dkim_auth: 'dkimAuthFail',
        dkim_align: 'dkimAlignFail'
      };
      const field = fieldMap[activeTop5Tab] || 'failed';
      filtered = rows
        .filter(r => r[field] > 0)
        .sort((a, b) => b[field] - a[field] || a.passPct - b.passPct);
    }

    const top5 = filtered.slice(0, 5);
    top5Body.innerHTML = '';

    if (top5.length === 0) {
      top5Body.innerHTML = `<tr><td colspan="6" style="color:#64748b;">No matching records for this tab.</td></tr>`;
      return;
    }

    top5.forEach(item => {
      const badgeCls = getPercentBadgeClass(item.passPct);
      const spfAlignOk = item.messages > 0 ? (((item.messages - item.spfAlignFail) / item.messages) * 100).toFixed(0) : '0';
      const dkimAlignOk = item.messages > 0 ? (((item.messages - item.dkimAlignFail) / item.messages) * 100).toFixed(0) : '0';

      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td class="mono"><strong>${item.sourceIp}</strong></td>
        <td class="mono">${item.headerFrom}</td>
        <td><strong>${item.messages}</strong></td>
        <td>${item.failed}</td>
        <td><span class="badge ${badgeCls}">${item.passPct.toFixed(1)}%</span></td>
        <td class="mono">SPF ${spfAlignOk}% / DKIM ${dkimAlignOk}%</td>
      `;
      top5Body.appendChild(tr);
    });
  }

  function looksLikeDmarcXml(str) {
    return typeof str === 'string' && (str.includes('<feedback') || str.includes('<?xml'));
  }

  function findSignatureOffsets(u8, b0, b1, b2 = null, b3 = null) {
    const offsets = [];
    for (let i = 0; i < u8.length - 4; i++) {
      if (u8[i] === b0 && u8[i + 1] === b1) {
        if (b2 === null || (u8[i + 2] === b2 && (b3 === null || u8[i + 3] === b3))) {
          offsets.push(i);
        }
      }
    }
    return offsets;
  }

  function inflateGzipWithTrimFallback(u8) {
    if (typeof window.pako === 'undefined') {
      return { ok: false, error: 'pako not loaded' };
    }
    try {
      const inflated = window.pako.inflate(u8, { to: 'string' });
      if (looksLikeDmarcXml(inflated)) {
        return { ok: true, xml: inflated };
      }
      return { ok: false, error: 'GZIP inflated without DMARC XML' };
    } catch (directErr) {
      for (let len = u8.length - 512; len > 128; len -= 512) {
        try {
          const inflated = window.pako.inflate(u8.slice(0, len), { to: 'string' });
          if (looksLikeDmarcXml(inflated)) {
            return { ok: true, xml: inflated };
          }
        } catch (_) {}
      }
      return { ok: false, error: directErr && directErr.message ? directErr.message : 'GZIP inflate error' };
    }
  }

  async function extractXmlFromBytes(bytes) {
    const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || 0);
    const meta = {
      size: u8.length,
      gzOffsets: findSignatureOffsets(u8, 0x1f, 0x8b),
      zipOffsets: findSignatureOffsets(u8, 0x50, 0x4b, 0x03, 0x04),
      gzErr: null,
      zipErr: null
    };

    if (!u8.length) {
      return { ok: false, reason: 'Empty payload', meta };
    }

    const rawText = new TextDecoder('utf-8', { fatal: false }).decode(u8);
    const xmlMatch = rawText.match(/<\?xml[\s\S]*<\/feedback>/i) || rawText.match(/<feedback[\s\S]*<\/feedback>/i);
    if (xmlMatch && looksLikeDmarcXml(xmlMatch[0])) {
      return { ok: true, xml: xmlMatch[0], meta };
    }

    if (u8.length >= 2 && u8[0] === 0x1f && u8[1] === 0x8b) {
      const topGz = inflateGzipWithTrimFallback(u8);
      if (topGz.ok) return { ok: true, xml: topGz.xml, meta };
      meta.gzErr = `top: ${topGz.error}`;
    }

    if (u8.length >= 4 && u8[0] === 0x50 && u8[1] === 0x4b && u8[2] === 0x03 && u8[3] === 0x04 && typeof window.JSZip !== 'undefined') {
      try {
        const zip = await window.JSZip.loadAsync(u8);
        const xmlName = Object.keys(zip.files).find(n => n.toLowerCase().endsWith('.xml'));
        if (xmlName) {
          const txt = await zip.files[xmlName].async('string');
          if (looksLikeDmarcXml(txt)) return { ok: true, xml: txt, meta };
        }
      } catch (e) {
        meta.zipErr = `top: ${e.message}`;
      }
    }

    for (const offset of meta.gzOffsets) {
      const gzRes = inflateGzipWithTrimFallback(u8.slice(offset));
      if (gzRes.ok) {
        return { ok: true, xml: gzRes.xml, meta };
      }
      meta.gzErr = `offset ${offset}: ${gzRes.error}`;
    }

    if (typeof window.JSZip !== 'undefined') {
      for (const offset of meta.zipOffsets) {
        try {
          const zip = await window.JSZip.loadAsync(u8.slice(offset));
          const xmlName = Object.keys(zip.files).find(n => n.toLowerCase().endsWith('.xml'));
          if (xmlName) {
            const txt = await zip.files[xmlName].async('string');
            if (looksLikeDmarcXml(txt)) return { ok: true, xml: txt, meta };
          }
        } catch (e) {
          meta.zipErr = `offset ${offset}: ${e.message}`;
        }
      }
    }

    return { ok: false, reason: 'No valid DMARC XML extracted', meta };
  }

  function resolveMsgReaderCtor() {
    const candidates = [window.MsgReader, window.MSGReader, window.msgreader];
    for (const cand of candidates) {
      if (typeof cand === 'function') return cand;
      if (cand && typeof cand.default === 'function') return cand.default;
    }
    return null;
  }

  function tryMsgReaderFallback(arrayBuffer) {
    const MsgReaderCtor = resolveMsgReaderCtor();
    if (!MsgReaderCtor) {
      return { ok: false, msgSummary: 'MsgReader not available' };
    }

    try {
      const reader = new MsgReaderCtor(arrayBuffer);
      const data = reader.getFileData();
      const atts = (data && data.attachments) || [];
      if (!atts.length) {
        return { ok: false, msgSummary: 'MsgReader: 0 attachments' };
      }

      const candidates = [];
      for (const att of atts) {
        const info = reader.getAttachment(att);
        const content = (info && info.content) || att.content;
        const attName = att.fileName || att.name || '(unnamed)';
        const len = content ? content.length : 0;
        candidates.push({ attName, len, content });
      }
      return { ok: true, candidates, msgSummary: `MsgReader: ${atts.length} attachment(s)` };
    } catch (err) {
      return { ok: false, msgSummary: `MsgReader error: ${err.message}` };
    }
  }

  function formatDiagMessage(reason, meta, extraNote = '') {
    const parts = [
      reason,
      `size=${meta.size}B`,
      `gzOffsets=[${meta.gzOffsets.join(',')}]`,
      `zipOffsets=[${meta.zipOffsets.join(',')}]`
    ];
    if (meta.gzErr) parts.push(`gzErr=(${meta.gzErr})`);
    if (meta.zipErr) parts.push(`zipErr=(${meta.zipErr})`);
    if (extraNote) parts.push(extraNote);
    return parts.join(' | ');
  }

  async function parseMsgFile(arrayBuffer) {
    const u8 = new Uint8Array(arrayBuffer);
    const direct = await extractXmlFromBytes(u8);
    if (direct.ok) {
      return direct.xml;
    }

    const msgRes = tryMsgReaderFallback(arrayBuffer);
    if (msgRes.ok && msgRes.candidates) {
      const attNotes = [];
      for (const cand of msgRes.candidates) {
        if (!cand.content || !cand.content.length) {
          attNotes.push(`"${cand.attName}" (0B)`);
          continue;
        }
        const extracted = await extractXmlFromBytes(cand.content);
        if (extracted.ok) {
          return extracted.xml;
        }
        attNotes.push(`"${cand.attName}" (${cand.len}B: ${extracted.reason})`);
      }
      throw new Error(formatDiagMessage(
        direct.reason,
        direct.meta,
        `${msgRes.msgSummary} [${attNotes.join(', ')}]`
      ));
    }

    throw new Error(formatDiagMessage(direct.reason, direct.meta, msgRes.msgSummary));
  }

  async function extractXmlFromFile(file) {
    const filename = file.name.toLowerCase();
    const arrayBuffer = await file.arrayBuffer();
    const uint8Array = new Uint8Array(arrayBuffer);

    if (filename.endsWith('.msg')) {
      return await parseMsgFile(arrayBuffer);
    }

    if (filename.endsWith('.eml')) {
      const emlText = new TextDecoder().decode(arrayBuffer);
      const xmlMatch = emlText.match(/<\?xml[\s\S]*<\/feedback>/i) || emlText.match(/<feedback[\s\S]*<\/feedback>/i);
      if (xmlMatch) return xmlMatch[0];
      throw new Error(`Could not extract XML from EML attachment | size=${uint8Array.length}B`);
    }

    const res = await extractXmlFromBytes(uint8Array);
    if (res.ok) return res.xml;
    throw new Error(formatDiagMessage(res.reason, res.meta));
  }

  function renderDetailTable(records, orgName, domain, showBackNav = true) {
    if (showBackNav) {
      detailNav.classList.remove('hidden');
      detailTitle.textContent = `Details for: ${orgName} (${domain || 'Domain'})`;
    } else {
      detailNav.classList.add('hidden');
    }

    const aggregated = aggregateRecords(records);
    const sortedRecords = [...aggregated].sort((a, b) => compareIPs(a.sourceIp, b.sourceIp));

    tableHeaderRow.innerHTML = `
      <th>Source IP</th>
      <th>Count</th>
      <th>Header From</th>
      <th>Disposition</th>
      <th>DMARC</th>
      <th>SPF</th>
      <th>SPF Alignment</th>
      <th>DKIM</th>
      <th>DKIM Alignment</th>
    `;
    tableBody.innerHTML = '';

    sortedRecords.forEach(rec => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td class="mono"><strong>${rec.sourceIp}</strong></td>
        <td><strong>${rec.count}</strong></td>
        <td class="mono">${rec.headerFrom}</td>
        <td>${createBadge(rec.disposition)}</td>
        <td>${createBadge(rec.dmarcPassed)}</td>
        <td>${createBadge(rec.rawSpfResult)}</td>
        <td>${createBadge(rec.spfAligned)}</td>
        <td>${createBadge(rec.rawDkimResult)}</td>
        <td>${createBadge(rec.dkimAligned)}</td>
      `;
      tableBody.appendChild(tr);
    });
  }

  singleFileInput.addEventListener('change', async (event) => {
    const file = event.target.files[0];
    if (!file) return;

    warningsWrapper.classList.add('hidden');
    top5Section.classList.add('hidden');

    try {
      fileInfo.textContent = `Processing file: ${file.name}...`;
      const rawXmlText = await extractXmlFromFile(file);

      output.textContent = rawXmlText;
      rawDetails.classList.remove('hidden');

      const parser = new DOMParser();
      const xmlDoc = parser.parseFromString(rawXmlText, 'application/xml');
      if (xmlDoc.getElementsByTagName('parsererror').length > 0) throw new Error('Invalid XML structure');

      const meta = xmlDoc.getElementsByTagName('report_metadata')[0];
      const policy = xmlDoc.getElementsByTagName('policy_published')[0];
      const dateRange = meta ? meta.getElementsByTagName('date_range')[0] : null;

      const orgName = getText(meta, 'org_name');
      const domain = getText(policy, 'domain');
      const beginDate = formatUnixDate(getText(dateRange, 'begin'));
      const endDate = formatUnixDate(getText(dateRange, 'end'));

      const records = Array.from(xmlDoc.getElementsByTagName('record')).map(parseRecordNode);
      currentRecords = records;
      const metrics = computeMetrics(records);

      renderDetailTable(records, orgName, domain, false);
      renderTop5Table(records);
      reportersDetails.classList.remove('hidden');
      reportersDetails.open = true;

      summarySection.innerHTML = `
        <div class="summary-item"><strong>Reporter / Domain</strong><span>${orgName}</span><div class="summary-sub">${domain} · ${metrics.total} msgs</div></div>
        <div class="summary-item"><strong>DMARC Pass</strong><span><span class="badge ${getPercentBadgeClass(metrics.dmarcPct)}">${metrics.dmarcPct.toFixed(1)}%</span></span><div class="summary-sub">${metrics.dispText}</div></div>
        <div class="summary-item"><strong>SPF Auth / Align</strong><span>${metrics.spfAuthPct.toFixed(1)}% / ${metrics.spfAlignPct.toFixed(1)}%</span><div class="summary-sub">auth / aligned</div></div>
        <div class="summary-item"><strong>DKIM Auth / Align</strong><span>${metrics.dkimAuthPct.toFixed(1)}% / ${metrics.dkimAlignPct.toFixed(1)}%</span><div class="summary-sub">${beginDate} – ${endDate}</div></div>
      `;
      summarySection.classList.remove('hidden');
      top5Section.classList.remove('hidden');
      fileInfo.textContent = `Showing report from: ${file.name}`;
    } catch (err) {
      fileInfo.textContent = `Error: ${err.message}`;
    } finally {
      singleFileInput.value = '';
    }
  });

  dirInput.addEventListener('change', async (event) => {
    const files = Array.from(event.target.files).filter(file => {
      const name = file.name.toLowerCase();
      return name.endsWith('.xml') || name.endsWith('.gz') || name.endsWith('.zip') || name.endsWith('.eml') || name.endsWith('.msg');
    });

    if (files.length === 0) {
      fileInfo.textContent = 'No valid DMARC report files found in the selected directory.';
      return;
    }

    rawDetails.classList.add('hidden');
    fileInfo.textContent = `Found ${files.length} files in directory. Processing...`;

    directoryCache = {};
    currentRecords = [];
    let successfulFiles = 0;
    let minTimestamp = Infinity;
    let maxTimestamp = -Infinity;
    const failedFiles = [];

    for (const file of files) {
      try {
        const rawXmlText = await extractXmlFromFile(file);
        const parser = new DOMParser();
        const xmlDoc = parser.parseFromString(rawXmlText, 'application/xml');
        if (xmlDoc.getElementsByTagName('parsererror').length > 0) {
          throw new Error('XML Parser Error: Malformed XML');
        }

        const meta = xmlDoc.getElementsByTagName('report_metadata')[0];
        const policy = xmlDoc.getElementsByTagName('policy_published')[0];
        const dateRange = meta ? meta.getElementsByTagName('date_range')[0] : null;

        const orgName = getText(meta, 'org_name', 'Unknown Reporter');
        const domain = getText(policy, 'domain', '');

        const beginTs = parseInt(getText(dateRange, 'begin', '0'), 10);
        const endTs = parseInt(getText(dateRange, 'end', '0'), 10);
        if (!isNaN(beginTs) && beginTs > 0 && beginTs < minTimestamp) minTimestamp = beginTs;
        if (!isNaN(endTs) && endTs > 0 && endTs > maxTimestamp) maxTimestamp = endTs;

        if (!directoryCache[orgName]) {
          directoryCache[orgName] = { orgName, domain, fileCount: 0, totalMessages: 0, passMessages: 0, records: [] };
        }
        directoryCache[orgName].fileCount++;

        const records = Array.from(xmlDoc.getElementsByTagName('record')).map(parseRecordNode);
        records.forEach(rec => {
          currentRecords.push(rec);
          directoryCache[orgName].totalMessages += rec.count;
          if (rec.dmarcPassed === 'pass') {
            directoryCache[orgName].passMessages += rec.count;
          }
          directoryCache[orgName].records.push(rec);
        });

        successfulFiles++;
      } catch (e) {
        failedFiles.push({ name: file.webkitRelativePath || file.name, error: e.message });
      }
    }

    const metrics = computeMetrics(currentRecords);
    renderOverviewTable();
    renderTop5Table(currentRecords);

    const rangeStr = (minTimestamp !== Infinity && maxTimestamp !== -Infinity)
      ? `${formatUnixDate(minTimestamp)} – ${formatUnixDate(maxTimestamp)}`
      : 'Not available';

    summarySection.innerHTML = `
      <div class="summary-item"><strong>Files / Messages</strong><span>${successfulFiles} ok · ${failedFiles.length} fail</span><div class="summary-sub">${metrics.total} msgs · ${Object.keys(directoryCache).length} reporters</div></div>
      <div class="summary-item"><strong>DMARC Pass</strong><span><span class="badge ${getPercentBadgeClass(metrics.dmarcPct)}">${metrics.dmarcPct.toFixed(1)}%</span></span><div class="summary-sub">${metrics.dispText}</div></div>
      <div class="summary-item"><strong>SPF Auth / Align</strong><span>${metrics.spfAuthPct.toFixed(1)}% / ${metrics.spfAlignPct.toFixed(1)}%</span><div class="summary-sub">auth / aligned</div></div>
      <div class="summary-item"><strong>DKIM Auth / Align</strong><span>${metrics.dkimAuthPct.toFixed(1)}% / ${metrics.dkimAlignPct.toFixed(1)}%</span><div class="summary-sub">${rangeStr}</div></div>
    `;
    summarySection.classList.remove('hidden');

    top5Section.classList.remove('hidden');
    reportersDetails.classList.remove('hidden');
    reportersDetails.open = false;

    if (failedFiles.length > 0) {
      warningsWrapper.className = 'warnings-container';
      warningsWrapper.innerHTML = `
        <details style="margin-top: 0;">
          <summary>${failedFiles.length} file(s) failed to load (Click to inspect details)</summary>
          <div class="warnings-list">
            ${failedFiles.map(f => `<div><strong>${f.name}:</strong> ${f.error}</div>`).join('')}
          </div>
        </details>
      `;
      warningsWrapper.classList.remove('hidden');
    } else {
      warningsWrapper.classList.add('hidden');
    }

    fileInfo.textContent = `Directory analysis complete: ${successfulFiles} loaded, ${failedFiles.length} failed.`;
    dirInput.value = '';
  });

  function renderOverviewTable() {
    detailNav.classList.add('hidden');
    tableHeaderRow.innerHTML = `
      <th>Reporter (Org)</th>
      <th>Reports</th>
      <th>Total Messages</th>
      <th>Volume Share</th>
      <th>DMARC Pass %</th>
    `;
    tableBody.innerHTML = '';

    const totalGlobalMessages = Object.values(directoryCache).reduce((sum, d) => sum + d.totalMessages, 0);

    Object.keys(directoryCache).forEach(org => {
      const data = directoryCache[org];
      const share = totalGlobalMessages > 0 ? ((data.totalMessages / totalGlobalMessages) * 100).toFixed(1) : '0.0';
      const passPercent = data.totalMessages > 0 ? (data.passMessages / data.totalMessages) * 100 : 0;
      const passBadgeClass = getPercentBadgeClass(passPercent);

      const tr = document.createElement('tr');
      tr.className = 'clickable-row';
      tr.innerHTML = `
        <td><strong>${org}</strong></td>
        <td>${data.fileCount}</td>
        <td><strong>${data.totalMessages}</strong></td>
        <td>${share}%</td>
        <td><span class="badge ${passBadgeClass}">${passPercent.toFixed(1)}%</span></td>
      `;

      tr.addEventListener('click', () => {
        renderDetailTable(data.records, data.orgName, data.domain, true);
      });

      tableBody.appendChild(tr);
    });
  }
});
