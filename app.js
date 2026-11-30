document.addEventListener('DOMContentLoaded', () => {
  const openFileBtn = document.getElementById('openFileBtn');
  const singleFileInput = document.getElementById('singleFileInput');
  const openDirBtn = document.getElementById('openDirBtn');
  const dirInput = document.getElementById('dirInput');
  const fileInfo = document.getElementById('fileInfo');
  const summarySection = document.getElementById('summarySection');
  const warningsWrapper = document.getElementById('warningsWrapper');
  const resultTable = document.getElementById('resultTable');
  const tableHeaderRow = document.getElementById('tableHeaderRow');
  const tableBody = document.getElementById('tableBody');
  const detailNav = document.getElementById('detailNav');
  const backToOverviewBtn = document.getElementById('backToOverviewBtn');
  const detailTitle = document.getElementById('detailTitle');
  const rawDetails = document.getElementById('rawDetails');
  const output = document.getElementById('output');

  let directoryCache = {};

  openFileBtn.addEventListener('click', () => singleFileInput.click());
  openDirBtn.addEventListener('click', () => dirInput.click());
  backToOverviewBtn.addEventListener('click', () => renderOverviewTable());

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
    const disposition = getText(policyEval, 'disposition', 'none');

    const spfAligned = getText(policyEval, 'spf', 'fail');
    const dkimAligned = getText(policyEval, 'dkim', 'fail');
    const dmarcPassed = (dkimAligned === 'pass' || spfAligned === 'pass') ? 'pass' : 'fail';

    const headerFrom = getText(identifiers, 'header_from');

    const spfNode = authResults ? authResults.getElementsByTagName('spf')[0] : null;
    const rawSpfResult = getText(spfNode, 'result', 'none');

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
    const candidates = [
      window.MsgReader,
      window.MSGReader,
      window.msgreader
    ];
    for (const cand of candidates) {
      if (typeof cand === 'function') return cand;
      if (cand && typeof cand.default === 'function') return cand.default;
    }
    return null;
  }

  function tryMsgReaderFallback(arrayBuffer) {
    const MsgReaderCtor = resolveMsgReaderCtor();
    if (!MsgReaderCtor) {
      const reason = window.__msgreaderLoadError
        ? 'MsgReader script failed to load (network/blocker)'
        : 'MsgReader global not found on window';
      return { ok: false, msgSummary: reason };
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
      const totalMessages = records.reduce((sum, r) => sum + r.count, 0);

      renderDetailTable(records, orgName, domain, false);

      summarySection.innerHTML = `
        <div class="summary-item"><strong>Reporter</strong><span>${orgName}</span></div>
        <div class="summary-item"><strong>Domain</strong><span>${domain}</span></div>
        <div class="summary-item"><strong>Total Messages</strong><span>${totalMessages}</span></div>
        <div class="summary-item"><strong>Date Range</strong><span>${beginDate} – ${endDate}</span></div>
      `;
      summarySection.classList.remove('hidden');
      resultTable.classList.remove('hidden');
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
    let totalGlobalMessages = 0;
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
          totalGlobalMessages += rec.count;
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

    renderOverviewTable();

    const rangeStr = (minTimestamp !== Infinity && maxTimestamp !== -Infinity)
      ? `${formatUnixDate(minTimestamp)} – ${formatUnixDate(maxTimestamp)}`
      : 'Not available';

    summarySection.innerHTML = `
      <div class="summary-item"><strong>Loaded Files</strong><span>${successfulFiles} (${failedFiles.length} failed / ${files.length} total)</span></div>
      <div class="summary-item"><strong>Total Messages</strong><span>${totalGlobalMessages}</span></div>
      <div class="summary-item"><strong>Unique Reporters</strong><span>${Object.keys(directoryCache).length}</span></div>
      <div class="summary-item"><strong>Date Range</strong><span>${rangeStr}</span></div>
    `;
    summarySection.classList.remove('hidden');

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

    resultTable.classList.remove('hidden');
    fileInfo.textContent = `Directory analysis complete: ${successfulFiles} loaded, ${failedFiles.length} failed. (Click a reporter row to inspect details)`;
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
      const share = totalGlobalMessages > 0 ? ((data.totalMessages / totalGlobalMessages) * 100).toFixed(1) : 0;
      const passPercent = data.totalMessages > 0 ? ((data.passMessages / data.totalMessages) * 100).toFixed(1) : 0;

      const passBadgeClass = passPercent >= 90 ? 'pass' : (passPercent >= 50 ? 'neutral' : 'fail');

      const tr = document.createElement('tr');
      tr.className = 'clickable-row';
      tr.innerHTML = `
        <td><strong>${org}</strong></td>
        <td>${data.fileCount}</td>
        <td><strong>${data.totalMessages}</strong></td>
        <td>${share}%</td>
        <td><span class="badge ${passBadgeClass}">${passPercent}%</span></td>
      `;

      tr.addEventListener('click', () => {
        renderDetailTable(data.records, data.orgName, data.domain, true);
      });

      tableBody.appendChild(tr);
    });
  }
});
