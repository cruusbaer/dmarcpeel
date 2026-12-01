document.addEventListener('DOMContentLoaded', () => {
  const PAGE_SIZE = 5;
  const TOP_LIMIT = 20;

  const openDirBtn = document.getElementById('openDirBtn');
  const dirInput = document.getElementById('dirInput');
  const openFileBtn = document.getElementById('openFileBtn');
  const singleFileInput = document.getElementById('singleFileInput');
  const loadingStatus = document.getElementById('loadingStatus');
  const fileInfo = document.getElementById('fileInfo');
  const summarySection = document.getElementById('summarySection');

  const topReportersSection = document.getElementById('topReportersSection');
  const reporterTabs = document.getElementById('reporterTabs');
  const topReportersHead = document.getElementById('topReportersHead');
  const topReportersBody = document.getElementById('topReportersBody');
  const repPrevBtn = document.getElementById('repPrevBtn');
  const repNextBtn = document.getElementById('repNextBtn');
  const repPageRange = document.getElementById('repPageRange');

  const topSendersSection = document.getElementById('topSendersSection');
  const senderTabs = document.getElementById('senderTabs');
  const topSendersHead = document.getElementById('topSendersHead');
  const topSendersBody = document.getElementById('topSendersBody');
  const sndPrevBtn = document.getElementById('sndPrevBtn');
  const sndNextBtn = document.getElementById('sndNextBtn');
  const sndPageRange = document.getElementById('sndPageRange');

  const dailyInlineSection = document.getElementById('dailyInlineSection');
  const dailyInlineGrid = document.getElementById('dailyInlineGrid');
  const dailyDetails = document.getElementById('dailyDetails');
  const dailyDetailsGrid = document.getElementById('dailyDetailsGrid');
  const warningsWrapper = document.getElementById('warningsWrapper');

  const reportersDetails = document.getElementById('reportersDetails');
  const tableBody = document.getElementById('tableBody');
  const detailNav = document.getElementById('detailNav');
  const backToOverviewBtn = document.getElementById('backToOverviewBtn');
  const detailTitle = document.getElementById('detailTitle');
  const reportersFilterInput = document.getElementById('reportersFilterInput');
  const reportersOnlyFailCheckbox = document.getElementById('reportersOnlyFailCheckbox');
  const reportersDayChip = document.getElementById('reportersDayChip');
  const reportersRowCount = document.getElementById('reportersRowCount');

  const sendersDetails = document.getElementById('sendersDetails');
  const sendersBody = document.getElementById('sendersBody');
  const senderDetailNav = document.getElementById('senderDetailNav');
  const backToSendersOverviewBtn = document.getElementById('backToSendersOverviewBtn');
  const senderDetailTitle = document.getElementById('senderDetailTitle');
  const sendersFilterInput = document.getElementById('sendersFilterInput');
  const sendersOnlyFailCheckbox = document.getElementById('sendersOnlyFailCheckbox');
  const sendersDayChip = document.getElementById('sendersDayChip');
  const sendersRowCount = document.getElementById('sendersRowCount');

  const rawDetails = document.getElementById('rawDetails');
  const output = document.getElementById('output');
  const aboutTabs = document.getElementById('aboutTabs');

  let directoryCache = {};
  let currentRecords = [];
  let currentDailyMap = new Map();
  let selectedDay = null;

  let activeReporterTab = 'failed';
  let reporterPage = 0;

  let activeSenderTab = 'failed';
  let senderPage = 0;

  let reportersTableState = {
    mode: 'overview',
    orgName: null,
    domain: '',
    records: [],
    sortKey: 'totalMessages',
    sortDir: 'desc'
  };

  let sendersTableState = {
    mode: 'overview',
    senderRow: null,
    sortKey: 'messages',
    sortDir: 'desc'
  };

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

  backToOverviewBtn.addEventListener('click', () => {
    setReportersOverviewMode();
    renderReportersTable();
  });

  backToSendersOverviewBtn.addEventListener('click', () => {
    setSendersOverviewMode();
    renderSendersTable();
  });

  repPrevBtn.addEventListener('click', () => {
    if (reporterPage > 0) {
      reporterPage--;
      renderTopReportersTable(currentRecords);
    }
  });

  repNextBtn.addEventListener('click', () => {
    reporterPage++;
    renderTopReportersTable(currentRecords);
  });

  sndPrevBtn.addEventListener('click', () => {
    if (senderPage > 0) {
      senderPage--;
      renderTopSendersTable(currentRecords);
    }
  });

  sndNextBtn.addEventListener('click', () => {
    senderPage++;
    renderTopSendersTable(currentRecords);
  });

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
    const btn = e.target.closest('.top-list-tab');
    if (!btn) return;
    activeReporterTab = btn.dataset.tab;
    reporterPage = 0;
    reporterTabs.querySelectorAll('.top-list-tab').forEach(b => b.classList.toggle('active', b === btn));
    renderTopReportersTable(currentRecords);
  });

  senderTabs.addEventListener('click', (e) => {
    const btn = e.target.closest('.top-list-tab');
    if (!btn) return;
    activeSenderTab = btn.dataset.tab;
    senderPage = 0;
    senderTabs.querySelectorAll('.top-list-tab').forEach(b => b.classList.toggle('active', b === btn));
    renderTopSendersTable(currentRecords);
  });

  reportersFilterInput.addEventListener('input', () => renderReportersTable());
  reportersOnlyFailCheckbox.addEventListener('change', () => renderReportersTable());
  sendersFilterInput.addEventListener('input', () => renderSendersTable());
  sendersOnlyFailCheckbox.addEventListener('change', () => renderSendersTable());

  function toggleDayFilter(day) {
    selectedDay = (selectedDay === day) ? null : day;
    if (sendersTableState.mode === 'detail' && sendersTableState.senderRow) {
      const updated = groupSenders(currentRecords).find(g => g.key === sendersTableState.senderRow.key);
      if (updated) sendersTableState.senderRow = updated;
    }
    updateDayFilterChips();
    renderDailyOverview(currentDailyMap);
    renderReportersTable();
    renderSendersTable();
  }

  function clearDayFilter() {
    if (!selectedDay) return;
    selectedDay = null;
    if (sendersTableState.mode === 'detail' && sendersTableState.senderRow) {
      const updated = groupSenders(currentRecords).find(g => g.key === sendersTableState.senderRow.key);
      if (updated) sendersTableState.senderRow = updated;
    }
    updateDayFilterChips();
    renderDailyOverview(currentDailyMap);
    renderReportersTable();
    renderSendersTable();
  }

  function bindDayTileClicks(containerEl) {
    containerEl.querySelectorAll('.day-tile').forEach(tile => {
      tile.addEventListener('click', () => {
        const day = tile.dataset.day;
        if (day) toggleDayFilter(day);
      });
    });
  }

  function updateDayFilterChips() {
    const chips = [reportersDayChip, sendersDayChip];
    chips.forEach(chip => {
      if (!selectedDay) {
        chip.classList.add('hidden');
        chip.innerHTML = '';
      } else {
        chip.classList.remove('hidden');
        chip.innerHTML = `<span>Day: ${selectedDay}</span><button type="button" class="day-filter-clear" title="Clear day filter">×</button>`;
        const btn = chip.querySelector('.day-filter-clear');
        if (btn) {
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            clearDayFilter();
          });
        }
      }
    });
  }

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
    if (pct >= 98) return 'pass';
    if (pct >= 90) return 'warn';
    return 'fail';
  }

  function getTileClass(pct) {
    if (pct >= 98) return 'pass-tile';
    if (pct >= 90) return 'warn-tile';
    return 'fail-tile';
  }

  function getSubTabMeta(tab) {
    const map = {
      spf_auth: { field: 'spfAuthFail', label: 'SPF Auth Fail', highlight: 'spfAuth' },
      spf_align: { field: 'spfAlignFail', label: 'SPF Align Fail', highlight: 'spfAlign' },
      dkim_auth: { field: 'dkimAuthFail', label: 'DKIM Auth Fail', highlight: 'dkimAuth' },
      dkim_align: { field: 'dkimAlignFail', label: 'DKIM Align Fail', highlight: 'dkimAlign' }
    };
    return map[tab] || null;
  }

  function formatSpfCell(messages, spfAuthFail, spfAlignFail, highlight = null) {
    if (!messages) return '0% auth / 0% align';
    const authPct = `${(((messages - spfAuthFail) / messages) * 100).toFixed(0)}% auth`;
    const alignPct = `${(((messages - spfAlignFail) / messages) * 100).toFixed(0)}% align`;
    const authHtml = highlight === 'spfAuth' ? `<strong>${authPct}</strong>` : authPct;
    const alignHtml = highlight === 'spfAlign' ? `<strong>${alignPct}</strong>` : alignPct;
    return `${authHtml} / ${alignHtml}`;
  }

  function formatDkimCell(messages, dkimAuthFail, dkimAlignFail, highlight = null) {
    if (!messages) return '0% auth / 0% align';
    const authPct = `${(((messages - dkimAuthFail) / messages) * 100).toFixed(0)}% auth`;
    const alignPct = `${(((messages - dkimAlignFail) / messages) * 100).toFixed(0)}% align`;
    const authHtml = highlight === 'dkimAuth' ? `<strong>${authPct}</strong>` : authPct;
    const alignHtml = highlight === 'dkimAlign' ? `<strong>${alignPct}</strong>` : alignPct;
    return `${authHtml} / ${alignHtml}`;
  }

  function formatIpWithLookup(ip) {
    if (!ip || ip === '–') return '–';
    const cleanIp = ip.trim();
    const url = `https://ipinfo.io/${encodeURIComponent(cleanIp)}`;
    return `${cleanIp}<a class="ip-lookup-link" href="${url}" target="_blank" rel="noopener noreferrer" title="Look up IP on ipinfo.io">[ipinfo]</a>`;
  }

  function extractReasonText(policyEval, dmarcPassed) {
    if (!policyEval || dmarcPassed === 'pass') return '–';
    const reasonNodes = Array.from(policyEval.getElementsByTagName('reason'));
    if (reasonNodes.length === 0) return '–';
    const parts = reasonNodes.map(rn => {
      const rType = getText(rn, 'type', '');
      const rComment = getText(rn, 'comment', '');
      if (rType && rComment && rComment !== '–') return `${rType} (${rComment})`;
      if (rType && rType !== '–') return rType;
      if (rComment && rComment !== '–') return rComment;
      return '';
    }).filter(Boolean);
    return parts.length > 0 ? parts.join('; ') : '–';
  }

  function inferSenderCause(groupRecs) {
    if (!groupRecs || groupRecs.length === 0) return '–';

    const xmlReasons = new Set();
    let spfAuthFails = 0;
    let spfAlignFails = 0;
    let dkimAuthFails = 0;
    let dkimAlignFails = 0;
    let dkimNoneCount = 0;
    let totalMsgs = 0;
    let failedMsgs = 0;

    groupRecs.forEach(r => {
      const c = r.count || 0;
      totalMsgs += c;
      if (r.dmarcPassed !== 'pass') {
        failedMsgs += c;
        if (r.reason && r.reason !== '–') xmlReasons.add(r.reason);
      }
      if (r.rawSpfResult !== 'pass') spfAuthFails += c;
      if (r.spfAligned !== 'pass') spfAlignFails += c;
      if (r.rawDkimResult !== 'pass') {
        dkimAuthFails += c;
        if (r.rawDkimResult === 'none') dkimNoneCount += c;
      }
      if (r.dkimAligned !== 'pass') dkimAlignFails += c;
    });

    if (xmlReasons.size > 0) {
      return Array.from(xmlReasons).join(', ');
    }

    if (failedMsgs === 0) {
      return spfAlignFails > 0 ? 'SPF align only (DKIM ok)' : 'All passing';
    }

    const causes = [];
    if (dkimAlignFails > 0) {
      causes.push(dkimNoneCount === dkimAuthFails && dkimAuthFails > 0 ? 'No DKIM (none)' : 'DKIM align');
    } else if (dkimAuthFails > 0) {
      causes.push('DKIM auth');
    }

    if (spfAlignFails > 0 && spfAuthFails === 0) {
      causes.push('SPF align');
    } else if (spfAuthFails > 0) {
      causes.push('SPF auth');
    }

    if (causes.length === 0 && totalMsgs > 0) return 'DMARC fail';
    return causes.join(' · ') || '–';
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

  function compareValues(a, b, key, dir = 'desc') {
    const mult = dir === 'asc' ? 1 : -1;
    const valA = a[key];
    const valB = b[key];

    if (key === 'sourceIp') {
      return compareIPs(String(valA || ''), String(valB || '')) * mult;
    }
    if (typeof valA === 'number' && typeof valB === 'number') {
      if (valA !== valB) return (valA - valB) * mult;
      return 0;
    }
    return String(valA || '').localeCompare(String(valB || '')) * mult;
  }

  function renderSortableHeaderRow(columns, activeKey, activeDir, onSort) {
    const tr = document.createElement('tr');
    columns.forEach(col => {
      const th = document.createElement('th');
      if (col.sortable && col.key) {
        th.className = 'sortable-th';
        const isActive = activeKey === col.key;
        const arrow = isActive ? (activeDir === 'asc' ? '▲' : '▼') : '⇅';
        th.innerHTML = `${col.label}<span class="sort-indicator">${arrow}</span>`;
        th.title = `Sort by ${col.label}`;
        th.addEventListener('click', () => onSort(col.key));
      } else {
        th.textContent = col.label;
      }
      tr.appendChild(th);
    });
    return tr;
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
    const reason = extractReasonText(policyEval, dmarcPassed);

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
      reason,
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
        rec.reason,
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
    let filtered;
    if (activeTab === 'low_pct') {
      filtered = rows
        .filter(r => r.messages >= 10 && r.passPct < 98)
        .sort((a, b) => a.passPct - b.passPct || b.failed - a.failed || b.messages - a.messages);
    } else if (activeTab === 'volume') {
      filtered = rows
        .filter(r => r.messages > 0)
        .sort((a, b) => b.messages - a.messages || b.failed - a.failed);
    } else {
      const subMeta = getSubTabMeta(activeTab);
      const field = subMeta ? subMeta.field : 'failed';
      filtered = rows
        .filter(r => r[field] > 0)
        .sort((a, b) => {
          if (b[field] !== a[field]) return b[field] - a[field];
          const rateA = a.messages > 0 ? a[field] / a.messages : 0;
          const rateB = b.messages > 0 ? b[field] / b.messages : 0;
          if (rateB !== rateA) return rateB - rateA;
          return b.messages - a.messages;
        });
    }
    return filtered.slice(0, TOP_LIMIT);
  }

  function updatePagerUI(prevBtn, nextBtn, rangeEl, totalItems, pageIdx) {
    if (totalItems === 0) {
      rangeEl.textContent = '0–0 of 0';
      prevBtn.disabled = true;
      nextBtn.disabled = true;
      return 0;
    }
    const maxPage = Math.max(0, Math.ceil(totalItems / PAGE_SIZE) - 1);
    const safePage = Math.min(Math.max(0, pageIdx), maxPage);
    const start = safePage * PAGE_SIZE + 1;
    const end = Math.min(totalItems, (safePage + 1) * PAGE_SIZE);
    rangeEl.textContent = `${start}–${end} of ${totalItems}`;
    prevBtn.disabled = safePage <= 0;
    nextBtn.disabled = safePage >= maxPage;
    return safePage;
  }

  function openReporterDrilldown(orgName) {
    const data = directoryCache[orgName];
    if (!data) return;
    setReportersDetailMode(data.records, data.orgName, data.domain);
    renderReportersTable();
    reportersDetails.classList.remove('hidden');
    reportersDetails.open = true;
    reportersDetails.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function openSenderDrilldown(senderKey) {
    const senderRow = groupSenders(currentRecords).find(g => g.key === senderKey);
    if (!senderRow) return;
    setSendersDetailMode(senderRow);
    renderSendersTable();
    sendersDetails.classList.remove('hidden');
    sendersDetails.open = true;
    sendersDetails.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function renderTopListHeader(theadEl, firstCols, activeTab) {
    const subMeta = getSubTabMeta(activeTab);
    if (subMeta) {
      theadEl.innerHTML = `
        <tr>
          ${firstCols.map(c => `<th>${c}</th>`).join('')}
          <th>Messages</th>
          <th>${subMeta.label}</th>
          <th>DMARC Fail</th>
          <th>Pass %</th>
          <th>SPF</th>
          <th>DKIM</th>
        </tr>
      `;
    } else {
      theadEl.innerHTML = `
        <tr>
          ${firstCols.map(c => `<th>${c}</th>`).join('')}
          <th>Messages</th>
          <th>Failed</th>
          <th>Pass %</th>
          <th>SPF</th>
          <th>DKIM</th>
        </tr>
      `;
    }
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

    const sorted = sortGroupedRows(rows, activeReporterTab);
    renderTopListHeader(topReportersHead, ['Reporter (Org)'], activeReporterTab);
    reporterPage = updatePagerUI(repPrevBtn, repNextBtn, repPageRange, sorted.length, reporterPage);
    const pageRows = sorted.slice(reporterPage * PAGE_SIZE, reporterPage * PAGE_SIZE + PAGE_SIZE);

    const subMeta = getSubTabMeta(activeReporterTab);
    const colCount = subMeta ? 7 : 6;

    topReportersBody.innerHTML = '';
    if (pageRows.length === 0) {
      topReportersBody.innerHTML = `<tr><td colspan="${colCount}" style="color:#64748b;">No matching reporters for this tab.</td></tr>`;
      return;
    }

    pageRows.forEach(item => {
      const badgeCls = getPercentBadgeClass(item.passPct);
      const spfHtml = formatSpfCell(item.messages, item.spfAuthFail, item.spfAlignFail, subMeta ? subMeta.highlight : null);
      const dkimHtml = formatDkimCell(item.messages, item.dkimAuthFail, item.dkimAlignFail, subMeta ? subMeta.highlight : null);

      const messagesHtml = activeReporterTab === 'volume' ? `<strong>${item.messages}</strong>` : `${item.messages}`;
      const failedHtml = activeReporterTab === 'failed' ? `<strong>${item.failed}</strong>` : `${item.failed}`;

      const tr = document.createElement('tr');
      const canDrilldown = Boolean(directoryCache[item.orgName]);
      if (canDrilldown) {
        tr.className = 'clickable-row';
        tr.title = 'Click to inspect this reporter in Reporters Table';
        tr.addEventListener('click', () => openReporterDrilldown(item.orgName));
      }

      if (subMeta) {
        const subFailVal = item[subMeta.field];
        tr.innerHTML = `
          <td><strong>${item.orgName}</strong></td>
          <td>${item.messages}</td>
          <td><strong>${subFailVal}</strong></td>
          <td>${item.failed}</td>
          <td><span class="badge ${badgeCls}">${item.passPct.toFixed(1)}%</span></td>
          <td class="metric-plain">${spfHtml}</td>
          <td class="metric-plain">${dkimHtml}</td>
        `;
      } else {
        tr.innerHTML = `
          <td><strong>${item.orgName}</strong></td>
          <td>${messagesHtml}</td>
          <td>${failedHtml}</td>
          <td><span class="badge ${badgeCls}">${item.passPct.toFixed(1)}%</span></td>
          <td class="metric-plain">${spfHtml}</td>
          <td class="metric-plain">${dkimHtml}</td>
        `;
      }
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
          reportersSet: new Set(),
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
      if (r.orgName) g.reportersSet.add(r.orgName);
      g.records.push(r);
    });

    return Array.from(grouped.values()).map(g => ({
      ...g,
      reporterCount: g.reportersSet.size,
      causeText: inferSenderCause(g.records),
      passPct: g.messages > 0 ? (g.passed / g.messages) * 100 : 0,
      spfText: formatSpfCell(g.messages, g.spfAuthFail, g.spfAlignFail),
      dkimText: formatDkimCell(g.messages, g.dkimAuthFail, g.dkimAlignFail)
    }));
  }

  function renderTopSendersTable(records) {
    const rows = groupSenders(records);
    const sorted = sortGroupedRows(rows, activeSenderTab);
    renderTopListHeader(topSendersHead, ['Source IP', 'Header From'], activeSenderTab);
    senderPage = updatePagerUI(sndPrevBtn, sndNextBtn, sndPageRange, sorted.length, senderPage);
    const pageRows = sorted.slice(senderPage * PAGE_SIZE, senderPage * PAGE_SIZE + PAGE_SIZE);

    const subMeta = getSubTabMeta(activeSenderTab);
    const colCount = subMeta ? 8 : 7;

    topSendersBody.innerHTML = '';
    if (pageRows.length === 0) {
      topSendersBody.innerHTML = `<tr><td colspan="${colCount}" style="color:#64748b;">No matching senders for this tab.</td></tr>`;
      return;
    }

    pageRows.forEach(item => {
      const badgeCls = getPercentBadgeClass(item.passPct);
      const spfHtml = formatSpfCell(item.messages, item.spfAuthFail, item.spfAlignFail, subMeta ? subMeta.highlight : null);
      const dkimHtml = formatDkimCell(item.messages, item.dkimAuthFail, item.dkimAlignFail, subMeta ? subMeta.highlight : null);

      const messagesHtml = activeSenderTab === 'volume' ? `<strong>${item.messages}</strong>` : `${item.messages}`;
      const failedHtml = activeSenderTab === 'failed' ? `<strong>${item.failed}</strong>` : `${item.failed}`;

      const tr = document.createElement('tr');
      tr.className = 'clickable-row';
      tr.title = 'Click to inspect reporters for this sender in Senders Table';
      tr.addEventListener('click', (e) => {
        if (e.target.closest('a.ip-lookup-link')) return;
        openSenderDrilldown(item.key);
      });

      if (subMeta) {
        const subFailVal = item[subMeta.field];
        tr.innerHTML = `
          <td class="mono"><strong>${formatIpWithLookup(item.sourceIp)}</strong></td>
          <td class="mono">${item.headerFrom}</td>
          <td>${item.messages}</td>
          <td><strong>${subFailVal}</strong></td>
          <td>${item.failed}</td>
          <td><span class="badge ${badgeCls}">${item.passPct.toFixed(1)}%</span></td>
          <td class="metric-plain">${spfHtml}</td>
          <td class="metric-plain">${dkimHtml}</td>
        `;
      } else {
        tr.innerHTML = `
          <td class="mono"><strong>${formatIpWithLookup(item.sourceIp)}</strong></td>
          <td class="mono">${item.headerFrom}</td>
          <td>${messagesHtml}</td>
          <td>${failedHtml}</td>
          <td><span class="badge ${badgeCls}">${item.passPct.toFixed(1)}%</span></td>
          <td class="metric-plain">${spfHtml}</td>
          <td class="metric-plain">${dkimHtml}</td>
        `;
      }
      topSendersBody.appendChild(tr);
    });
  }

  function setReportersOverviewMode() {
    reportersTableState.mode = 'overview';
    reportersTableState.orgName = null;
    reportersTableState.domain = '';
    reportersTableState.records = [];
    reportersTableState.sortKey = 'totalMessages';
    reportersTableState.sortDir = 'desc';
    detailNav.classList.add('hidden');
  }

  function setReportersDetailMode(records, orgName, domain) {
    reportersTableState.mode = 'detail';
    reportersTableState.orgName = orgName;
    reportersTableState.domain = domain;
    reportersTableState.records = records;
    reportersTableState.sortKey = 'count';
    reportersTableState.sortDir = 'desc';
    detailNav.classList.remove('hidden');
    detailTitle.textContent = `Details for: ${orgName} (${domain || 'Domain'})`;
  }

  function renderReportersTable() {
    const query = (reportersFilterInput.value || '').trim().toLowerCase();
    const onlyFail = reportersOnlyFailCheckbox.checked;

    if (reportersTableState.mode === 'overview') {
      detailNav.classList.add('hidden');
      const totalGlobalMessages = Object.values(directoryCache).reduce((sum, d) => {
        const recs = selectedDay ? d.records.filter(r => r.dayKey === selectedDay) : d.records;
        return sum + recs.reduce((s, r) => s + (r.count || 0), 0);
      }, 0);

      let rows = Object.keys(directoryCache)
        .map(org => {
          const data = directoryCache[org];
          const dayRecs = selectedDay ? data.records.filter(r => r.dayKey === selectedDay) : data.records;
          const totalMessages = dayRecs.reduce((s, r) => s + (r.count || 0), 0);
          const passMessages = dayRecs.reduce((s, r) => s + (r.dmarcPassed === 'pass' ? (r.count || 0) : 0), 0);
          if (selectedDay && totalMessages === 0) return null;
          const share = totalGlobalMessages > 0 ? (totalMessages / totalGlobalMessages) * 100 : 0;
          const passPct = totalMessages > 0 ? (passMessages / totalMessages) * 100 : 0;
          const failed = Math.max(0, totalMessages - passMessages);
          return {
            orgName: org,
            fileCount: data.fileCount,
            totalMessages,
            failed,
            share,
            passPct,
            data
          };
        })
        .filter(Boolean);

      if (onlyFail) {
        rows = rows.filter(r => r.failed > 0 || r.passPct < 100);
      }
      if (query) {
        rows = rows.filter(r =>
          r.orgName.toLowerCase().includes(query) ||
          (r.data.domain || '').toLowerCase().includes(query)
        );
      }

      rows.sort((a, b) => compareValues(a, b, reportersTableState.sortKey, reportersTableState.sortDir));

      const cols = [
        { label: 'Reporter (Org)', key: 'orgName', sortable: true },
        { label: 'Reports', key: 'fileCount', sortable: true },
        { label: 'Total Messages', key: 'totalMessages', sortable: true },
        { label: 'Volume Share', key: 'share', sortable: true },
        { label: 'DMARC Pass %', key: 'passPct', sortable: true }
      ];

      const thead = document.querySelector('#resultTable thead');
      thead.innerHTML = '';
      const newTr = renderSortableHeaderRow(cols, reportersTableState.sortKey, reportersTableState.sortDir, (key) => {
        if (reportersTableState.sortKey === key) {
          reportersTableState.sortDir = reportersTableState.sortDir === 'asc' ? 'desc' : 'asc';
        } else {
          reportersTableState.sortKey = key;
          reportersTableState.sortDir = key === 'orgName' ? 'asc' : 'desc';
        }
        renderReportersTable();
      });
      newTr.id = 'tableHeaderRow';
      thead.appendChild(newTr);

      tableBody.innerHTML = '';
      if (rows.length === 0) {
        tableBody.innerHTML = `<tr><td colspan="5" style="color:#64748b;">No matching reporters.</td></tr>`;
      } else {
        rows.forEach(item => {
          const passBadgeClass = getPercentBadgeClass(item.passPct);
          const tr = document.createElement('tr');
          tr.className = 'clickable-row';
          tr.innerHTML = `
            <td><strong>${item.orgName}</strong></td>
            <td>${item.fileCount}</td>
            <td><strong>${item.totalMessages}</strong></td>
            <td>${item.share.toFixed(1)}%</td>
            <td><span class="badge ${passBadgeClass}">${item.passPct.toFixed(1)}%</span></td>
          `;
          tr.addEventListener('click', () => {
            setReportersDetailMode(item.data.records, item.data.orgName, item.data.domain);
            renderReportersTable();
          });
          tableBody.appendChild(tr);
        });
      }

      reportersRowCount.textContent = `${rows.length} row${rows.length === 1 ? '' : 's'}`;
    } else {
      detailNav.classList.remove('hidden');
      const baseRecords = selectedDay
        ? reportersTableState.records.filter(r => r.dayKey === selectedDay)
        : reportersTableState.records;
      let rows = aggregateRecords(baseRecords);

      if (onlyFail) {
        rows = rows.filter(r =>
          r.dmarcPassed !== 'pass' ||
          r.rawSpfResult !== 'pass' ||
          r.spfAligned !== 'pass' ||
          r.rawDkimResult !== 'pass' ||
          r.dkimAligned !== 'pass'
        );
      }
      if (query) {
        rows = rows.filter(r =>
          r.sourceIp.toLowerCase().includes(query) ||
          r.headerFrom.toLowerCase().includes(query) ||
          r.disposition.toLowerCase().includes(query) ||
          r.dmarcPassed.toLowerCase().includes(query) ||
          r.reason.toLowerCase().includes(query) ||
          r.rawSpfResult.toLowerCase().includes(query) ||
          r.spfAligned.toLowerCase().includes(query) ||
          r.rawDkimResult.toLowerCase().includes(query) ||
          r.dkimAligned.toLowerCase().includes(query)
        );
      }

      rows.sort((a, b) => compareValues(a, b, reportersTableState.sortKey, reportersTableState.sortDir));

      const cols = [
        { label: 'Source IP', key: 'sourceIp', sortable: true },
        { label: 'Count', key: 'count', sortable: true },
        { label: 'Header From', key: 'headerFrom', sortable: true },
        { label: 'Disposition', key: 'disposition', sortable: true },
        { label: 'DMARC', key: 'dmarcPassed', sortable: true },
        { label: 'Reason', key: 'reason', sortable: true },
        { label: 'SPF', key: 'rawSpfResult', sortable: true },
        { label: 'SPF Alignment', key: 'spfAligned', sortable: true },
        { label: 'DKIM', key: 'rawDkimResult', sortable: true },
        { label: 'DKIM Alignment', key: 'dkimAligned', sortable: true }
      ];

      const thead = document.querySelector('#resultTable thead');
      thead.innerHTML = '';
      const newTr = renderSortableHeaderRow(cols, reportersTableState.sortKey, reportersTableState.sortDir, (key) => {
        if (reportersTableState.sortKey === key) {
          reportersTableState.sortDir = reportersTableState.sortDir === 'asc' ? 'desc' : 'asc';
        } else {
          reportersTableState.sortKey = key;
          reportersTableState.sortDir = (key === 'sourceIp' || key === 'headerFrom' || key === 'reason') ? 'asc' : 'desc';
        }
        renderReportersTable();
      });
      newTr.id = 'tableHeaderRow';
      thead.appendChild(newTr);

      tableBody.innerHTML = '';
      if (rows.length === 0) {
        tableBody.innerHTML = `<tr><td colspan="10" style="color:#64748b;">No matching records.</td></tr>`;
      } else {
        rows.forEach(rec => {
          const tr = document.createElement('tr');
          tr.innerHTML = `
            <td class="mono"><strong>${formatIpWithLookup(rec.sourceIp)}</strong></td>
            <td><strong>${rec.count}</strong></td>
            <td class="mono">${rec.headerFrom}</td>
            <td>${createBadge(rec.disposition)}</td>
            <td>${createBadge(rec.dmarcPassed)}</td>
            <td class="reason-text">${rec.reason || '–'}</td>
            <td>${createBadge(rec.rawSpfResult)}</td>
            <td>${createBadge(rec.spfAligned)}</td>
            <td>${createBadge(rec.rawDkimResult)}</td>
            <td>${createBadge(rec.dkimAligned)}</td>
          `;
          tableBody.appendChild(tr);
        });
      }

      reportersRowCount.textContent = `${rows.length} row${rows.length === 1 ? '' : 's'}`;
    }
  }

  function setSendersOverviewMode() {
    sendersTableState.mode = 'overview';
    sendersTableState.senderRow = null;
    sendersTableState.sortKey = 'messages';
    sendersTableState.sortDir = 'desc';
    senderDetailNav.classList.add('hidden');
  }

  function setSendersDetailMode(senderRow) {
    sendersTableState.mode = 'detail';
    sendersTableState.senderRow = senderRow;
    sendersTableState.sortKey = 'messages';
    sendersTableState.sortDir = 'desc';
    senderDetailNav.classList.remove('hidden');
    senderDetailTitle.textContent = `Sender: ${senderRow.sourceIp} (${senderRow.headerFrom})`;
  }

  function renderSendersTable() {
    const query = (sendersFilterInput.value || '').trim().toLowerCase();
    const onlyFail = sendersOnlyFailCheckbox.checked;

    if (sendersTableState.mode === 'overview') {
      senderDetailNav.classList.add('hidden');
      const sourceRecs = selectedDay
        ? currentRecords.filter(r => r.dayKey === selectedDay)
        : currentRecords;
      const totalSenderMessages = sourceRecs.reduce((sum, r) => sum + (r.count || 0), 0);

      let rows = groupSenders(sourceRecs).map(item => ({
        ...item,
        share: totalSenderMessages > 0 ? (item.messages / totalSenderMessages) * 100 : 0
      }));

      if (onlyFail) {
        rows = rows.filter(r => r.failed > 0 || r.passPct < 100);
      }
      if (query) {
        rows = rows.filter(r =>
          r.sourceIp.toLowerCase().includes(query) ||
          r.headerFrom.toLowerCase().includes(query) ||
          r.causeText.toLowerCase().includes(query)
        );
      }

      rows.sort((a, b) => compareValues(a, b, sendersTableState.sortKey, sendersTableState.sortDir));

      const cols = [
        { label: 'Sender', key: 'sourceIp', sortable: true },
        { label: 'Reporters', key: 'reporterCount', sortable: true },
        { label: 'Messages', key: 'messages', sortable: true },
        { label: 'Volume Share', key: 'share', sortable: true },
        { label: 'Pass %', key: 'passPct', sortable: true },
        { label: 'Cause', key: 'causeText', sortable: true }
      ];

      const thead = document.querySelector('#sendersTable thead');
      thead.innerHTML = '';
      const newTr = renderSortableHeaderRow(cols, sendersTableState.sortKey, sendersTableState.sortDir, (key) => {
        if (sendersTableState.sortKey === key) {
          sendersTableState.sortDir = sendersTableState.sortDir === 'asc' ? 'desc' : 'asc';
        } else {
          sendersTableState.sortKey = key;
          sendersTableState.sortDir = (key === 'sourceIp' || key === 'causeText') ? 'asc' : 'desc';
        }
        renderSendersTable();
      });
      newTr.id = 'sendersHeaderRow';
      thead.appendChild(newTr);

      sendersBody.innerHTML = '';
      if (rows.length === 0) {
        sendersBody.innerHTML = `<tr><td colspan="6" style="color:#64748b;">No matching senders.</td></tr>`;
      } else {
        rows.forEach(item => {
          const badgeCls = getPercentBadgeClass(item.passPct);
          const tr = document.createElement('tr');
          tr.className = 'clickable-row';
          tr.title = 'Click to see reporters for this sender';
          tr.innerHTML = `
            <td class="mono"><strong>${formatIpWithLookup(item.sourceIp)}</strong><span class="sender-domain-sub">${item.headerFrom}</span></td>
            <td>${item.reporterCount}</td>
            <td><strong>${item.messages}</strong></td>
            <td>${item.share.toFixed(1)}%</td>
            <td><span class="badge ${badgeCls}">${item.passPct.toFixed(1)}%</span></td>
            <td class="reason-text">${item.causeText}</td>
          `;
          tr.addEventListener('click', (e) => {
            if (e.target.closest('a.ip-lookup-link')) return;
            setSendersDetailMode(item);
            renderSendersTable();
          });
          sendersBody.appendChild(tr);
        });
      }

      sendersRowCount.textContent = `${rows.length} row${rows.length === 1 ? '' : 's'}`;
    } else {
      senderDetailNav.classList.remove('hidden');
      const senderRow = sendersTableState.senderRow;
      const byReporter = new Map();

      const recs = (senderRow ? senderRow.records : []).filter(rec =>
        !selectedDay || rec.dayKey === selectedDay
      );

      recs.forEach(rec => {
        const org = rec.orgName || 'Unknown Reporter';
        if (!byReporter.has(org)) {
          byReporter.set(org, {
            orgName: org,
            messages: 0,
            passed: 0,
            failed: 0,
            dispositions: new Set(),
            reasons: new Set(),
            records: []
          });
        }
        const entry = byReporter.get(org);
        const c = rec.count || 0;
        entry.messages += c;
        if (rec.dmarcPassed === 'pass') entry.passed += c;
        else entry.failed += c;
        if (rec.disposition) entry.dispositions.add(rec.disposition);
        if (rec.reason && rec.reason !== '–') entry.reasons.add(rec.reason);
        entry.records.push(rec);
      });

      let rows = Array.from(byReporter.values()).map(entry => {
        const dispList = Array.from(entry.dispositions);
        const reasonList = Array.from(entry.reasons);
        const causeFallback = inferSenderCause(entry.records);
        const combinedReason = reasonList.length > 0
          ? reasonList.join('; ')
          : (causeFallback !== 'All passing' ? causeFallback : '–');
        return {
          orgName: entry.orgName,
          messages: entry.messages,
          failed: entry.failed,
          passPct: entry.messages > 0 ? (entry.passed / entry.messages) * 100 : 0,
          dispText: dispList.join(', ') || '–',
          dispBadges: dispList.map(d => createBadge(d)).join(' ') || '–',
          reasonText: combinedReason
        };
      });

      if (onlyFail) {
        rows = rows.filter(r => r.failed > 0 || r.passPct < 100);
      }
      if (query) {
        rows = rows.filter(r =>
          r.orgName.toLowerCase().includes(query) ||
          r.dispText.toLowerCase().includes(query) ||
          r.reasonText.toLowerCase().includes(query)
        );
      }

      rows.sort((a, b) => compareValues(a, b, sendersTableState.sortKey, sendersTableState.sortDir));

      const cols = [
        { label: 'Reporter (Org)', key: 'orgName', sortable: true },
        { label: 'Messages', key: 'messages', sortable: true },
        { label: 'Pass %', key: 'passPct', sortable: true },
        { label: 'Dispositions', key: 'dispText', sortable: true },
        { label: 'Reason / Cause', key: 'reasonText', sortable: true }
      ];

      const thead = document.querySelector('#sendersTable thead');
      thead.innerHTML = '';
      const newTr = renderSortableHeaderRow(cols, sendersTableState.sortKey, sendersTableState.sortDir, (key) => {
        if (sendersTableState.sortKey === key) {
          sendersTableState.sortDir = sendersTableState.sortDir === 'asc' ? 'desc' : 'asc';
        } else {
          sendersTableState.sortKey = key;
          sendersTableState.sortDir = key === 'orgName' ? 'asc' : 'desc';
        }
        renderSendersTable();
      });
      newTr.id = 'sendersHeaderRow';
      thead.appendChild(newTr);

      sendersBody.innerHTML = '';
      if (rows.length === 0) {
        sendersBody.innerHTML = `<tr><td colspan="5" style="color:#64748b;">No matching reporters for this sender.</td></tr>`;
      } else {
        rows.forEach(entry => {
          const badgeCls = getPercentBadgeClass(entry.passPct);
          const tr = document.createElement('tr');
          tr.innerHTML = `
            <td><strong>${entry.orgName}</strong></td>
            <td><strong>${entry.messages}</strong></td>
            <td><span class="badge ${badgeCls}">${entry.passPct.toFixed(1)}%</span></td>
            <td>${entry.dispBadges}</td>
            <td class="reason-text">${entry.reasonText}</td>
          `;
          sendersBody.appendChild(tr);
        });
      }

      sendersRowCount.textContent = `${rows.length} row${rows.length === 1 ? '' : 's'}`;
    }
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
      const selectedCls = selectedDay === day ? ' selected-day' : '';
      return `
        <div class="day-tile ${tileCls}${selectedCls}" data-day="${day}" title="${day}: ${stats.passed}/${stats.total} passed (${pct.toFixed(1)}%) – Click to filter tables">
          <div class="day-date">${day.slice(5)}</div>
          <div class="day-pct"><span class="badge ${badgeCls}">${pct.toFixed(0)}%</span></div>
          <div class="day-count">${stats.total} msgs</div>
        </div>
      `;
    }).join('');

    const containerWidth = dailyInlineSection.clientWidth || Math.min(window.innerWidth - 32, 1320);
    const tileFullWidth = 88 + 8;
    const tilesPerRow = Math.max(1, Math.floor((containerWidth - 48) / tileFullWidth));
    const maxInlineTiles = tilesPerRow * 3;

    if (days.length <= maxInlineTiles) {
      dailyInlineGrid.innerHTML = tilesHtml;
      bindDayTileClicks(dailyInlineGrid);
      dailyInlineSection.classList.remove('hidden');
    } else {
      dailyDetailsGrid.innerHTML = tilesHtml;
      bindDayTileClicks(dailyDetailsGrid);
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

  function resetFilters() {
    selectedDay = null;
    updateDayFilterChips();
    reportersFilterInput.value = '';
    reportersOnlyFailCheckbox.checked = false;
    sendersFilterInput.value = '';
    sendersOnlyFailCheckbox.checked = false;
    reporterPage = 0;
    senderPage = 0;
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
    resetFilters();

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

      setReportersDetailMode(records, orgName, domain);
      detailNav.classList.add('hidden');
      setSendersOverviewMode();

      renderReportersTable();
      renderTopReportersTable(records);
      renderTopSendersTable(records);
      renderSendersTable();
      renderDailyOverview(currentDailyMap);

      reportersDetails.classList.remove('hidden');
      reportersDetails.open = true;
      sendersDetails.classList.remove('hidden');
      sendersDetails.open = false;

      summarySection.innerHTML = `
        <div class="summary-item"><strong>Reporter / Domain</strong><span>${orgName}</span><div class="summary-sub">${domain} · ${metrics.total} msgs</div></div>
        <div class="summary-item"><strong>DMARC Pass</strong><span><span class="badge ${getPercentBadgeClass(metrics.dmarcPct)}">${metrics.dmarcPct.toFixed(1)}%</span></span><div class="summary-sub">${metrics.dispText}</div></div>
        <div class="summary-item"><strong>SPF Auth / Align</strong><span>${metrics.spfAuthPct.toFixed(1)}% / ${metrics.spfAlignPct.toFixed(1)}%</span></div>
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
    resetFilters();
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
    setReportersOverviewMode();
    setSendersOverviewMode();

    renderReportersTable();
    renderTopReportersTable(currentRecords);
    renderTopSendersTable(currentRecords);
    renderSendersTable();
    renderDailyOverview(currentDailyMap);

    const rangeStr = (minTimestamp !== Infinity && maxTimestamp !== -Infinity)
      ? `${formatUnixDate(minTimestamp)} – ${formatUnixDate(maxTimestamp)}`
      : 'Not available';

    summarySection.innerHTML = `
      <div class="summary-item"><strong>Files / Messages</strong><span>${successfulFiles} ok · ${failedFiles.length} fail</span><div class="summary-sub">${metrics.total} msgs · ${Object.keys(directoryCache).length} reporters</div></div>
      <div class="summary-item"><strong>DMARC Pass</strong><span><span class="badge ${getPercentBadgeClass(metrics.dmarcPct)}">${metrics.dmarcPct.toFixed(1)}%</span></span><div class="summary-sub">${metrics.dispText}</div></div>
      <div class="summary-item"><strong>SPF Auth / Align</strong><span>${metrics.spfAuthPct.toFixed(1)}% / ${metrics.spfAlignPct.toFixed(1)}%</span></div>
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
});
