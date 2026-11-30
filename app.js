document.addEventListener('DOMContentLoaded', () => {
  const openDirBtn = document.getElementById('openDirBtn');
  const dirInput = document.getElementById('dirInput');
  const openFileBtn = document.getElementById('openFileBtn');
  const singleFileInput = document.getElementById('singleFileInput');
  const loadingStatus = document.getElementById('loadingStatus');
  const fileInfo = document.getElementById('fileInfo');
  const summarySection = document.getElementById('summarySection');
  const topReportersSection = document.getElementById('topReportersSection');
  const reporterTabs = document.getElementById('reporterTabs');
  const topReportersBody = document.getElementById('topReportersBody');
  const topSendersSection = document.getElementById('topSendersSection');
  const senderTabs = document.getElementById('senderTabs');
  const topSendersBody = document.getElementById('topSendersBody');
  const dailyInlineSection = document.getElementById('dailyInlineSection');
  const dailyInlineGrid = document.getElementById('dailyInlineGrid');
  const dailyDetails = document.getElementById('dailyDetails');
  const dailyDetailsGrid = document.getElementById('dailyDetailsGrid');
  const warningsWrapper = document.getElementById('warningsWrapper');
  const reportersDetails = document.getElementById('reportersDetails');
  const tableHeaderRow = document.getElementById('tableHeaderRow');
  const tableBody = document.getElementById('tableBody');
  const detailNav = document.getElementById('detailNav');
  const backToOverviewBtn = document.getElementById('backToOverviewBtn');
  const detailTitle = document.getElementById('detailTitle');
  const sendersDetails = document.getElementById('sendersDetails');
  const sendersHeaderRow = document.getElementById('sendersHeaderRow');
  const sendersBody = document.getElementById('sendersBody');
  const senderDetailNav = document.getElementById('senderDetailNav');
  const backToSendersOverviewBtn = document.getElementById('backToSendersOverviewBtn');
  const senderDetailTitle = document.getElementById('senderDetailTitle');
  const rawDetails = document.getElementById('rawDetails');
  const output = document.getElementById('output');
  const aboutTabs = document.getElementById('aboutTabs');

  let directoryCache = {};
  let currentRecords = [];
  let currentDailyMap = new Map();
  let activeReporterTab = 'failed';
  let activeSenderTab = 'failed';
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

  function syncMsgReaderState() {
    const ready = Boolean(window.__msgreaderReady || window.MsgReader);
    openFileBtn.disabled = false;
    openDirBtn.disabled = false;
    if (ready) {
      markParserReady('MSG parser ready.');
      return true;
    }
    return false;
  }

  if (!syncMsgReaderState()) {
    window.addEventListener('msgreader:ready', () => markParserReady('MSG parser ready.'), { once: true });
    const pollId = setInterval(() => {
      if (syncMsgReaderState()) {
        clearInterval(pollId);
      }
    }, 150);

    setTimeout(() => {
      clearInterval(pollId);
      if (!parserReady) {
        markParserReady('MSG parser timeout; fallback extraction active.');
      }
    }, 3000);
  }

  openDirBtn.addEventListener('click', () => dirInput.click());
  openFileBtn.addEventListener('click', () => singleFileInput.click());
  backToOverviewBtn.addEventListener('click', () => renderOverviewTable());
  backToSendersOverviewBtn.addEventListener('click', () => renderSendersOverviewTable(currentRecords));

  aboutTabs.addEventListener('click', (e) => {
    const btn = e.target.closest('.about-tab');
    if (!btn) return;
    const targetKey = btn.dataset.about;
    aboutTabs.querySelectorAll('.about-tab').forEach(b => b.classList.toggle('active', b === btn));
    document.querySelectorAll('.about-panel').forEach(panel => {
      panel.classList.toggle('hidden', panel.id !== `about_${targetKey}`);
    });
  });

  reporterTabs.addEventListener('click', (e) => {
    const btn = e.target.closest('.top5-tab');
    if (!btn) return;
    activeReporterTab = btn.dataset.tab;
    reporterTabs.querySelectorAll('.top5-tab').forEach(b => b.classList.toggle('active', b === btn));
    renderTopReportersTable(currentRecords);
  });

  senderTabs.addEventListener('click', (e) => {
    const btn = e.target.closest('.top5-tab');
    if (!btn) return;
    activeSenderTab = btn.dataset.tab;
    senderTabs.querySelectorAll('.top5-tab').forEach(b => b.classList.toggle('active', b === btn));
    renderTopSendersTable(currentRecords);
  });

  window.addEventListener('resize', () => {
    if (currentDailyMap.size > 0) {
      renderDailyOverview(currentDailyMap);
    }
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
    if (pct >= 99) return 'pass';
    if (pct >= 90) return 'warn';
    return 'fail';
  }

  function getTileClass(pct) {
    if (pct >= 99) return 'pass-tile';
    if (pct >= 90) return 'warn-tile';
    return 'fail-tile';
  }

  function formatIpLink(ip) {
    if (!ip || ip === '–') return '–';
    const cleanIp = ip.trim();
    const url = `https://ipinfo.io/${encodeURIComponent(cleanIp)}`;
    return `<a class="ip-link" href="${url}" target="_blank" rel="noopener noreferrer" title="Look up IP registration on ipinfo.io">${cleanIp}</a>`;
  }

  function formatUnixDate(unixStr) {
    const ts = parseInt(unixStr, 10);
    if (isNaN(ts)) return '–';
    return new Date(ts * 1000).toISOString().slice(0, 16).replace('T', ' ') + ' UTC';
  }

  function unixToUtcDay(unixTs) {
    if (isNaN(unixTs) || unixTs <= 0) return null;
    return new Date(unixTs * 1000).toISOString().slice(0, 10);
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

  function parseRecordNode(record, orgName = 'Unknown Reporter', dayKey = null) {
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
      orgName,
      dayKey,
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

  function sortGroupedRows(rows, activeTab) {
    if (activeTab === 'low_pct') {
      return rows
        .filter(r => r.messages >= 10 && r.passPct < 99)
        .sort((a, b) => a.passPct - b.passPct || b.failed - a.failed);
    }
    if (activeTab === 'volume') {
      return rows
        .filter(r => r.messages > 0)
        .sort((a, b) => b.messages - a.messages);
    }
    const fieldMap = {
      failed: 'failed',
      spf_auth: 'spfAuthFail',
      spf_align: 'spfAlignFail',
      dkim_auth: 'dkimAuthFail',
      dkim_align: 'dkimAlignFail'
    };
    const field = fieldMap[activeTab] || 'failed';
    return rows
      .filter(r => r[field] > 0)
      .sort((a, b) => b[field] - a[field] || a.passPct - b.passPct);
  }

  function openReporterDrilldown(orgName) {
    const data = directoryCache[orgName];
    if (!data) return;
    renderDetailTable(data.records, data.orgName, data.domain, true);
    reportersDetails.classList.remove('hidden');
    reportersDetails.open = true;
    reportersDetails.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function renderTopReportersTable(records) {
    const grouped = new Map();

    records.forEach(r => {
      const key = r.orgName || 'Unknown Reporter';
      if (!grouped.has(key)) {
        grouped.set(key, {
          orgName: key,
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

    const top5 = sortGroupedRows(rows, activeReporterTab).slice(0, 5);
    topReportersBody.innerHTML = '';

    if (top5.length === 0) {
      topReportersBody.innerHTML = `<tr><td colspan="5" style="color:#64748b;">No matching reporters for this tab.</td></tr>`;
      return;
    }

    top5.forEach(item => {
      const badgeCls = getPercentBadgeClass(item.passPct);
      const spfAlignOk = item.messages > 0 ? (((item.messages - item.spfAlignFail) / item.messages) * 100).toFixed(0) : '0';
      const dkimAlignOk = item.messages > 0 ? (((item.messages - item.dkimAlignFail) / item.messages) * 100).toFixed(0) : '0';

      const tr = document.createElement('tr');
      const canDrilldown = Boolean(directoryCache[item.orgName]);
      if (canDrilldown) {
        tr.className = 'clickable-row';
        tr.title = 'Click to inspect this reporter in Reporters Table';
        tr.addEventListener('click', () => openReporterDrilldown(item.orgName));
      }
      tr.innerHTML = `
        <td><strong>${item.orgName}</strong></td>
        <td><strong>${item.messages}</strong></td>
        <td>${item.failed}</td>
        <td><span class="badge ${badgeCls}">${item.passPct.toFixed(1)}%</span></td>
        <td class="mono">SPF ${spfAlignOk}% / DKIM ${dkimAlignOk}%</td>
      `;
      topReportersBody.appendChild(tr);
    });
  }

  function groupSenders(records) {
    const grouped = new Map();

    records.forEach(r => {
      const key = `${r.sourceIp}|${r.headerFrom}`;
      if (!grouped.has(key)) {
        grouped.set(key, {
          key,
          sourceIp: r.sourceIp,
          headerFrom: r.headerFrom,
          messages: 0,
          passed: 0,
          failed: 0,
          spfAuthFail: 0,
          spfAlignFail: 0,
          dkimAuthFail: 0,
          dkimAlignFail: 0,
          records: []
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
      g.records.push(r);
    });

    return Array.from(grouped.values()).map(g => ({
      ...g,
      passPct: g.messages > 0 ? (g.passed / g.messages) * 100 : 0
    }));
  }

  function renderTopSendersTable(records) {
    const rows = groupSenders(records);
    const top5 = sortGroupedRows(rows, activeSenderTab).slice(0, 5);
    topSendersBody.innerHTML = '';

    if (top5.length === 0) {
      topSendersBody.innerHTML = `<tr><td colspan="6" style="color:#64748b;">No matching senders for this tab.</td></tr>`;
      return;
    }

    top5.forEach(item => {
      const badgeCls = getPercentBadgeClass(item.passPct);
      const spfAlignOk = item.messages > 0 ? (((item.messages - item.spfAlignFail) / item.messages) * 100).toFixed(0) : '0';
      const dkimAlignOk = item.messages > 0 ? (((item.messages - item.dkimAlignFail) / item.messages) * 100).toFixed(0) : '0';

      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td class="mono"><strong>${formatIpLink(item.sourceIp)}</strong></td>
        <td class="mono">${item.headerFrom}</td>
        <td><strong>${item.messages}</strong></td>
        <td>${item.failed}</td>
        <td><span class="badge ${badgeCls}">${item.passPct.toFixed(1)}%</span></td>
        <td class="mono">SPF ${spfAlignOk}% / DKIM ${dkimAlignOk}%</td>
      `;
      topSendersBody.appendChild(tr);
    });
  }

  function renderSenderDetail(senderRow) {
    senderDetailNav.classList.remove('hidden');
    senderDetailTitle.textContent = `Sender: ${senderRow.sourceIp} (${senderRow.headerFrom})`;

    const byReporter = new Map();
    senderRow.records.forEach(rec => {
      const org = rec.orgName || 'Unknown Reporter';
      if (!byReporter.has(org)) {
        byReporter.set(org, { orgName: org, messages: 0, passed: 0, dispositions: new Set() });
      }
      const entry = byReporter.get(org);
      const c = rec.count || 0;
      entry.messages += c;
      if (rec.dmarcPassed === 'pass') entry.passed += c;
      if (rec.disposition) entry.dispositions.add(rec.disposition);
    });

    sendersHeaderRow.innerHTML = `
      <th>Reporter (Org)</th>
      <th>Messages</th>
      <th>Pass %</th>
      <th>Dispositions</th>
    `;
    sendersBody.innerHTML = '';

    Array.from(byReporter.values())
      .sort((a, b) => b.messages - a.messages)
      .forEach(entry => {
        const pct = entry.messages > 0 ? (entry.passed / entry.messages) * 100 : 0;
        const badgeCls = getPercentBadgeClass(pct);
        const dispBadges = Array.from(entry.dispositions).map(d => createBadge(d)).join(' ');

        const tr = document.createElement('tr');
        tr.innerHTML = `
          <td><strong>${entry.orgName}</strong></td>
          <td><strong>${entry.messages}</strong></td>
          <td><span class="badge ${badgeCls}">${pct.toFixed(1)}%</span></td>
          <td>${dispBadges || '–'}</td>
        `;
        sendersBody.appendChild(tr);
      });
  }

  function renderSendersOverviewTable(records) {
    senderDetailNav.classList.add('hidden');
    sendersHeaderRow.innerHTML = `
      <th>Source IP</th>
      <th>Header From</th>
      <th>Messages</th>
      <th>Failed</th>
      <th>Pass %</th>
      <th>SPF / DKIM Align</th>
    `;
    sendersBody.innerHTML = '';

    const rows = groupSenders(records).sort((a, b) => b.messages - a.messages || compareIPs(a.sourceIp, b.sourceIp));

    if (rows.length === 0) {
      sendersBody.innerHTML = `<tr><td colspan="6" style="color:#64748b;">No sender records available.</td></tr>`;
      return;
    }

    rows.forEach(item => {
      const badgeCls = getPercentBadgeClass(item.passPct);
      const spfAlignOk = item.messages > 0 ? (((item.messages - item.spfAlignFail) / item.messages) * 100).toFixed(0) : '0';
      const dkimAlignOk = item.messages > 0 ? (((item.messages - item.dkimAlignFail) / item.messages) * 100).toFixed(0) : '0';

      const tr = document.createElement('tr');
      tr.className = 'clickable-row';
      tr.title = 'Click to see reporters for this sender';
      tr.innerHTML = `
        <td class="mono"><strong>${formatIpLink(item.sourceIp)}</strong></td>
        <td class="mono">${item.headerFrom}</td>
        <td><strong>${item.messages}</strong></td>
        <td>${item.failed}</td>
        <td><span class="badge ${badgeCls}">${item.passPct.toFixed(1)}%</span></td>
        <td class="mono">SPF ${spfAlignOk}% / DKIM ${dkimAlignOk}%</td>
      `;
      tr.addEventListener('click', (e) => {
        if (e.target.closest('a.ip-link')) return;
        renderSenderDetail(item);
      });
      sendersBody.appendChild(tr);
    });
  }

  function renderDailyOverview(dailyMap) {
    dailyInlineSection.classList.add('hidden');
    dailyDetails.classList.add('hidden');
    dailyInlineGrid.innerHTML = '';
    dailyDetailsGrid.innerHTML = '';

    const days = Array.from(dailyMap.entries())
      .sort((a, b) => a[0].localeCompare(b[0]));

    if (days.length <= 1) {
      return;
    }

    const tilesHtml = days.map(([day, stats]) => {
      const pct = stats.total > 0 ? (stats.passed / stats.total) * 100 : 0;
      const tileCls = getTileClass(pct);
      const badgeCls = getPercentBadgeClass(pct);
      return `
        <div class="day-tile ${tileCls}" title="${day}: ${stats.passed}/${stats.total} passed (${pct.toFixed(1)}%)">
          <div class="day-date">${day.slice(5)}</div>
          <div class="day-pct"><span class="badge ${badgeCls}">${pct.toFixed(0)}%</span></div>
          <div class="day-count">${stats.total} msgs</div>
        </div>
      `;
    }).join('');

    const containerWidth = dailyInlineSection.clientWidth || Math.min(window.innerWidth - 32, 1280);
    const tileFullWidth = 88 + 8;
    const tilesPerRow = Math.max(1, Math.floor((containerWidth - 48) / tileFullWidth));
    const maxInlineTiles = tilesPerRow * 3;

    if (days.length <= maxInlineTiles) {
      dailyInlineGrid.innerHTML = tilesHtml;
      dailyInlineSection.classList.remove('hidden');
    } else {
      dailyDetailsGrid.innerHTML = tilesHtml;
      dailyDetails.classList.remove('hidden');
      dailyDetails.open = false;
    }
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
        <td class="mono"><strong>${formatIpLink(rec.sourceIp)}</strong></td>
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
    topReportersSection.classList.add('hidden');
    topSendersSection.classList.add('hidden');
    dailyInlineSection.classList.add('hidden');
    dailyDetails.classList.add('hidden');
    sendersDetails.classList.add('hidden');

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
      const beginTs = parseInt(getText(dateRange, 'begin', '0'), 10);
      const endTs = parseInt(getText(dateRange, 'end', '0'), 10);
      const beginDate = formatUnixDate(beginTs);
      const endDate = formatUnixDate(endTs);
      const dayKey = unixToUtcDay(beginTs);

      directoryCache = {
        [orgName]: {
          orgName,
          domain,
          fileCount: 1,
          totalMessages: 0,
          passMessages: 0,
          records: []
        }
      };

      const records = Array.from(xmlDoc.getElementsByTagName('record')).map(r => parseRecordNode(r, orgName, dayKey));
      records.forEach(rec => {
        directoryCache[orgName].totalMessages += rec.count;
        if (rec.dmarcPassed === 'pass') directoryCache[orgName].passMessages += rec.count;
        directoryCache[orgName].records.push(rec);
      });

      currentRecords = records;
      currentDailyMap = new Map();
      if (dayKey) {
        const dayStats = { total: 0, passed: 0 };
        records.forEach(rec => {
          dayStats.total += rec.count;
          if (rec.dmarcPassed === 'pass') dayStats.passed += rec.count;
        });
        currentDailyMap.set(dayKey, dayStats);
      }

      const metrics = computeMetrics(records);

      renderDetailTable(records, orgName, domain, false);
      renderTopReportersTable(records);
      renderTopSendersTable(records);
      renderSendersOverviewTable(records);
      renderDailyOverview(currentDailyMap);

      reportersDetails.classList.remove('hidden');
      reportersDetails.open = true;
      sendersDetails.classList.remove('hidden');
      sendersDetails.open = false;

      summarySection.innerHTML = `
        <div class="summary-item"><strong>Reporter / Domain</strong><span>${orgName}</span><div class="summary-sub">${domain} · ${metrics.total} msgs</div></div>
        <div class="summary-item"><strong>DMARC Pass</strong><span><span class="badge ${getPercentBadgeClass(metrics.dmarcPct)}">${metrics.dmarcPct.toFixed(1)}%</span></span><div class="summary-sub">${metrics.dispText}</div></div>
        <div class="summary-item"><strong>SPF Auth / Align</strong><span>${metrics.spfAuthPct.toFixed(1)}% / ${metrics.spfAlignPct.toFixed(1)}%</span><div class="summary-sub">auth / aligned</div></div>
        <div class="summary-item"><strong>DKIM Auth / Align</strong><span>${metrics.dkimAuthPct.toFixed(1)}% / ${metrics.dkimAlignPct.toFixed(1)}%</span><div class="summary-sub">${beginDate} – ${endDate}</div></div>
      `;
      summarySection.classList.remove('hidden');
      topReportersSection.classList.remove('hidden');
      topSendersSection.classList.remove('hidden');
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
    currentDailyMap = new Map();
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

        const dayKey = unixToUtcDay(beginTs);

        if (!directoryCache[orgName]) {
          directoryCache[orgName] = { orgName, domain, fileCount: 0, totalMessages: 0, passMessages: 0, records: [] };
        }
        directoryCache[orgName].fileCount++;

        const records = Array.from(xmlDoc.getElementsByTagName('record')).map(r => parseRecordNode(r, orgName, dayKey));
        records.forEach(rec => {
          currentRecords.push(rec);
          directoryCache[orgName].totalMessages += rec.count;
          if (rec.dmarcPassed === 'pass') {
            directoryCache[orgName].passMessages += rec.count;
          }
          directoryCache[orgName].records.push(rec);

          if (dayKey) {
            if (!currentDailyMap.has(dayKey)) {
              currentDailyMap.set(dayKey, { total: 0, passed: 0 });
            }
            const dEntry = currentDailyMap.get(dayKey);
            dEntry.total += rec.count;
            if (rec.dmarcPassed === 'pass') dEntry.passed += rec.count;
          }
        });

        successfulFiles++;
      } catch (e) {
        failedFiles.push({ name: file.webkitRelativePath || file.name, error: e.message });
      }
    }

    const metrics = computeMetrics(currentRecords);
    renderOverviewTable();
    renderTopReportersTable(currentRecords);
    renderTopSendersTable(currentRecords);
    renderSendersOverviewTable(currentRecords);
    renderDailyOverview(currentDailyMap);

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

    topReportersSection.classList.remove('hidden');
    topSendersSection.classList.remove('hidden');
    reportersDetails.classList.remove('hidden');
    reportersDetails.open = false;
    sendersDetails.classList.remove('hidden');
    sendersDetails.open = false;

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
