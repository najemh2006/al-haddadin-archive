(function () {
  'use strict';

  const DATA = window.HADDADIN_ARCHIVE;
  if (!DATA || !Array.isArray(DATA.people)) {
    return;
  }

  /* =========================================================
     إعدادات التواصل لاستقبال التصحيحات (عدّلها عند الحاجة)
     ========================================================= */
  const ARCHIVE_CONTACT = {
    whatsappPhones: [
      { label: 'أرسل إلى نجم وسام حدادين', phone: '962770126912' },
      { label: 'أرسل إلى طارق جمال حدادين', phone: '962777725027' }
    ],
    googleFormUrl: '', // رابط نموذج Google (اختياري)
    googleFormEntries: {
      id: '',
      name: '',
      fullName: '',
      note: '',
      url: ''
    }
  };

  /* =========================================================
     1. فهرسة البيانات (ذكور وإناث + families + pf / f)
     ========================================================= */
  const ROOT_ID = Number(DATA.rootId || 1);
  const BRANCH_DEFS = (Array.isArray(DATA.branches) ? DATA.branches : []).map((b) => ({
    id: Number(b.id),
    label: b.label
  }));
  const BRANCH_MAP = new Map(BRANCH_DEFS.map((b) => [b.id, b.label]));

  const peopleById = new Map();
  const familiesById = new Map();
  const familiesBySpouse = new Map();
  const childrenByFamily = new Map();
  const childrenByFather = new Map();

  for (const p of DATA.people) {
    if (!p) continue;
    peopleById.set(Number(p.id), p);
  }

  function pushToMapArray(map, key, val) {
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(val);
  }

  for (const fam of (Array.isArray(DATA.families) ? DATA.families : [])) {
    if (!fam) continue;
    const fid = Number(fam.id);
    familiesById.set(fid, fam);
    if (fam.f) pushToMapArray(familiesBySpouse, Number(fam.f), fam);
    if (fam.m) pushToMapArray(familiesBySpouse, Number(fam.m), fam);
  }

  const getPerson = (id) => peopleById.get(Number(id)) || null;

  function getFatherId(p) {
    if (!p) return 0;
    if (p.f) return Number(p.f) || 0;
    if (p.pf) {
      const fam = familiesById.get(Number(p.pf));
      return fam && fam.f ? Number(fam.f) : 0;
    }
    return 0;
  }

  function getMotherId(p) {
    if (!p || !p.pf) return 0;
    const fam = familiesById.get(Number(p.pf));
    return fam && fam.m ? Number(fam.m) : 0;
  }

  function sortByOrder(list) {
    list.sort((a, b) => (a.o || 0) - (b.o || 0) || Number(a.id) - Number(b.id));
  }

  for (const p of DATA.people) {
    if (!p) continue;
    if (p.pf) pushToMapArray(childrenByFamily, Number(p.pf), p);
    const fid = getFatherId(p);
    if (fid) pushToMapArray(childrenByFather, fid, p);
  }
  for (const list of childrenByFamily.values()) sortByOrder(list);
  for (const list of childrenByFather.values()) sortByOrder(list);

  function getGender(p) {
    if (!p) return '';
    if (p.g === 'm' || p.g === 'f') return p.g;
    return '';
  }
  const isMale = (p) => getGender(p) === 'm';
  const isFemale = (p) => getGender(p) === 'f';
  const isNamed = (p) => Boolean(p && p.n && String(p.n).trim());
  const isVisible = (p) => isNamed(p);

  function genderClass(p) {
    const g = getGender(p);
    if (g === 'm') return 'male';
    if (g === 'f') return 'female';
    return '';
  }

  function genderLabel(p) {
    const g = getGender(p);
    if (g === 'm') return 'ذكر';
    if (g === 'f') return 'أنثى';
    return 'غير محدد';
  }

  function normalizeArabic(text) {
    if (!text) return '';
    return String(text)
      .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ة/g, 'ه')
      .replace(/ى/g, 'ي')
      .replace(/ؤ/g, 'و')
      .replace(/ئ/g, 'ي')
      .replace(/[()\/\-–—.,:;'"\[\]{}]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
  }

  function extractFirstName(rawName) {
    if (!rawName) return '';
    const original = String(rawName).split('/')[0].trim();
    const attributes = original.match(/\([^)]*\)/g) || [];
    const s = original
      .replace(/\([^)]*\)/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (!s) return original;

    const parts = s.split(' ');
    let first = parts[0];

    if (parts.length > 1) {
      const second = parts[1];
      if (['عبد', 'ابو', 'أبو', 'ام', 'أم', 'دخل'].includes(first)) {
        first += ' ' + second;
      } else if (
        ['عودة', 'عوده'].includes(first) &&
        ['الله', 'اللة'].includes(second)
      ) {
        first += ' ' + second;
      } else if (second === 'الدين') {
        first += ' ' + second;
      }
    }

    return first + (attributes.length ? ' ' + attributes.join(' ') : '');
  }

  const patChainCache = new Map();
  function getPatrilinealChain(pid) {
    const key = Number(pid);
    if (patChainCache.has(key)) return patChainCache.get(key);
    const chain = [];
    const seen = new Set();
    let cur = getPerson(key);
    while (cur && !seen.has(Number(cur.id))) {
      seen.add(Number(cur.id));
      if (isNamed(cur)) chain.push(cur);
      const fid = getFatherId(cur);
      cur = fid ? getPerson(fid) : null;
    }
    patChainCache.set(key, chain);
    return chain;
  }

  const branchInfoCache = new Map();
  function getPersonBranchInfo(pid) {
    const key = Number(pid);
    if (branchInfoCache.has(key)) return branchInfoCache.get(key);
    const chain = getPatrilinealChain(key);
    if (!chain.length) {
      const empty = { isRootTree: false, root: null, generation: 0, branches: [] };
      branchInfoCache.set(key, empty);
      return empty;
    }
    const rootNode = chain[chain.length - 1];
    const isRootTree = Number(rootNode.id) === ROOT_ID;
    const branches = [];
    for (let i = chain.length - 1; i >= 0; i--) {
      const node = chain[i];
      const nid = Number(node.id);
      if (BRANCH_MAP.has(nid) && nid !== ROOT_ID) {
        branches.push({ id: nid, name: node.n, label: BRANCH_MAP.get(nid) });
      }
    }
    const res = {
      isRootTree,
      root: rootNode,
      generation: isRootTree ? chain.length : 0,
      branches
    };
    branchInfoCache.set(key, res);
    return res;
  }

  function getSpouseFamilies(pid) {
    return familiesBySpouse.get(Number(pid)) || [];
  }

  function getSpouseOfFamily(fam, pid) {
    if (!fam) return null;
    const id = Number(pid);
    const spId = Number(fam.f) === id ? Number(fam.m || 0) : Number(fam.f || 0);
    return spId ? getPerson(spId) : null;
  }

  function getChildrenOfFamily(famId) {
    return (childrenByFamily.get(Number(famId)) || []).filter(isVisible);
  }

  function getDisplaySpouseFamilies(pid) {
    return getSpouseFamilies(pid).filter((fam) => {
      const sp = getSpouseOfFamily(fam, pid);
      return isNamed(sp) || getChildrenOfFamily(fam.id).length > 0;
    });
  }

  function getAllChildren(pid) {
    const id = Number(pid);
    const out = [];
    const seen = new Set();

    for (const fam of getSpouseFamilies(id)) {
      for (const c of (childrenByFamily.get(Number(fam.id)) || [])) {
        const cid = Number(c.id);
        if (!isVisible(c) || seen.has(cid)) continue;
        seen.add(cid);
        out.push(c);
      }
    }
    for (const c of (childrenByFather.get(id) || [])) {
      const cid = Number(c.id);
      if (!isVisible(c) || seen.has(cid)) continue;
      seen.add(cid);
      out.push(c);
    }

    sortByOrder(out);
    return out;
  }

  function getParents(pid) {
    const p = getPerson(pid);
    if (!p) return { father: null, mother: null, family: null };
    const fam = p.pf ? (familiesById.get(Number(p.pf)) || null) : null;
    const fid = fam ? Number(fam.f || 0) : Number(p.f || 0);
    const mid = fam ? Number(fam.m || 0) : 0;
    return {
      father: fid ? getPerson(fid) : null,
      mother: mid ? getPerson(mid) : null,
      family: fam
    };
  }

  function getSiblings(pid) {
    const id = Number(pid);
    const p = getPerson(id);
    if (!p) return { full: [], half: [] };
    const { father, mother, family } = getParents(id);
    const full = [];
    const half = [];
    const seen = new Set([id]);

    if (family) {
      for (const c of (childrenByFamily.get(Number(family.id)) || [])) {
        const cid = Number(c.id);
        if (seen.has(cid) || !isVisible(c)) continue;
        seen.add(cid);
        full.push({ person: c, via: isFemale(c) ? 'أخت شقيقة' : 'أخ شقيق' });
      }
    } else if (father) {
      for (const c of (childrenByFather.get(Number(father.id)) || [])) {
        const cid = Number(c.id);
        if (seen.has(cid) || !isVisible(c)) continue;
        seen.add(cid);
        full.push({ person: c, via: isFemale(c) ? 'أخت' : 'أخ' });
      }
    }

    if (father) {
      for (const fam of getSpouseFamilies(father.id)) {
        if (family && Number(fam.id) === Number(family.id)) continue;
        for (const c of (childrenByFamily.get(Number(fam.id)) || [])) {
          const cid = Number(c.id);
          if (seen.has(cid) || !isVisible(c)) continue;
          seen.add(cid);
          half.push({ person: c, via: isFemale(c) ? 'أخت من الأب' : 'أخ من الأب' });
        }
      }
    }

    if (mother) {
      for (const fam of getSpouseFamilies(mother.id)) {
        if (family && Number(fam.id) === Number(family.id)) continue;
        for (const c of (childrenByFamily.get(Number(fam.id)) || [])) {
          const cid = Number(c.id);
          if (seen.has(cid) || !isVisible(c)) continue;
          seen.add(cid);
          half.push({ person: c, via: isFemale(c) ? 'أخت من الأم' : 'أخ من الأم' });
        }
      }
    }

    return { full, half };
  }

  function getSpouseRootInfo(pid) {
    for (const fam of getSpouseFamilies(pid)) {
      const sp = getSpouseOfFamily(fam, pid);
      if (!isNamed(sp)) continue;
      const spInfo = getPersonBranchInfo(sp.id);
      if (spInfo.isRootTree) {
        return { spouse: sp, info: spInfo };
      }
    }
    return null;
  }

  const patDescCache = new Map();
  function getPatrilinealDescCount(pid) {
    const key = Number(pid);
    if (patDescCache.has(key)) return patDescCache.get(key);
    let count = 0;
    const seen = new Set([key]);
    const stack = getAllChildren(key).map((k) => Number(k.id));
    while (stack.length) {
      const curId = stack.pop();
      if (seen.has(curId)) continue;
      seen.add(curId);
      const cur = getPerson(curId);
      if (isVisible(cur)) count++;
      if (isMale(cur) || getGender(cur) === '') {
        for (const k of getAllChildren(curId)) stack.push(Number(k.id));
      }
    }
    patDescCache.set(key, count);
    return count;
  }

  function buildFullName(pid) {
    const chain = getPatrilinealChain(pid);
    if (!chain.length) return '';
    if (chain.length === 1) return chain[0].n;
    const head = chain[0].n;
    if (head.startsWith('ابن ') || head.startsWith('بنت ') || head.startsWith('زوجة ')) {
      return head;
    }
    const tokens = [];
    for (const node of chain) {
      const fn = extractFirstName(node.n);
      if (fn) tokens.push(fn);
    }
    return tokens.join(' ');
  }

  function getBadgeLabel(item) {
    if (item.isRootTree && item.generation > 0) return 'الجيل ' + item.generation;
    if (item.isSpouseInRoot) return isFemale(item.person) ? 'زوجة / مصاهرة' : 'زوج / مصاهرة';
    return 'سجل مستقل';
  }

  // تجهيز فهرس البحث المسبق لجميع الأفراد المسمّين (ذكورًا وإناثًا)
  const namedPeople = [];
  const searchIndex = [];
  let maxGeneration = 0;
  let namedMalesCount = 0;
  let namedFemalesCount = 0;
  const genCounts = new Map();
  const alphaCounts = new Map();
  const ARABIC_ALPHABET = [
    'أ', 'ب', 'ت', 'ث', 'ج', 'ح', 'خ', 'د', 'ذ', 'ر', 'ز', 'س', 'ش',
    'ص', 'ض', 'ط', 'ظ', 'ع', 'غ', 'ف', 'ق', 'ك', 'ل', 'م', 'ن', 'ه', 'و', 'ي'
  ];

  function getArabicFirstLetter(name) {
    if (!name) return '';
    const ch = name.trim().charAt(0);
    if (['أ', 'إ', 'آ', 'ا', 'ٱ'].includes(ch)) return 'أ';
    if (ch === 'ة') return 'ه';
    if (ch === 'ى') return 'ي';
    return ch;
  }

  for (const p of DATA.people) {
    if (!isVisible(p)) continue;
    namedPeople.push(p);
    if (isMale(p)) namedMalesCount++;
    else if (isFemale(p)) namedFemalesCount++;

    const pid = Number(p.id);
    const chain = getPatrilinealChain(pid);
    const fullName = buildFullName(pid);
    const info = getPersonBranchInfo(pid);
    const spouseRoot = !info.isRootTree ? getSpouseRootInfo(pid) : null;
    const firstLetter = getArabicFirstLetter(p.n);

    if (info.isRootTree && info.generation > 0) {
      if (info.generation > maxGeneration) maxGeneration = info.generation;
      genCounts.set(info.generation, (genCounts.get(info.generation) || 0) + 1);
    }
    if (firstLetter) {
      alphaCounts.set(firstLetter, (alphaCounts.get(firstLetter) || 0) + 1);
    }

    const fatherName = chain.length > 1 ? chain[1].n : '';
    const mother = getParents(pid).mother;
    const motherName = isNamed(mother) ? mother.n : '';
    const spouseNames = getSpouseFamilies(pid)
      .map((f) => getSpouseOfFamily(f, pid))
      .filter(isNamed)
      .map((s) => s.n);

    const branchLabel = info.branches.length
      ? info.branches[info.branches.length - 1].label
      : (spouseRoot && spouseRoot.info.branches.length
        ? spouseRoot.info.branches[spouseRoot.info.branches.length - 1].label
        : '');

    const normName = normalizeArabic(p.n);
    const normFull = normalizeArabic(fullName);
    const normMeta = normalizeArabic(branchLabel + ' ' + motherName + ' ' + spouseNames.join(' '));

    searchIndex.push({
      id: pid,
      person: p,
      gender: getGender(p),
      fullName,
      fatherName,
      motherName,
      spouseName: spouseNames[0] || '',
      branchLabel,
      generation: info.generation,
      isRootTree: info.isRootTree,
      isSpouseInRoot: Boolean(spouseRoot),
      firstLetter,
      normName,
      normFull,
      normAll: normName + ' ' + normFull + ' ' + normMeta
    });
  }

  searchIndex.sort((a, b) => a.person.n.localeCompare(b.person.n, 'ar'));

  /* =========================================================
     2. حالة التطبيق وعناصر الواجهة
     ========================================================= */
  const state = {
    currentId: null,
    activeFamilyId: null,
    history: [],
    activeViewTab: 'chart',
    zoom: 1,
    expandedGrandchildren: new Set(),
    gcAutoInitDone: false,
    activeExplorerTab: 'branches',
    alphaLetter: 'ALL',
    alphaGender: 'ALL',
    alphaPage: 1,
    genFilter: 1,
    genGender: 'ALL',
    genPage: 1,
    deferredInstallPrompt: null,
    activeSearchIdx: -1,
    lastSearchMatches: []
  };

  const PAGE_SIZE = 48;

  const $ = (id) => document.getElementById(id);
  const elTopbar = document.querySelector('.topbar');
  const elHero = $('heroSection');
  const elSearchShell = $('searchShell');
  const elSearchInput = $('searchInput');
  const elSearchClear = $('searchClearBtn');
  const elSearchResults = $('searchResults');
  const elQuickChips = $('quickChips');
  const elStatsGrid = $('statsGrid');
  const elPersonWorkspace = $('personWorkspace');
  const elExplorerSection = $('explorerSection');
  const elSearchPageSection = $('searchPageSection');
  const elSearchPageTitle = $('searchPageTitle');
  const elSearchPageCount = $('searchPageCount');
  const elSearchPageGrid = $('searchPageGrid');
  const elCloseSearchPageBtn = $('closeSearchPageBtn');
  const elIdentityCard = $('identityCard');
  const elChartViewport = $('chartViewport');
  const elChartCanvas = $('chartCanvas');
  const elSpouseSwitcher = $('spouseSwitcher');
  const elSiblingsStrip = $('siblingsStrip');
  const elLineageContainer = $('lineageTimelineContainer');
  const elRelativesContainer = $('relativesDirectoryContainer');
  const elZoomLabel = $('zoomLabel');
  const elBackBtn = $('backPersonBtn');
  const elExportBtn = $('exportMenuBtn');
  const elExportMenu = $('exportMenu');
  const elToast = $('toast');
  const elInstallModal = $('installModal');
  const elKinshipModal = $('kinshipModal');
  const elFixModal = $('fixModal');

  // تحديث دليل الألوان ليُظهر الأنثى تلقائيًا
  function ensureLegendHasFemale() {
    const legend = document.querySelector('.tree-legend');
    if (!legend || legend.querySelector('.dot-female')) return;
    const hint = legend.querySelector('.legend-hint');
    const item = document.createElement('span');
    item.className = 'legend-item';
    item.innerHTML = '<i class="dot dot-female"></i> أنثى';
    if (hint) legend.insertBefore(item, hint);
    else legend.appendChild(item);
  }

  /* =========================================================
     3. دوال مساعدة
     ========================================================= */
  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  let toastTimer = null;
  function showToast(msg) {
    elToast.textContent = msg;
    elToast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      elToast.hidden = true;
    }, 2800);
  }

  function getPersonUrl(pid) {
    return window.location.href.split('#')[0] + '#person=' + pid;
  }

  async function copyText(text, successMsg) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        showToast(successMsg || 'تم النسخ');
        return true;
      } catch (_) { }
    }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;opacity:0;top:-9999px';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      if (ok) showToast(successMsg || 'تم النسخ');
      return ok;
    } catch (_) {
      showToast('تعذّر النسخ تلقائيًا');
      return false;
    }
  }

  function pluralizeChildren(list) {
    const count = list.length;
    if (count === 0) return 'لا يوجد';
    const sons = list.filter(isMale).length;
    const daughters = list.filter(isFemale).length;
    if (sons === count) {
      if (count === 1) return 'ابن واحد';
      if (count === 2) return 'ابنان';
      if (count >= 3 && count <= 10) return count + ' أبناء';
      return count + ' ابنًا';
    }
    if (daughters === count) {
      if (count === 1) return 'ابنة واحدة';
      if (count === 2) return 'ابنتان';
      if (count >= 3 && count <= 10) return count + ' بنات';
      return count + ' بنتًا';
    }
    return count + ' أولاد';
  }

  function childRoleLabel(p) {
    if (isFemale(p)) return 'ابنة';
    return 'ابن';
  }

  function grandchildRoleLabel(p) {
    if (isFemale(p)) return 'حفيدة';
    return 'حفيد';
  }

  function spouseRoleLabel(focusPerson, spousePerson) {
    if (isFemale(spousePerson) || isMale(focusPerson)) return 'الزوجة';
    if (isMale(spousePerson) || isFemale(focusPerson)) return 'الزوج';
    return 'الزوج / الزوجة';
  }

  function formatArabicGens(n) {
    if (n === 1) return 'جيل واحد';
    if (n === 2) return 'جيلين';
    if (n >= 3 && n <= 10) return n + ' أجيال';
    return n + ' جيلًا';
  }

  function safeFileSlug(name) {
    return String(name || 'person').replace(/[\\/:*?"<>|()]+/g, '').trim().replace(/\s+/g, '_').slice(0, 40) || 'person';
  }

  function triggerFileDownload(content, filename, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  function closeExportMenu() {
    elExportMenu.hidden = true;
    elExportBtn.setAttribute('aria-expanded', 'false');
  }

  function isPointInsideRect(x, y, rect) {
    return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
  }

  function openModal(dialog) {
    if (!dialog) return;
    clearTimeout(dialog._closeTimer);
    dialog.classList.remove('closing');
    delete dialog.dataset.closing;
    if (!dialog.open) {
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
    }
  }

  function closeModal(dialog) {
    if (!dialog || !dialog.open || dialog.dataset.closing === '1') return;
    const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion) {
      if (typeof dialog.close === 'function') dialog.close();
      else dialog.removeAttribute('open');
      return;
    }
    dialog.dataset.closing = '1';
    dialog.classList.add('closing');
    dialog._closeTimer = setTimeout(() => {
      dialog.classList.remove('closing');
      delete dialog.dataset.closing;
      if (dialog.open) {
        if (typeof dialog.close === 'function') dialog.close();
        else dialog.removeAttribute('open');
      }
    }, 190);
  }

  /* =========================================================
     4. البحث الفوري الذكي
     ========================================================= */
  function runSearch(query, limit = 40) {
    const q = normalizeArabic(query);
    if (!q) return { total: 0, items: [] };
    const tokens = q.split(' ').filter(Boolean);
    const scored = [];

    for (const item of searchIndex) {
      let ok = true;
      for (const tk of tokens) {
        if (!item.normAll.includes(tk)) {
          ok = false;
          break;
        }
      }
      if (!ok) continue;

      let score = 0;
      if (item.normName === q) score += 1000;
      else if (item.normName.startsWith(q)) score += 600;
      else if (item.normName.includes(q)) score += 350;
      else if (item.normFull.startsWith(q)) score += 200;
      else if (item.normFull.includes(q)) score += 120;
      if (item.isRootTree) score += 25;
      else if (item.isSpouseInRoot) score += 10;
      if (BRANCH_MAP.has(item.id)) score += 60;
      score -= Math.min(item.person.n.length, 40) * 0.3;

      scored.push({ item, score });
    }

    scored.sort((a, b) => b.score - a.score || (a.item.generation || 99) - (b.item.generation || 99));
    return { total: scored.length, items: scored.slice(0, limit).map((s) => s.item) };
  }

  function buildItemMeta(it) {
    const subParts = [];
    if (it.fatherName) subParts.push('الأب: ' + it.fatherName);
    else if (it.spouseName) subParts.push((isFemale(it.person) ? 'الزوج: ' : 'الزوجة: ') + it.spouseName);
    if (it.branchLabel) subParts.push('الفرع: ' + it.branchLabel);
    return subParts;
  }

  function renderSearchResults(query) {
    const trimmed = query.trim();
    elSearchClear.hidden = !trimmed;
    if (!trimmed) {
      elSearchResults.hidden = true;
      elSearchResults.innerHTML = '';
      elSearchInput.setAttribute('aria-expanded', 'false');
      state.activeSearchIdx = -1;
      state.lastSearchMatches = [];
      return;
    }

    const { total, items } = runSearch(trimmed);
    state.lastSearchMatches = items;
    state.activeSearchIdx = -1;

    if (!items.length) {
      elSearchResults.innerHTML = '<div class="search-empty">لا توجد نتائج مطابقة للبحث «' + escapeHtml(trimmed) + '». جرّب كتابة الاسم الأول أو جزءًا من اسم الأب أو الزوج.</div>';
      elSearchResults.hidden = false;
      elSearchInput.setAttribute('aria-expanded', 'true');
      updateSearchResultsMaxHeight();
      return;
    }

    const metaText = total > items.length
      ? 'عرض أول ' + items.length + ' نتيجة من أصل ' + total + ' — أضف اسم الأب أو الجد لتضييق البحث'
      : 'عدد النتائج المطابقة: ' + total;

    let html = '<div class="search-meta">' + metaText + '</div>';
    items.forEach((it, idx) => {
      const subParts = buildItemMeta(it);
      html +=
        '<button type="button" role="option" class="search-result-item ' + genderClass(it.person) + '" data-pid="' + it.id + '" data-idx="' + idx + '">' +
        '<span class="sr-main">' +
        '<span class="sr-name">' + escapeHtml(it.person.n) + '</span>' +
        (subParts.length ? '<span class="sr-sub">' + escapeHtml(subParts.join(' • ')) + '</span>' : '') +
        '</span>' +
        '<span class="sr-badge">' + escapeHtml(getBadgeLabel(it)) + '</span>' +
        '</button>';
    });

    elSearchResults.innerHTML = html;
    elSearchResults.hidden = false;
    elSearchInput.setAttribute('aria-expanded', 'true');
    updateSearchResultsMaxHeight();
  }

  function closeSearchResults() {
    elSearchResults.hidden = true;
    elSearchInput.setAttribute('aria-expanded', 'false');
    state.activeSearchIdx = -1;
  }

  let searchDebounce = null;
  let searchScrollTimer = null;

  function getSearchTopOffset() {
    return (elTopbar ? elTopbar.getBoundingClientRect().height : 64) + 10;
  }

  function updateSearchResultsMaxHeight() {
    if (!elSearchResults || elSearchResults.hidden) return;
    const vv = window.visualViewport;
    const vvBottom = vv ? (vv.offsetTop + vv.height) : window.innerHeight;
    const wrap = elSearchInput.closest('.search-input-wrap') || elSearchInput;
    const rect = wrap.getBoundingClientRect();
    const available = Math.floor(vvBottom - rect.bottom - 18);
    elSearchResults.style.maxHeight = Math.max(120, Math.min(430, available)) + 'px';
  }

  function scrollSearchToTop() {
    if (!elSearchShell) return;
    const topOffset = getSearchTopOffset();
    const rect = elSearchShell.getBoundingClientRect();
    if (Math.abs(rect.top - topOffset) > 10) {
      window.scrollTo({ top: Math.max(0, window.scrollY + rect.top - topOffset), behavior: 'smooth' });
    }
    updateSearchResultsMaxHeight();
  }

  function openSearchResultsPage(query, items) {
    closeSearchResults();
    elSearchInput.blur();
    elHero.classList.add('compact');
    elPersonWorkspace.hidden = true;
    elExplorerSection.hidden = true;
    elSearchPageSection.hidden = false;

    elSearchPageTitle.textContent = 'نتائج البحث عن «' + query + '»';
    elSearchPageCount.textContent = items.length.toLocaleString('en-US') + ' نتيجة';
    elSearchPageGrid.innerHTML = items.map((it) => {
      const subParts = buildItemMeta(it);
      return (
        '<button type="button" class="person-card search-page-card ' + genderClass(it.person) + '" data-open-person="' + it.id + '">' +
        '<span class="sr-main">' +
        '<span class="pc-name">' + escapeHtml(it.person.n) + '</span>' +
        (subParts.length ? '<span class="pc-sub">' + escapeHtml(subParts.join(' • ')) + '</span>' : '') +
        '</span>' +
        '<span class="sr-badge">' + escapeHtml(getBadgeLabel(it)) + '</span>' +
        '</button>'
      );
    }).join('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function closeSearchPage() {
    if (elSearchPageSection.hidden) return;
    elSearchPageSection.hidden = true;
    if (state.currentId) {
      elPersonWorkspace.hidden = false;
    } else {
      elHero.classList.remove('compact');
      elExplorerSection.hidden = false;
    }
  }

  function submitSearch() {
    clearTimeout(searchDebounce);
    const trimmed = elSearchInput.value.trim();
    if (!trimmed) return;

    if (!elSearchResults.hidden && state.activeSearchIdx >= 0 && state.lastSearchMatches[state.activeSearchIdx]) {
      elSearchInput.blur();
      openPerson(state.lastSearchMatches[state.activeSearchIdx].id);
      return;
    }

    const { items } = runSearch(trimmed, Infinity);
    if (!items.length) {
      renderSearchResults(trimmed);
      showToast('لا توجد نتائج مطابقة للبحث «' + trimmed + '»');
      return;
    }
    if (items.length === 1) {
      elSearchInput.blur();
      openPerson(items[0].id);
      return;
    }
    openSearchResultsPage(trimmed, items);
  }

  /* =========================================================
     5. الصفحة الرئيسية (الإحصائيات والفروع والفهرس والأجيال)
     ========================================================= */
  function renderHomeStatsAndChips() {
    const visibleBranchesCount = BRANCH_DEFS.filter((b) => b.id !== ROOT_ID && isVisible(getPerson(b.id))).length;
    const stats = [
      {
        value: namedPeople.length.toLocaleString('en-US'),
        label: 'فردًا (' + namedMalesCount.toLocaleString('en-US') + ' ذ • ' + namedFemalesCount.toLocaleString('en-US') + ' أ)'
      },
      { value: maxGeneration.toLocaleString('en-US'), label: 'جيلًا من الجد الأعلى' },
      { value: visibleBranchesCount.toLocaleString('en-US'), label: 'فرعًا وجدًا بارزًا' }
    ];
    elStatsGrid.innerHTML = stats.map((s) =>
      '<div class="stat-card"><span class="stat-value">' + s.value + '</span><span class="stat-label">' + escapeHtml(s.label) + '</span></div>'
    ).join('');

    if (elQuickChips) {
      const quickIds = BRANCH_DEFS.map((b) => b.id).filter((id) => isVisible(getPerson(id))).slice(0, 12);
      elQuickChips.innerHTML = quickIds.map((id) => {
        const lbl = BRANCH_MAP.get(id) || getPerson(id).n;
        return '<button type="button" class="chip" data-open-person="' + id + '">' + escapeHtml(lbl) + '</button>';
      }).join('');
    }
  }

  function renderBranchesExplorer() {
    const grid = $('branchesGrid');
    grid.innerHTML = BRANCH_DEFS.map((b) => {
      const p = getPerson(b.id);
      if (!isVisible(p)) return '';
      const info = getPersonBranchInfo(b.id);
      const desc = getPatrilinealDescCount(b.id);
      const isRoot = b.id === ROOT_ID;
      return (
        '<button type="button" class="branch-card' + (isRoot ? ' is-root' : '') + '" data-open-person="' + b.id + '">' +
        '<span class="branch-label">' + escapeHtml(b.label) + '</span>' +
        '<span class="branch-name">' + escapeHtml(p.n) + '</span>' +
        '<span class="branch-meta">الجيل ' + info.generation + ' • ' + desc.toLocaleString('en-US') + ' من الذرية</span>' +
        '</button>'
      );
    }).join('');
  }

  function renderCompactPersonCard(item) {
    const meta = [getBadgeLabel(item)];
    if (item.branchLabel) meta.push(item.branchLabel);
    else if (item.fatherName) meta.push('الأب: ' + item.fatherName);
    else if (item.spouseName) meta.push((isFemale(item.person) ? 'الزوج: ' : 'الزوجة: ') + item.spouseName);
    return (
      '<button type="button" class="person-card ' + genderClass(item.person) + '" data-open-person="' + item.id + '">' +
      '<span class="pc-name">' + escapeHtml(item.person.n) + '</span>' +
      '<span class="pc-sub">' + escapeHtml(meta.join(' • ')) + '</span>' +
      '</button>'
    );
  }

  function renderPagination(current, total, kind) {
    if (total <= 1) return '';
    return (
      '<button type="button" class="btn btn-secondary" data-page-kind="' + kind + '" data-page-val="' + (current - 1) + '"' + (current <= 1 ? ' disabled' : '') + '>السابق</button>' +
      '<span class="page-info">صفحة ' + current + ' من ' + total + '</span>' +
      '<button type="button" class="btn btn-secondary" data-page-kind="' + kind + '" data-page-val="' + (current + 1) + '"' + (current >= total ? ' disabled' : '') + '>التالي</button>'
    );
  }

  function renderGenderFilterPills(current, attrName) {
    return (
      '<button type="button" class="filter-pill' + (current === 'ALL' ? ' active' : '') + '" ' + attrName + '="ALL">الكل</button>' +
      '<button type="button" class="filter-pill' + (current === 'm' ? ' active' : '') + '" ' + attrName + '="m">الذكور</button>' +
      '<button type="button" class="filter-pill' + (current === 'f' ? ' active' : '') + '" ' + attrName + '="f">الإناث</button>'
    );
  }

  function matchesGenderFilter(item, gFilter) {
    if (gFilter === 'ALL') return true;
    return item.gender === gFilter;
  }

  function renderAlphaExplorer() {
    const bar = $('alphaFilterBar');
    let barHtml = renderGenderFilterPills(state.alphaGender, 'data-alpha-gender');
    barHtml += '<button type="button" class="filter-pill' + (state.alphaLetter === 'ALL' ? ' active' : '') + '" data-alpha="ALL">كل الحروف (' + namedPeople.length + ')</button>';
    for (const ch of ARABIC_ALPHABET) {
      const cnt = alphaCounts.get(ch) || 0;
      if (!cnt) continue;
      barHtml += '<button type="button" class="filter-pill' + (state.alphaLetter === ch ? ' active' : '') + '" data-alpha="' + ch + '">' + ch + ' (' + cnt + ')</button>';
    }
    bar.innerHTML = barHtml;

    const filtered = searchIndex.filter((item) =>
      matchesGenderFilter(item, state.alphaGender) &&
      (state.alphaLetter === 'ALL' || item.firstLetter === state.alphaLetter)
    );

    const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    if (state.alphaPage > totalPages) state.alphaPage = totalPages;
    const start = (state.alphaPage - 1) * PAGE_SIZE;
    $('alphaPeopleGrid').innerHTML = filtered.length
      ? filtered.slice(start, start + PAGE_SIZE).map(renderCompactPersonCard).join('')
      : '<div class="search-empty">لا توجد سجلات مطابقة لهذا الفلتر.</div>';
    $('alphaPagination').innerHTML = renderPagination(state.alphaPage, totalPages, 'alpha');
  }

  function renderGenExplorer() {
    const bar = $('genFilterBar');
    const gens = Array.from(genCounts.keys()).sort((a, b) => a - b);
    let barHtml = renderGenderFilterPills(state.genGender, 'data-gen-gender');
    barHtml += gens.map((g) =>
      '<button type="button" class="filter-pill' + (state.genFilter === g ? ' active' : '') + '" data-gen="' + g + '">الجيل ' + g + ' (' + genCounts.get(g) + ')</button>'
    ).join('');
    bar.innerHTML = barHtml;

    const filtered = searchIndex.filter((item) =>
      item.isRootTree &&
      item.generation === state.genFilter &&
      matchesGenderFilter(item, state.genGender)
    );
    const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    if (state.genPage > totalPages) state.genPage = totalPages;
    const start = (state.genPage - 1) * PAGE_SIZE;
    $('genPeopleGrid').innerHTML = filtered.length
      ? filtered.slice(start, start + PAGE_SIZE).map(renderCompactPersonCard).join('')
      : '<div class="search-empty">لا توجد سجلات مطابقة لهذا الفلتر.</div>';
    $('genPagination').innerHTML = renderPagination(state.genPage, totalPages, 'gen');
  }

  /* =========================================================
     6. ملف الفرد ومخطط الشجرة
     ========================================================= */
  function pickDefaultFamilyId(pid) {
    const fams = getDisplaySpouseFamilies(pid);
    return fams.length ? Number(fams[0].id) : null;
  }

  function openPerson(pid, opts = {}) {
    const id = Number(pid);
    const person = getPerson(id);
    if (!isVisible(person)) return;

    if (state.currentId && state.currentId !== id && !opts.fromBack) {
      state.history.push(state.currentId);
      if (state.history.length > 40) state.history.shift();
    }

    state.currentId = id;
    state.activeFamilyId = pickDefaultFamilyId(id);
    state.zoom = 1;
    state.expandedGrandchildren.clear();
    state.gcAutoInitDone = false;
    elBackBtn.disabled = state.history.length === 0;

    if (!opts.keepUrl) {
      try {
        if (location.hash !== '#person=' + id) history.pushState(null, '', '#person=' + id);
      } catch (_) { }
    }

    elHero.classList.add('compact');
    elExplorerSection.hidden = true;
    elSearchPageSection.hidden = true;
    elPersonWorkspace.hidden = false;
    closeSearchResults();
    elSearchInput.value = '';
    elSearchClear.hidden = true;

    renderIdentityCard(id);
    renderFamilyChart(id);
    renderLineageTimeline(id);
    renderRelativesDirectory(id);
    applyZoom(1);

    if (state.activeViewTab === 'chart') {
      requestAnimationFrame(() => centerChartOnFocus());
    }
    if (!opts.noScroll) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  function goHome() {
    state.currentId = null;
    state.activeFamilyId = null;
    elHero.classList.remove('compact');
    elPersonWorkspace.hidden = true;
    elSearchPageSection.hidden = true;
    elSearchInput.value = '';
    elSearchClear.hidden = true;
    elExplorerSection.hidden = false;
    closeSearchResults();
    try {
      if (location.hash) history.pushState(null, '', window.location.pathname + window.location.search);
    } catch (_) { }
    if (elChartViewport.classList.contains('fullscreen')) {
      toggleFullscreen(false);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function renderIdentityCard(pid) {
    const person = getPerson(pid);
    const chain = getPatrilinealChain(pid);
    const info = getPersonBranchInfo(pid);
    const spouseRoot = !info.isRootTree ? getSpouseRootInfo(pid) : null;
    const fullName = buildFullName(pid);
    const siblings = getSiblings(pid);
    const allSiblingsCount = siblings.full.length + siblings.half.length;
    const children = getAllChildren(pid);
    const spouseFams = getSpouseFamilies(pid);

    const gcSet = new Set();
    for (const c of children) {
      for (const gc of getAllChildren(c.id)) gcSet.add(Number(gc.id));
    }

    const gCls = isFemale(person) ? 'pill-gender-f' : isMale(person) ? 'pill-gender-m' : 'pill-id';
    let badgesHtml = '';
    if (info.isRootTree && info.root) {
      badgesHtml += '<span class="pill pill-root">من ذرية ' + escapeHtml(info.root.n) + '</span>';
      badgesHtml += '<span class="pill pill-gen">الجيل ' + info.generation + '</span>';
    } else if (spouseRoot) {
      badgesHtml += '<span class="pill pill-gen">' + (isFemale(person) ? 'زوجة في ذرية ' : 'زوج في ذرية ') + escapeHtml(spouseRoot.info.root.n) + '</span>';
    } else {
      badgesHtml += '<span class="pill pill-id">سجل خارج السلسلة الرئيسية</span>';
    }
    badgesHtml += '<span class="pill ' + gCls + '">' + genderLabel(person) + '</span>';
    badgesHtml += '<span class="pill pill-id">سجل #' + pid + '</span>';

    let lineageSectionHtml = '';
    if (info.isRootTree && info.root) {
      lineageSectionHtml += '<div class="lineage-row"><span class="lineage-row-label">يعود إلى الجد:</span>';
      lineageSectionHtml += '<button type="button" class="ancestor-link-pill gold" data-open-person="' + info.root.id + '">' + escapeHtml(info.root.n) + '</button>';
      for (const b of info.branches) {
        lineageSectionHtml += '<span class="lineage-arrow" aria-hidden="true">←</span>';
        lineageSectionHtml += '<button type="button" class="ancestor-link-pill" data-open-person="' + b.id + '">' + escapeHtml(b.label) + '</button>';
      }
      lineageSectionHtml += '</div>';
    } else if (spouseRoot) {
      lineageSectionHtml += '<div class="lineage-row"><span class="lineage-row-label">' + (isFemale(person) ? 'الزوج:' : 'الزوجة:') + '</span>';
      lineageSectionHtml += '<button type="button" class="ancestor-link-pill gold" data-open-person="' + spouseRoot.spouse.id + '">' + escapeHtml(spouseRoot.spouse.n) + '</button>';
      for (const b of spouseRoot.info.branches) {
        lineageSectionHtml += '<span class="lineage-arrow" aria-hidden="true">←</span>';
        lineageSectionHtml += '<button type="button" class="ancestor-link-pill" data-open-person="' + b.id + '">' + escapeHtml(b.label) + '</button>';
      }
      lineageSectionHtml += '</div>';
    }

    if (chain.length > 1) {
      const revChain = chain.slice().reverse();
      lineageSectionHtml += '<div class="breadcrumb-scroll" aria-label="سلسلة النسب من الجد الأعلى">';
      revChain.forEach((node, idx) => {
        const isLast = idx === revChain.length - 1;
        lineageSectionHtml += '<button type="button" class="crumb-btn' + (isLast ? ' current' : '') + '" data-open-person="' + node.id + '">' + escapeHtml(extractFirstName(node.n)) + '</button>';
        if (!isLast) lineageSectionHtml += '<span class="lineage-arrow" aria-hidden="true">‹</span>';
      });
      lineageSectionHtml += '</div>';
    }

    const mother = getParents(pid).mother;
    if (isNamed(mother)) {
      lineageSectionHtml +=
        '<div class="lineage-row"><span class="lineage-row-label">الأم:</span>' +
        '<button type="button" class="ancestor-link-pill" data-open-person="' + mother.id + '">' + escapeHtml(mother.n) + '</button>' +
        '</div>';
    }

    const namedSpousesCount = spouseFams.map((f) => getSpouseOfFamily(f, pid)).filter(isNamed).length;
    const sonsCount = children.filter(isMale).length;
    const daughtersCount = children.filter(isFemale).length;
    const metricsHtml =
      '<div class="id-metrics">' +
      '<span class="metric-pill">الإخوة والأخوات: <strong>' + allSiblingsCount + '</strong></span>' +
      (namedSpousesCount > 0 ? '<span class="metric-pill">' + (isFemale(person) ? 'الأزواج' : 'الزوجات') + ': <strong>' + namedSpousesCount + '</strong></span>' : '') +
      '<span class="metric-pill">الأبناء والبنات: <strong>' + children.length + '</strong>' +
      (children.length ? ' (' + sonsCount + ' ذ • ' + daughtersCount + ' أ)' : '') +
      '</span>' +
      '<span class="metric-pill">الأحفاد: <strong>' + gcSet.size + '</strong></span>' +
      '</div>';

    elIdentityCard.innerHTML =
      '<div class="id-top-badges">' + badgesHtml + '</div>' +
      '<h1 class="id-name">' + escapeHtml(person.n) + '</h1>' +
      '<div class="id-fullname-box">' +
      '<span class="id-fullname-label">الاسم الكامل المتصل</span>' +
      '<div class="id-fullname-text">' + escapeHtml(fullName || person.n) + '</div>' +
      '</div>' +
      (lineageSectionHtml ? '<div class="id-lineage-section">' + lineageSectionHtml + '</div>' : '') +
      metricsHtml;
  }

  function makeTreeNode(person, roleLabel, options = {}) {
    const kidsList = options.showKidBadge ? getAllChildren(person.id) : [];
    const meta = kidsList.length > 0 ? '<span class="node-meta">' + escapeHtml(pluralizeChildren(kidsList)) + '</span>' : '';
    const extraBtn = options.extraHtml || '';
    const gCls = genderClass(person);

    if (options.focus) {
      return (
        '<div class="tree-node ' + gCls + ' focus" id="focusTreeNode">' +
        '<span class="node-role">' + escapeHtml(roleLabel) + '</span>' +
        '<span class="node-name">' + escapeHtml(person.n) + '</span>' +
        meta +
        '</div>'
      );
    }

    const wrapCls = options.wrapClass ? 'node-wrap ' + options.wrapClass : 'node-wrap';
    return (
      '<div class="' + wrapCls + '">' +
      '<button type="button" class="tree-node ' + gCls + '" data-open-person="' + person.id + '">' +
      '<span class="node-role">' + escapeHtml(roleLabel) + '</span>' +
      '<span class="node-name">' + escapeHtml(person.n) + '</span>' +
      meta +
      '</button>' +
      extraBtn +
      '</div>'
    );
  }

  function makeSpouseSwitchButton(nextFamId, labelText) {
    return (
      '<button type="button" class="spouse-switch-btn" data-switch-spouse="' + nextFamId + '" title="' + escapeHtml(labelText) + '" aria-label="' + escapeHtml(labelText) + '">' +
      '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m7 16-4-4 4-4M3 12h18M17 8l4 4-4 4"/></svg>' +
      '</button>'
    );
  }

  function makeSpousePlaceholderNode(focusPerson, roleLabel, famIndex, switchBtnHtml) {
    const unnamed = isFemale(focusPerson) ? 'غير مسمّى' : 'غير مسمّاة';
    const wrapCls = switchBtnHtml ? 'node-wrap has-spouse-switch' : 'node-wrap';
    return (
      '<div class="' + wrapCls + '">' +
      '<div class="tree-node spouse-placeholder">' +
      '<span class="node-role">' + escapeHtml(roleLabel) + '</span>' +
      '<span class="node-name">' + unnamed + '</span>' +
      '<span class="node-meta">أسرة ' + (famIndex + 1) + '</span>' +
      '</div>' +
      switchBtnHtml +
      '</div>'
    );
  }

  function getActiveKidsForChart(pid) {
    const fams = getDisplaySpouseFamilies(pid);
    if (state.activeFamilyId === 'ALL' || !fams.length) {
      return getAllChildren(pid);
    }
    const famKids = getChildrenOfFamily(state.activeFamilyId);
    return fams.length === 1 ? getAllChildren(pid) : famKids;
  }

  function renderFamilyChart(pid) {
    const person = getPerson(pid);
    const { father, mother } = getParents(pid);
    const patParents = isNamed(father) ? getParents(father.id) : { father: null, mother: null };
    const matParents = isNamed(mother) ? getParents(mother.id) : { father: null, mother: null };
    const siblings = getSiblings(pid);
    const spouseFams = getDisplaySpouseFamilies(pid);
    const canSwitchSpouse = spouseFams.length > 1;

    // مبدّل الأزواج / الزوجات عند وجود أكثر من زواج
    if (canSwitchSpouse) {
      elSpouseSwitcher.hidden = false;
      elSpouseSwitcher.innerHTML =
        spouseFams.map((fam, idx) => {
          const sp = getSpouseOfFamily(fam, pid);
          const lbl = isNamed(sp) ? extractFirstName(sp.n) : ('أسرة ' + (idx + 1));
          const active = Number(fam.id) === Number(state.activeFamilyId);
          return '<button type="button" class="filter-pill' + (active ? ' active' : '') + '" data-family-id="' + fam.id + '">' +
            escapeHtml('مع ' + lbl) +
            ' (' + getChildrenOfFamily(fam.id).length + ')</button>';
        }).join('') +
        '<button type="button" class="filter-pill' + (state.activeFamilyId === 'ALL' ? ' active' : '') + '" data-family-id="ALL">الجميع (' + getAllChildren(pid).length + ')</button>';
    } else {
      elSpouseSwitcher.hidden = true;
      elSpouseSwitcher.innerHTML = '';
    }

    const activeFamIdx = state.activeFamilyId !== null && state.activeFamilyId !== undefined && state.activeFamilyId !== 'ALL'
      ? spouseFams.findIndex((f) => Number(f.id) === Number(state.activeFamilyId))
      : (spouseFams.length === 1 ? 0 : -1);
    const activeFam = activeFamIdx >= 0 ? spouseFams[activeFamIdx] : null;
    const activeSpouse = activeFam ? getSpouseOfFamily(activeFam, pid) : null;

    let html = '';

    // مستوى الأجداد والجدّات
    const gpNodes = [];
    if (isNamed(patParents.father)) gpNodes.push(makeTreeNode(patParents.father, 'جد (أب الأب)'));
    if (isNamed(patParents.mother)) gpNodes.push(makeTreeNode(patParents.mother, 'جدة (أم الأب)'));
    if (isNamed(matParents.father)) gpNodes.push(makeTreeNode(matParents.father, 'جد (أب الأم)'));
    if (isNamed(matParents.mother)) gpNodes.push(makeTreeNode(matParents.mother, 'جدة (أم الأم)'));

    if (gpNodes.length > 0) {
      html += '<div class="tree-level"><span class="tree-level-label">الأجداد والجدّات</span>' +
        '<div class="tree-row">' + gpNodes.join('') + '</div></div><div class="v-connector"></div>';
    }

    // مستوى الأب والأم
    const parentNodes = [];
    if (isNamed(father)) parentNodes.push(makeTreeNode(father, 'الأب', { showKidBadge: true }));
    if (isNamed(mother)) parentNodes.push(makeTreeNode(mother, 'الأم', { showKidBadge: true }));
    if (parentNodes.length > 0) {
      html += '<div class="tree-level"><span class="tree-level-label">' +
        (parentNodes.length === 2 ? 'الوالدان' : (isNamed(father) ? 'الأب' : 'الأم')) +
        '</span><div class="tree-row couple-row">' + parentNodes.join('') + '</div></div><div class="v-connector"></div>';
    }

    // مستوى الشخص المحدد + الزوج / الزوجة
    const focusNodes = [makeTreeNode(person, 'الشخص المحدد', { focus: true })];
    if (activeFam) {
      let switchBtnHtml = '';
      let roleText = spouseRoleLabel(person, activeSpouse);
      if (canSwitchSpouse) {
        const nextIdx = (activeFamIdx + 1) % spouseFams.length;
        const nextFam = spouseFams[nextIdx];
        const nextSp = getSpouseOfFamily(nextFam, pid);
        const switchLabel = isNamed(nextSp)
          ? ('التبديل إلى ' + spouseRoleLabel(person, nextSp) + ' ' + extractFirstName(nextSp.n) + ' (' + (nextIdx + 1) + '/' + spouseFams.length + ')')
          : ('التبديل إلى أسرة ' + (nextIdx + 1) + ' (' + (nextIdx + 1) + '/' + spouseFams.length + ')');
        switchBtnHtml = makeSpouseSwitchButton(nextFam.id, switchLabel);
        roleText += ' (' + (activeFamIdx + 1) + '/' + spouseFams.length + ')';
      }

      if (isNamed(activeSpouse)) {
        focusNodes.push(makeTreeNode(activeSpouse, roleText, {
          showKidBadge: true,
          wrapClass: canSwitchSpouse ? 'has-spouse-switch' : '',
          extraHtml: switchBtnHtml
        }));
      } else if (canSwitchSpouse) {
        focusNodes.push(makeSpousePlaceholderNode(person, roleText, activeFamIdx, switchBtnHtml));
      }
    }
    html += '<div class="tree-level"><span class="tree-level-label">الجيل الحالي</span>' +
      '<div class="tree-row couple-row">' + focusNodes.join('') + '</div></div>';

    // مستوى الأبناء والبنات
    const kids = getActiveKidsForChart(pid);
    if (kids.length > 0) {
      const kidsWithGC = kids.filter((k) => getAllChildren(k.id).length > 0);
      const totalGC = kidsWithGC.reduce((sum, k) => sum + getAllChildren(k.id).length, 0);
      if (!state.gcAutoInitDone) {
        state.gcAutoInitDone = true;
        if (totalGC > 0 && totalGC <= 12) {
          for (const k of kidsWithGC) state.expandedGrandchildren.add(Number(k.id));
        }
      }

      html += '<div class="v-connector"></div>';
      html += '<div class="tree-level">';
      html += '<span class="tree-level-label">الأبناء والبنات (' + kids.length + ')</span>';
      html += '<div class="tree-row branch-bar">';

      for (const child of kids) {
        const cid = Number(child.id);
        const gcs = getAllChildren(cid);
        const isExp = state.expandedGrandchildren.has(cid);
        const extra = gcs.length > 0
          ? '<button type="button" class="gc-toggle-btn" data-toggle-gc="' + cid + '">' +
          (isExp ? 'إخفاء الأحفاد' : 'عرض الأحفاد (' + gcs.length + ')') +
          '</button>'
          : '';
        html += '<div class="child-slot">' + makeTreeNode(child, childRoleLabel(child), { extraHtml: extra }) + '</div>';
      }
      html += '</div></div>';

      const shownGCParents = kidsWithGC.filter((k) => state.expandedGrandchildren.has(Number(k.id)));
      if (shownGCParents.length > 0) {
        html += '<div class="gc-wrap"><span class="tree-level-label">الأحفاد</span>';
        for (const parentKid of shownGCParents) {
          const gcs = getAllChildren(parentKid.id);
          html += '<div class="gc-group">';
          html += '<span class="gc-group-title">أولاد ' + escapeHtml(extractFirstName(parentKid.n)) + ' (' + gcs.length + ')</span>';
          html += '<div class="gc-row">';
          for (const gc of gcs) {
            html += makeTreeNode(gc, grandchildRoleLabel(gc), { showKidBadge: true });
          }
          html += '</div></div>';
        }
        html += '</div>';
      }
    }

    elChartCanvas.innerHTML = html;

    const allSibs = siblings.full.concat(siblings.half);
    if (allSibs.length > 0) {
      elSiblingsStrip.hidden = false;
      elSiblingsStrip.innerHTML =
        '<h3 class="siblings-title">الإخوة والأخوات (' + allSibs.length + ')</h3>' +
        '<div class="chips-wrap">' +
        allSibs.map((s) => {
          const isHalf = s.via.includes('من ');
          return '<button type="button" class="rel-chip ' + genderClass(s.person) + '" data-open-person="' + s.person.id + '">' +
            escapeHtml(s.person.n) +
            (isHalf ? ' <small>(' + escapeHtml(s.via) + ')</small>' : '') +
            '</button>';
        }).join('') +
        '</div>';
    } else {
      elSiblingsStrip.hidden = true;
      elSiblingsStrip.innerHTML = '';
    }
  }

  function applyZoom(val) {
    state.zoom = Math.max(0.55, Math.min(1.4, Math.round(val * 100) / 100));
    elChartCanvas.style.transform = state.zoom === 1 ? '' : 'scale(' + state.zoom + ')';
    elZoomLabel.textContent = Math.round(state.zoom * 100) + '%';
  }

  function centerChartOnFocus() {
    const node = $('focusTreeNode');
    if (!node) return;
    try {
      node.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' });
    } catch (_) {
      const vpRect = elChartViewport.getBoundingClientRect();
      const nRect = node.getBoundingClientRect();
      elChartViewport.scrollLeft += (nRect.left + nRect.width / 2) - (vpRect.left + vpRect.width / 2);
      elChartViewport.scrollTop += (nRect.top + nRect.height / 2) - (vpRect.top + vpRect.height / 2);
    }
  }

  function toggleFullscreen(force) {
    const shouldOn = typeof force === 'boolean' ? force : !elChartViewport.classList.contains('fullscreen');
    elChartViewport.classList.toggle('fullscreen', shouldOn);
    document.body.style.overflow = shouldOn ? 'hidden' : '';

    const fsBtn = $('fullscreenTreeBtn');
    if (fsBtn) fsBtn.setAttribute('aria-pressed', String(shouldOn));
    let closeBtn = $('fullscreenCloseFloating');
    if (shouldOn) {
      if (!closeBtn) {
        closeBtn = document.createElement('button');
        closeBtn.id = 'fullscreenCloseFloating';
        closeBtn.type = 'button';
        closeBtn.className = 'btn btn-primary fullscreen-close-btn no-print';
        closeBtn.textContent = 'إغلاق ملء الشاشة';
        closeBtn.addEventListener('click', () => toggleFullscreen(false));
        document.body.appendChild(closeBtn);
      }
      requestAnimationFrame(() => centerChartOnFocus());
    } else if (closeBtn) {
      closeBtn.remove();
    }
  }

  function renderLineageTimeline(pid) {
    const rev = getPatrilinealChain(pid).slice().reverse();
    const { mother } = getParents(pid);

    if (!rev.length) {
      elLineageContainer.innerHTML = '<p>لا توجد سلسلة نسب أبوية مسجلة.</p>';
      return;
    }

    let html = '<ol class="timeline-list">';
    rev.forEach((node, idx) => {
      const nid = Number(node.id);
      const isRoot = idx === 0 && nid === ROOT_ID;
      const isSelf = nid === Number(pid);
      const branchLbl = BRANCH_MAP.get(nid);
      const itemCls = ['timeline-item'];
      if (isRoot) itemCls.push('is-root');
      else if (isSelf) itemCls.push('is-self');
      else if (branchLbl) itemCls.push('is-branch');

      const tag = isSelf
        ? 'الشخص المحدد'
        : isRoot
          ? 'الجد الأكبر'
          : branchLbl
            ? branchLbl
            : (rev[0] && Number(rev[0].id) === ROOT_ID ? 'الجيل ' + (idx + 1) : 'الأصل #' + (idx + 1));

      html +=
        '<li class="' + itemCls.join(' ') + '">' +
        '<span class="timeline-dot" aria-hidden="true">' + (idx + 1) + '</span>' +
        (isSelf
          ? '<div class="timeline-card"><span class="timeline-name">' + escapeHtml(node.n) + '</span><span class="timeline-tag">' + escapeHtml(tag) + '</span></div>'
          : '<button type="button" class="timeline-card" data-open-person="' + nid + '"><span class="timeline-name">' + escapeHtml(node.n) + '</span><span class="timeline-tag">' + escapeHtml(tag) + '</span></button>'
        ) +
        '</li>';
    });
    html += '</ol>';

    if (isNamed(mother)) {
      html +=
        '<div class="family-subgroup" style="margin-top:16px">' +
        '<div class="family-subgroup-title">من جهة الأم: ' +
        '<button type="button" class="rel-chip female" data-open-person="' + mother.id + '">' + escapeHtml(mother.n) + '</button>' +
        '</div></div>';
    }

    elLineageContainer.innerHTML = html;
  }

  function renderRelativesDirectory(pid) {
    const person = getPerson(pid);
    const { father, mother } = getParents(pid);
    const siblings = getSiblings(pid);
    const spouseFams = getSpouseFamilies(pid);
    const allChildren = getAllChildren(pid);

    function chipList(list) {
      if (!list.length) return '<span class="pc-sub">لا يوجد سجلات مضافة.</span>';
      return '<div class="chips-wrap">' + list.map((entry) => {
        const p = entry.person || entry;
        const note = entry.via && entry.via.includes('من ') ? ' <small>(' + escapeHtml(entry.via) + ')</small>' : '';
        return '<button type="button" class="rel-chip ' + genderClass(p) + '" data-open-person="' + p.id + '">' + escapeHtml(p.n) + note + '</button>';
      }).join('') + '</div>';
    }

    const parentsList = [];
    if (isNamed(father)) parentsList.push(father);
    if (isNamed(mother)) parentsList.push(mother);

    let html = '<div class="rel-grid">';
    html += '<section class="rel-card"><h3>الوالدان</h3>' + chipList(parentsList) + '</section>';
    html += '<section class="rel-card"><h3>الإخوة والأخوات <span class="count-pill">' + (siblings.full.length + siblings.half.length) + '</span></h3>';
    if (siblings.full.length) {
      html += chipList(siblings.full);
    } else if (!siblings.half.length) {
      html += '<span class="pc-sub">لا يوجد سجلات مضافة.</span>';
    }
    if (siblings.half.length) {
      html += '<div class="family-subgroup" style="margin-top:10px"><div class="family-subgroup-title">إخوة وأخوات من أحد الوالدين</div>' + chipList(siblings.half) + '</div>';
    }
    html += '</section>';

    // الأزواج / الزوجات والأبناء والبنات
    html += '<section class="rel-card full-span"><h3>' +
      (isFemale(person) ? 'الأزواج والأبناء والبنات' : 'الزوجات والأبناء والبنات') +
      ' <span class="count-pill">' + allChildren.length + '</span></h3>';
    if (spouseFams.length) {
      for (const fam of spouseFams) {
        const sp = getSpouseOfFamily(fam, pid);
        const fKids = getChildrenOfFamily(fam.id);
        if (!isNamed(sp) && !fKids.length) continue;
        html += '<div class="family-subgroup">';
        html += '<div class="family-subgroup-title">' +
          (isNamed(sp)
            ? escapeHtml(spouseRoleLabel(person, sp)) + ': <button type="button" class="rel-chip ' + genderClass(sp) + '" data-open-person="' + sp.id + '">' + escapeHtml(sp.n) + '</button>'
            : 'أبناء وبنات (الطرف الآخر غير مسمّى)') +
          ' <span class="count-pill">' + fKids.length + '</span></div>';
        html += chipList(fKids);
        html += '</div>';
      }
    } else {
      html += chipList(allChildren);
    }
    html += '</section>';

    const gcEntries = [];
    for (const c of allChildren) {
      const gcs = getAllChildren(c.id);
      if (gcs.length) gcEntries.push({ parent: c, kids: gcs });
    }
    if (gcEntries.length) {
      const totalGc = gcEntries.reduce((s, e) => s + e.kids.length, 0);
      html += '<section class="rel-card full-span"><h3>الأحفاد <span class="count-pill">' + totalGc + '</span></h3>';
      for (const e of gcEntries) {
        html += '<div class="family-subgroup">';
        html += '<div class="family-subgroup-title">أولاد <button type="button" class="rel-chip ' + genderClass(e.parent) + '" data-open-person="' + e.parent.id + '">' + escapeHtml(e.parent.n) + '</button></div>';
        html += chipList(e.kids);
        html += '</div>';
      }
      html += '</section>';
    }

    html += '</div>';
    elRelativesContainer.innerHTML = html;
  }

  /* =========================================================
     7. التصدير والمشاركة (TXT / SVG / PNG / PDF / Share)
     ========================================================= */
  function downloadPersonTxt(pid) {
    const p = getPerson(pid);
    if (!p) return;
    const info = getPersonBranchInfo(pid);
    const chain = getPatrilinealChain(pid);
    const { father, mother } = getParents(pid);
    const sibs = getSiblings(pid);
    const sonsDaughters = getAllChildren(pid);
    const names = (l) => (l.length ? l.map((c) => c.n).join('، ') : 'لا يوجد');

    const lines = [
      '========================================',
      'أرشيف عشيرة الحدادين — الأردن والمهجر',
      '========================================',
      '',
      'رقم السجل: #' + pid,
      'الاسم المسجّل: ' + p.n,
      'الاسم الكامل المتصل: ' + buildFullName(pid),
      'الجنس: ' + genderLabel(p)
    ];
    if (info.isRootTree && info.root) {
      lines.push('الجيل: ' + info.generation);
      lines.push('الجد الأكبر: ' + info.root.n);
      if (info.branches.length) lines.push('الفروع / الأجداد: ' + info.branches.map((b) => b.label).join(' ← '));
    }
    if (chain.length > 1) {
      lines.push('', 'سلسلة النسب:');
      chain.slice().reverse().forEach((n, i) => lines.push('  ' + (i + 1) + '. ' + n.n));
    }
    lines.push('', 'الأب: ' + (isNamed(father) ? father.n : 'غير مسجّل'));
    lines.push('الأم: ' + (isNamed(mother) ? mother.n : 'غير مسجّلة'));
    lines.push('الإخوة والأخوات الأشقاء: ' + names(sibs.full.map((x) => x.person)));
    if (sibs.half.length) {
      lines.push('الإخوة والأخوات من أحد الوالدين: ' + sibs.half.map((x) => x.person.n + ' (' + x.via + ')').join('، '));
    }
    const spouses = getSpouseFamilies(pid).map((f) => getSpouseOfFamily(f, pid)).filter(isNamed);
    if (spouses.length) {
      lines.push((isFemale(p) ? 'الأزواج: ' : 'الزوجات: ') + names(spouses));
    }
    lines.push('الأبناء والبنات: ' + names(sonsDaughters));
    for (const c of sonsDaughters) {
      const gcs = getAllChildren(c.id);
      if (gcs.length) lines.push('أحفاد من ' + c.n + ': ' + names(gcs));
    }

    triggerFileDownload('\uFEFF' + lines.join('\n'), 'نسب_' + safeFileSlug(p.n) + '.txt', 'text/plain;charset=utf-8');
    showToast('تم تحميل بطاقة النسب بصيغة TXT');
  }

  function buildPersonTreeSvg(pid) {
    const p = getPerson(pid);
    if (!p) return null;
    const info = getPersonBranchInfo(pid);
    const { father, mother } = getParents(pid);
    const patParents = isNamed(father) ? getParents(father.id) : { father: null, mother: null };
    const matParents = isNamed(mother) ? getParents(mother.id) : { father: null, mother: null };
    const spouseFams = getDisplaySpouseFamilies(pid);
    const activeFam = state.activeFamilyId !== null && state.activeFamilyId !== undefined && state.activeFamilyId !== 'ALL'
      ? (familiesById.get(Number(state.activeFamilyId)) || null)
      : (spouseFams.length === 1 ? spouseFams[0] : null);
    const activeSpouse = activeFam ? getSpouseOfFamily(activeFam, pid) : null;
    const kids = getActiveKidsForChart(pid);
    const sibs = getSiblings(pid);
    const allSibs = sibs.full.concat(sibs.half).map((x) => x.person);
    const gcLists = kids.map((k) => (state.expandedGrandchildren.has(Number(k.id)) ? getAllChildren(k.id) : []));

    const hasPatGP = isNamed(patParents.father) || isNamed(patParents.mother);
    const hasMatGP = isNamed(matParents.father) || isNamed(matParents.mother);
    const gpTotal = (isNamed(patParents.father) ? 1 : 0) + (isNamed(patParents.mother) ? 1 : 0) +
      (isNamed(matParents.father) ? 1 : 0) + (isNamed(matParents.mother) ? 1 : 0);

    const nodeW = 190;
    const gap = 18;
    const width = Math.max(820, kids.length * (nodeW + gap) + 80, gpTotal * (nodeW + gap) + 120, Math.min(3, allSibs.length) * 210 + 120);
    const cx = width / 2;

    function svgText(x, y, text, size, weight, fill) {
      return '<text x="' + x + '" y="' + y + '" text-anchor="middle" direction="rtl" font-family="IBM Plex Sans Arabic, Tahoma, Arial, sans-serif" font-size="' + size + '" font-weight="' + weight + '" fill="' + fill + '">' + escapeHtml(text) + '</text>';
    }
    function trunc(str, max) {
      return str && str.length > max ? str.slice(0, max - 1) + '…' : (str || 'غير مسجّل');
    }
    function svgBox(x, y, w, h, fill, stroke, role, name, strokeW, textFill) {
      return '<rect x="' + (x - w / 2) + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="12" fill="' + fill + '" stroke="' + stroke + '" stroke-width="' + (strokeW || 1.6) + '"/>' +
        svgText(x, y + 23, role, 11.5, 700, '#55615B') +
        svgText(x, y + 48, trunc(name, 26), 14, 700, textFill || '#1B3B2F');
    }

    const body = [];
    const link = (x1, y1, x2, y2, color) => body.push('<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" stroke="' + (color || '#4F84A1') + '" stroke-width="2"/>');
    function personBox(x, y, role, person) {
      if (isFemale(person)) body.push(svgBox(x, y, nodeW, 68, '#FDF1F3', '#CFA0AA', role, person.n, 1.6, '#6E2D3C'));
      else if (isMale(person)) body.push(svgBox(x, y, nodeW, 68, '#F1F7FA', '#8CB6CC', role, person.n, 1.6, '#183E52'));
      else body.push(svgBox(x, y, nodeW, 68, '#F3F8F4', '#96BFA1', role, person.n, 1.6, '#274A33'));
    }

    let curY = 140;
    const hasBothParents = isNamed(father) && isNamed(mother);
    const fatherX = hasBothParents ? (hasPatGP && hasMatGP ? cx + 220 : cx + 110) : cx;
    const motherX = hasBothParents ? (hasPatGP && hasMatGP ? cx - 220 : cx - 110) : cx;

    if (hasPatGP || hasMatGP) {
      const gpY = curY;
      if (hasPatGP) {
        const both = isNamed(patParents.father) && isNamed(patParents.mother);
        if (isNamed(patParents.father)) personBox(both ? fatherX + 100 : fatherX, gpY, 'جد (أب الأب)', patParents.father);
        if (isNamed(patParents.mother)) personBox(both ? fatherX - 100 : fatherX, gpY, 'جدة (أم الأب)', patParents.mother);
        if (both) link(fatherX - 5, gpY + 34, fatherX + 5, gpY + 34, '#9EB0A6');
        link(fatherX, gpY + (both ? 34 : 68), fatherX, gpY + 100, '#9EB0A6');
      }
      if (hasMatGP) {
        const both = isNamed(matParents.father) && isNamed(matParents.mother);
        if (isNamed(matParents.father)) personBox(both ? motherX + 100 : motherX, gpY, 'جد (أب الأم)', matParents.father);
        if (isNamed(matParents.mother)) personBox(both ? motherX - 100 : motherX, gpY, 'جدة (أم الأم)', matParents.mother);
        if (both) link(motherX - 5, gpY + 34, motherX + 5, gpY + 34, '#9EB0A6');
        link(motherX, gpY + (both ? 34 : 68), motherX, gpY + 100, '#9EB0A6');
      }
      curY += 100;
    }

    if (isNamed(father) || isNamed(mother)) {
      if (isNamed(father)) personBox(fatherX, curY, 'الأب', father);
      if (isNamed(mother)) personBox(motherX, curY, 'الأم', mother);
      if (hasBothParents) {
        link(motherX + nodeW / 2, curY + 34, fatherX - nodeW / 2, curY + 34, '#B88E46');
        link(cx, curY + 34, cx, curY + 100, '#9EB0A6');
      } else {
        link(cx, curY + 68, cx, curY + 100, '#9EB0A6');
      }
      curY += 100;
    }

    if (isNamed(activeSpouse)) {
      body.push(svgBox(cx + 125, curY, 220, 76, '#FBF4E4', '#B88E46', 'الشخص المحدد', p.n, 2.5));
      personBox(cx - 125, curY + 4, spouseRoleLabel(p, activeSpouse), activeSpouse);
      link(cx - 30, curY + 38, cx + 15, curY + 38, '#B88E46');
    } else {
      body.push(svgBox(cx, curY, 230, 76, '#FBF4E4', '#B88E46', 'الشخص المحدد', p.n, 2.5));
    }
    curY += 76;

    if (kids.length) {
      const barY = curY + 34;
      const kidsY = curY + 64;
      const startX = cx + ((kids.length - 1) * (nodeW + gap)) / 2;
      link(cx, isNamed(activeSpouse) ? curY - 38 : curY, cx, barY);
      if (kids.length > 1) link(startX, barY, startX - (kids.length - 1) * (nodeW + gap), barY);

      let bottomY = kidsY + 68;
      kids.forEach((k, n) => {
        const kx = startX - n * (nodeW + gap);
        link(kx, barY, kx, kidsY);
        personBox(kx, kidsY, childRoleLabel(k), k);
        gcLists[n].forEach((gc, m) => {
          const gy = kidsY + 80 + m * 80;
          link(kx, gy - 12, kx, gy);
          personBox(kx, gy, grandchildRoleLabel(gc), gc);
          bottomY = Math.max(bottomY, gy + 68);
        });
      });
      curY = bottomY;
    }

    if (allSibs.length) {
      curY += 56;
      body.push(svgText(cx, curY - 14, 'الإخوة والأخوات (' + allSibs.length + ')', 15, 700, '#1B3B2F'));
      allSibs.forEach((b, n) => {
        const row = Math.floor(n / 3);
        const col = n % 3;
        const inRow = Math.min(3, allSibs.length - row * 3);
        const bx = cx + ((inRow - 1) / 2 - col) * 210;
        personBox(bx, curY + row * 80, isFemale(b) ? 'أخت' : 'أخ', b);
      });
      curY += Math.ceil(allSibs.length / 3) * 80 - 12;
    }

    const height = curY + 56;
    const parts = [
      '<svg xmlns="http://www.w3.org/2000/svg" xml:lang="ar" width="' + width + '" height="' + height + '" viewBox="0 0 ' + width + ' ' + height + '">',
      '<rect width="' + width + '" height="' + height + '" fill="#F6F3EC"/>',
      '<rect x="16" y="16" width="' + (width - 32) + '" height="' + (height - 32) + '" rx="18" fill="#FFFFFF" stroke="#B88E46" stroke-width="2"/>',
      svgText(cx, 54, 'أرشيف عشيرة الحدادين — الأردن والمهجر', 20, 700, '#1B3B2F'),
      svgText(cx, 80, trunc(buildFullName(pid) || p.n, 76), 13.5, 600, '#55615B')
    ];
    if (info.isRootTree && info.root) {
      const br = info.branches.length ? ' • الفرع: ' + info.branches[info.branches.length - 1].label : '';
      parts.push(svgText(cx, 102, 'الجيل ' + info.generation + ' من ' + info.root.n + br, 12.5, 600, '#7C5B1F'));
    } else {
      parts.push(svgText(cx, 102, genderLabel(p) + ' • سجل رقم #' + pid, 12.5, 600, '#7C5B1F'));
    }
    parts.push('<line x1="60" y1="118" x2="' + (width - 60) + '" y2="118" stroke="#DDD7C8" stroke-width="1.2"/>');
    parts.push(body.join('\n'));
    parts.push(svgText(cx, height - 26, 'أرشيف عشيرة الحدادين • رقم السجل #' + pid, 11, 500, '#6E7872'));
    parts.push('</svg>');

    return { svg: parts.join('\n'), width, height, slug: safeFileSlug(p.n) };
  }

  function downloadPersonSvg(pid) {
    const built = buildPersonTreeSvg(pid);
    if (!built) return;
    triggerFileDownload(built.svg, 'شجرة_' + built.slug + '.svg', 'image/svg+xml;charset=utf-8');
    showToast('تم تحميل مخطط الشجرة بصيغة SVG');
  }

  function svgToPngBlob(svg, width, height) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        try {
          const maxDim = 4096;
          const maxPixels = 12000000;
          let scale = Math.min(2, maxDim / Math.max(width, height));
          if (width * height * scale * scale > maxPixels) {
            scale = Math.sqrt(maxPixels / (width * height));
          }
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(width * scale));
          canvas.height = Math.max(1, Math.round(height * scale));
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#F6F3EC';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          canvas.toBlob((blob) => {
            if (blob) resolve(blob);
            else reject(new Error('toBlob failed'));
          }, 'image/png');
        } catch (err) {
          reject(err);
        }
      };
      img.onerror = () => reject(new Error('SVG load failed'));
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    });
  }

  async function downloadPersonPng(pid) {
    const built = buildPersonTreeSvg(pid);
    if (!built) return;
    try {
      const blob = await svgToPngBlob(built.svg, built.width, built.height);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'شجرة_' + built.slug + '.png';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      showToast('تم تحميل صورة الشجرة بصيغة PNG');
    } catch (_) {
      showToast('تعذّر إنشاء صورة PNG');
    }
  }

  async function sharePerson(pid) {
    const p = getPerson(pid);
    if (!p) return showToast('افتح صفحة شخص أولًا');
    const url = getPersonUrl(pid);
    if (navigator.share) {
      try {
        await navigator.share({
          title: p.n + ' | أرشيف عشيرة الحدادين',
          text: 'شجرة نسب: ' + (buildFullName(pid) || p.n),
          url
        });
        return;
      } catch (err) {
        if (err && err.name === 'AbortError') return;
      }
    }
    copyText(url, 'تم نسخ رابط الشخص للمشاركة');
  }

  async function sharePersonPng(pid) {
    const built = buildPersonTreeSvg(pid);
    if (!built) return;
    const filename = 'شجرة_' + built.slug + '.png';
    try {
      const blob = await svgToPngBlob(built.svg, built.width, built.height);
      const file = new File([blob], filename, { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({
            files: [file],
            title: 'شجرة ' + getPerson(pid).n,
            text: buildFullName(pid) || getPerson(pid).n
          });
          return;
        } catch (err) {
          if (err && err.name === 'AbortError') return;
        }
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      showToast('المتصفح لا يدعم مشاركة الملفات مباشرة — تم تنزيل PNG لإرسالها');
    } catch (_) {
      showToast('تعذّر تجهيز صورة الشجرة للمشاركة');
    }
  }

  /* =========================================================
     8. حاسبة القرابة (جهة الأب والأم + الزوجية)
     ========================================================= */
  function areSpouses(idA, idB) {
    const a = Number(idA);
    const b = Number(idB);
    return getSpouseFamilies(a).some((f) => Number(f.f) === b || Number(f.m) === b);
  }

  function getAncestorDistances(startId) {
    const map = new Map();
    const startNode = getPerson(startId);
    if (!startNode) return map;
    const queue = [{ id: Number(startId), path: [startNode] }];
    map.set(Number(startId), { dist: 0, path: [startNode] });

    while (queue.length) {
      const { id, path } = queue.shift();
      const { father, mother } = getParents(id);
      const parents = [];
      if (father) parents.push(father);
      if (mother) parents.push(mother);
      for (const par of parents) {
        const pid = Number(par.id);
        if (map.has(pid)) continue;
        const nextPath = path.concat(par);
        map.set(pid, { dist: nextPath.length - 1, path: nextPath });
        queue.push({ id: pid, path: nextPath });
      }
    }
    return map;
  }

  function describeRelationWithPaths(pathA, pathB) {
    const pA = pathA[0];
    const pB = pathB[0];
    const da = pathA.length - 1;
    const db = pathB.length - 1;
    const fB = isFemale(pB);
    const poss = isFemale(pA) ? 'ها' : 'ه';

    if (da === 1 && db === 0) return fB ? 'أم' + poss : 'أبو' + poss;
    if (da === 0 && db === 1) return fB ? 'ابنت' + poss : 'ابن' + poss;

    if (da === 2 && db === 0) {
      const side = isFemale(pathA[1]) ? 'الأم' : 'الأب';
      return (fB ? 'جدت' + poss + ' (' + (fB ? 'أم ' : 'أب ') : 'جد' + poss + ' (أب ') + side + ')';
    }
    if (da === 0 && db === 2) {
      const via = isFemale(pathB[1]) ? 'البنت' : 'الابن';
      return (fB ? 'حفيدت' + poss + ' (ابنة ' : 'حفيد' + poss + ' (ابن ') + via + ')';
    }
    if (da === 3 && db === 0) {
      return (fB ? 'جدة ' : 'جد ') + (isFemale(pathA[1]) ? 'أم' + poss : 'أبي' + poss);
    }
    if (da === 0 && db === 3) {
      return (fB ? 'ابنة حفيد' + poss : 'ابن حفيد' + poss);
    }

    if (da === 1 && db === 1) {
      const sameFam = Boolean(pA.pf && pB.pf && Number(pA.pf) === Number(pB.pf));
      const sameDad = getFatherId(pA) && getFatherId(pA) === getFatherId(pB);
      const sameMom = getMotherId(pA) && getMotherId(pA) === getMotherId(pB);
      const base = fB ? 'أخت' + poss : 'أخو' + poss;
      if (sameFam || (sameDad && sameMom)) return base + (fB ? ' (شقيقة)' : ' (شقيق)');
      if (sameDad) return base + ' (من الأب)';
      if (sameMom) return base + ' (من الأم)';
      return base;
    }

    if (da === 2 && db === 1) {
      const viaMom = isFemale(pathA[1]);
      if (viaMom) return (fB ? 'خالت' + poss : 'خال' + poss);
      return (fB ? 'عمت' + poss : 'عم' + poss);
    }
    if (da === 1 && db === 2) {
      const viaSis = isFemale(pathB[1]);
      const sib = viaSis ? 'أخت' + poss : (isFemale(pA) ? 'أخيها' : 'أخيه');
      return (fB ? 'ابنة ' : 'ابن ') + sib;
    }

    if (da === 2 && db === 2) {
      const aMom = isFemale(pathA[1]);
      const bFem = isFemale(pathB[1]);
      const u = aMom ? (bFem ? 'خالت' : 'خال') : (bFem ? 'عمت' : 'عم');
      return (fB ? 'ابنة ' : 'ابن ') + u + poss;
    }

    if (da === 3 && db === 1) {
      const parLbl = isFemale(pathA[1]) ? 'أم' + poss : (isFemale(pA) ? 'أبيها' : 'أبيه');
      const u = isFemale(pathA[2]) ? (fB ? 'خالة ' : 'خال ') : (fB ? 'عمة ' : 'عم ');
      return u + parLbl;
    }
    if (da === 1 && db === 3) {
      const sib = isFemale(pathB[2]) ? 'أخت' + poss : (isFemale(pA) ? 'أخيها' : 'أخيه');
      return (fB ? 'حفيدة ' : 'حفيد ') + sib;
    }

    if (da === 3 && db === 2) {
      const parLbl = isFemale(pathA[1]) ? 'أم' + poss : (isFemale(pA) ? 'أبيها' : 'أبيه');
      const u = isFemale(pathA[2]) ? (isFemale(pathB[1]) ? 'خالة ' : 'خال ') : (isFemale(pathB[1]) ? 'عمة ' : 'عم ');
      return (fB ? 'ابنة ' : 'ابن ') + u + parLbl;
    }
    if (da === 2 && db === 3) {
      const u = isFemale(pathA[1]) ? (isFemale(pathB[2]) ? 'خالت' : 'خال') : (isFemale(pathB[2]) ? 'عمت' : 'عم');
      return (fB ? 'ابنة ' : 'ابن ') + (isFemale(pathB[1]) ? 'ابنة ' : 'ابن ') + u + poss;
    }

    if (db === 0) return (fB ? 'جدة عليا' : 'جد أعلى') + ' (قبله بـ ' + formatArabicGens(da) + ')';
    if (da === 0) return 'من الذرية المباشرة (بعده بـ ' + formatArabicGens(db) + ')';
    if (da === db) return (fB ? 'ابنة عم/خال من الدرجة ' : 'ابن عم/خال من الدرجة ') + (da - 1);
    return fB ? 'قريبة عبر أصل مشترك' : 'قريب عبر أصل مشترك';
  }

  function computeKinship(idA, idB) {
    if (Number(idA) === Number(idB)) return { same: true };
    const spouses = areSpouses(idA, idB);

    const mapA = getAncestorDistances(idA);
    const mapB = getAncestorDistances(idB);
    let best = null;

    for (const [ancId, infoA] of mapA.entries()) {
      if (!mapB.has(ancId)) continue;
      const infoB = mapB.get(ancId);
      const total = infoA.dist + infoB.dist;
      const maxD = Math.max(infoA.dist, infoB.dist);
      if (
        !best ||
        total < best.total ||
        (total === best.total && maxD < best.maxD)
      ) {
        best = {
          lca: getPerson(ancId),
          da: infoA.dist,
          db: infoB.dist,
          total,
          maxD,
          pathA: infoA.path,
          pathB: infoB.path
        };
      }
    }

    if (!best) {
      return spouses ? { spouses: true, blood: false } : { none: true };
    }

    return {
      spouses,
      blood: true,
      lca: best.lca,
      da: best.da,
      db: best.db,
      bToA: describeRelationWithPaths(best.pathA, best.pathB),
      aToB: describeRelationWithPaths(best.pathB, best.pathA),
      pathA: best.pathA.slice().reverse(),
      pathB: best.pathB.slice().reverse()
    };
  }

  const elKinInputA = $('kinInputA');
  const elKinInputB = $('kinInputB');
  const elKinResultsA = $('kinResultsA');
  const elKinResultsB = $('kinResultsB');
  const elKinOutput = $('kinOutput');
  const elKinUseCurrent = $('kinUseCurrentBtn');
  const kinState = { a: null, b: null };

  function renderKinDropdown(slot, query) {
    const box = slot === 'a' ? elKinResultsA : elKinResultsB;
    const trimmed = query.trim();
    if (!trimmed) {
      box.hidden = true;
      box.innerHTML = '';
      return;
    }
    const { items } = runSearch(trimmed, 16);
    if (!items.length) {
      box.innerHTML = '<div class="kin-empty">لا توجد نتائج مطابقة</div>';
      box.hidden = false;
      return;
    }
    box.innerHTML = items.map((it) => {
      const meta = buildItemMeta(it);
      meta.push(getBadgeLabel(it));
      return (
        '<button type="button" role="option" class="kin-option ' + genderClass(it.person) + '" data-kin-slot="' + slot + '" data-kin-id="' + it.id + '">' +
        '<strong>' + escapeHtml(it.person.n) + '</strong>' +
        '<small>' + escapeHtml(meta.join(' • ')) + '</small>' +
        '</button>'
      );
    }).join('');
    box.hidden = false;
  }

  function renderKinPath(label, path) {
    return (
      '<div class="kin-path-row">' +
      '<span class="kin-path-label">' + escapeHtml(label) + ':</span>' +
      '<span class="kin-path-chain">' +
      path.map((n, i) => '<span class="kin-path-node' + (i === path.length - 1 ? ' is-end' : '') + '">' + escapeHtml(isNamed(n) ? extractFirstName(n.n) : 'غير مسمّى') + '</span>').join('<span aria-hidden="true"> ← </span>') +
      '</span></div>'
    );
  }

  function updateKinshipOutput() {
    if (!kinState.a || !kinState.b) {
      elKinOutput.innerHTML = '<p class="kin-placeholder">ابحث واختر شخصين من القائمة لعرض الجد المشترك وصلة القرابة بينهما.</p>';
      return;
    }
    const res = computeKinship(kinState.a, kinState.b);
    if (res.same) {
      elKinOutput.innerHTML = '<p class="kin-placeholder">اخترت الشخص نفسه في الخانتين.</p>';
      return;
    }
    const pA = getPerson(kinState.a);
    const pB = getPerson(kinState.b);
    const spouseBadge = res.spouses
      ? '<span class="kin-badge">' + escapeHtml(spouseRoleLabel(pA, pB)) + '</span> '
      : '';

    if (res.none) {
      elKinOutput.innerHTML = '<p class="kin-placeholder">لا يوجد أصل مشترك مسجّل بينهما.</p>';
      return;
    }
    if (!res.blood && res.spouses) {
      elKinOutput.innerHTML =
        '<div class="kin-result-head">' +
        spouseBadge +
        '<p class="kin-main-text">تربطهما <strong>صلة زواج</strong> (' + escapeHtml(spouseRoleLabel(pA, pB)) + ').</p>' +
        '<p class="kin-sub-text">لا يوجد جد أو جدة مشتركان مسجّلان بينهما.</p>' +
        '</div>';
      return;
    }

    const lcaName = isNamed(res.lca) ? res.lca.n : 'أصل غير مسمّى';
    const lcaBtn = isNamed(res.lca)
      ? '<button type="button" class="ancestor-link-pill gold" data-open-person="' + res.lca.id + '">' + escapeHtml(lcaName) + '</button>'
      : '<span class="ancestor-link-pill">' + escapeHtml(lcaName) + '</span>';

    elKinOutput.innerHTML =
      '<div class="kin-result-head">' +
      '<div>' + spouseBadge + '<span class="kin-badge">' + escapeHtml(res.bToA) + '</span></div>' +
      '<p class="kin-main-text"><strong>' + escapeHtml(pB.n) + '</strong> بالنسبة لـ <strong>' + escapeHtml(pA.n) + '</strong>: ' + escapeHtml(res.bToA) +
      (res.spouses ? ' (وكذلك ' + escapeHtml(spouseRoleLabel(pA, pB)) + ')' : '') + '</p>' +
      '<p class="kin-sub-text">والعكس (' + escapeHtml(pA.n) + ' بالنسبة لـ ' + escapeHtml(pB.n) + '): ' + escapeHtml(res.aToB) + '</p>' +
      '</div>' +
      '<div class="kin-lca">' +
      '<span>الأصل المشترك:</span>' +
      lcaBtn +
      '<small>(بُعد الأول: ' + formatArabicGens(res.da) + ' • بُعد الثاني: ' + formatArabicGens(res.db) + ')</small>' +
      '</div>' +
      '<div class="kin-paths">' +
      renderKinPath(extractFirstName(pA.n), res.pathA) +
      renderKinPath(extractFirstName(pB.n), res.pathB) +
      '</div>';
  }

  function setKinSlot(slot, id) {
    const numId = Number(id);
    if (!isVisible(getPerson(numId))) return;
    kinState[slot] = numId;
    (slot === 'a' ? elKinInputA : elKinInputB).value = buildFullName(numId) || getPerson(numId).n;
    (slot === 'a' ? elKinResultsA : elKinResultsB).hidden = true;
    updateKinshipOutput();
  }

  function openKinshipModal() {
    elKinUseCurrent.hidden = !state.currentId;
    if (state.currentId && !kinState.a) setKinSlot('a', state.currentId);
    openModal(elKinshipModal);
    setTimeout(() => (kinState.a ? elKinInputB : elKinInputA).focus(), 60);
  }

  /* =========================================================
     9. زر ونموذج اقترح تصحيحًا
     ========================================================= */
  const elFixSummary = $('fixRecordSummary');
  const elFixType = $('fixTypeSelect');
  const elFixNote = $('fixNoteInput');
  const elFixGoogleBtn = $('fixGoogleFormBtn');
  let fixTargetId = null;

  function buildFixPayload() {
    const p = getPerson(fixTargetId);
    if (!p) return null;
    const fullName = buildFullName(fixTargetId) || p.n;
    const url = getPersonUrl(fixTargetId);
    const type = elFixType.value;
    const note = elFixNote.value.trim();
    const noteText = type + (note ? ' — ' + note : '');
    const message = [
      'طلب تصحيح في أرشيف عشيرة الحدادين',
      '• رقم السجل: #' + fixTargetId,
      '• الاسم المسجّل: ' + p.n,
      '• الجنس: ' + genderLabel(p),
      '• الاسم الكامل: ' + fullName,
      '• نوع الملاحظة: ' + type,
      '• التفاصيل المقترحة: ' + (note || '—'),
      '• رابط السجل: ' + url
    ].join('\n');
    return { id: fixTargetId, name: p.n, fullName, url, noteText, message };
  }

  function buildGoogleFormUrl(payload) {
    const base = ARCHIVE_CONTACT.googleFormUrl.trim();
    if (!base) return '';
    const entries = ARCHIVE_CONTACT.googleFormEntries || {};
    if (!Object.values(entries).some(Boolean)) return base;
    try {
      const u = new URL(base);
      u.searchParams.set('usp', 'pp_url');
      if (entries.id) u.searchParams.set(entries.id, String(payload.id));
      if (entries.name) u.searchParams.set(entries.name, payload.name);
      if (entries.fullName) u.searchParams.set(entries.fullName, payload.fullName);
      if (entries.note) u.searchParams.set(entries.note, payload.noteText);
      if (entries.url) u.searchParams.set(entries.url, payload.url);
      return u.toString();
    } catch (_) {
      return base;
    }
  }

  function openFixModal(pid) {
    const p = getPerson(pid);
    if (!isVisible(p)) return showToast('افتح صفحة شخص أولًا');
    fixTargetId = Number(pid);
    const info = getPersonBranchInfo(fixTargetId);
    elFixSummary.innerHTML =
      '<strong>' + escapeHtml(p.n) + '</strong>' +
      '<span>رقم السجل: #' + fixTargetId + ' • ' + genderLabel(p) + (info.isRootTree ? ' • الجيل ' + info.generation : '') + '</span>' +
      '<small>' + escapeHtml(buildFullName(fixTargetId) || p.n) + '</small>';
    elFixNote.value = '';
    elFixGoogleBtn.hidden = !ARCHIVE_CONTACT.googleFormUrl.trim();
    openModal(elFixModal);
  }

  /* =========================================================
     10. التبويبات والتحكم بحجم الخط والأحداث
     ========================================================= */
  function setViewTab(name) {
    state.activeViewTab = name;
    const map = {
      chart: ['tabChartBtn', 'panelChart'],
      lineage: ['tabLineageBtn', 'panelLineage'],
      relatives: ['tabRelativesBtn', 'panelRelatives']
    };
    Object.entries(map).forEach(([k, [btnId, panelId]]) => {
      const active = k === name;
      $(btnId).classList.toggle('active', active);
      $(btnId).setAttribute('aria-selected', String(active));
      $(panelId).hidden = !active;
    });
    if (name === 'chart') requestAnimationFrame(() => centerChartOnFocus());
  }

  function setExplorerTab(name) {
    state.activeExplorerTab = name;
    const map = {
      branches: ['expBranchesBtn', 'expBranchesPanel'],
      alpha: ['expAlphaBtn', 'expAlphaPanel'],
      gen: ['expGenBtn', 'expGenPanel']
    };
    Object.entries(map).forEach(([k, [btnId, panelId]]) => {
      const active = k === name;
      $(btnId).classList.toggle('active', active);
      $(btnId).setAttribute('aria-selected', String(active));
      $(panelId).hidden = !active;
    });
    if (name === 'alpha' && !$('alphaPeopleGrid').innerHTML) renderAlphaExplorer();
    if (name === 'gen' && !$('genPeopleGrid').innerHTML) renderGenExplorer();
  }

  // البحث
  elSearchInput.addEventListener('focus', () => {
    scrollSearchToTop();
    clearTimeout(searchScrollTimer);
    searchScrollTimer = setTimeout(scrollSearchToTop, 300);
  });
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', updateSearchResultsMaxHeight);
    window.visualViewport.addEventListener('scroll', updateSearchResultsMaxHeight);
  }
  elSearchInput.addEventListener('input', () => {
    clearTimeout(searchDebounce);
    searchDebounce = setTimeout(() => {
      renderSearchResults(elSearchInput.value);
      if (elSearchShell.getBoundingClientRect().top > getSearchTopOffset() + 24) {
        scrollSearchToTop();
      }
    }, 90);
  });
  elSearchInput.addEventListener('keydown', (e) => {
    const items = state.lastSearchMatches;
    if (e.key === 'Escape') { closeSearchResults(); return; }
    if (e.key === 'Enter' || e.code === 'Enter' || e.keyCode === 13) {
      e.preventDefault();
      submitSearch();
      return;
    }
    if (!items.length || elSearchResults.hidden) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      state.activeSearchIdx = (state.activeSearchIdx + 1) % items.length;
      highlightSearchOption();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      state.activeSearchIdx = (state.activeSearchIdx - 1 + items.length) % items.length;
      highlightSearchOption();
    }
  });

  function highlightSearchOption() {
    elSearchResults.querySelectorAll('.search-result-item').forEach((b, i) => {
      const act = i === state.activeSearchIdx;
      b.classList.toggle('active', act);
      if (act) b.scrollIntoView({ block: 'nearest' });
    });
  }

  elSearchClear.addEventListener('click', () => {
    elSearchInput.value = '';
    renderSearchResults('');
    closeSearchPage();
    elSearchInput.focus();
  });
  elCloseSearchPageBtn.addEventListener('click', () => {
    closeSearchPage();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
  elSearchResults.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-pid]');
    if (btn) openPerson(btn.dataset.pid);
  });

  // تفويض النقرات العام
  document.addEventListener('click', (e) => {
    if (!e.target.closest('#searchShell')) closeSearchResults();
    if (!e.target.closest('.export-dropdown')) closeExportMenu();

    const switchSpouseBtn = e.target.closest('[data-switch-spouse]');
    if (switchSpouseBtn) {
      e.stopPropagation();
      const rawTarget = switchSpouseBtn.dataset.switchSpouse;
      const targetId = Number(rawTarget);
      if (rawTarget !== '' && !Number.isNaN(targetId) && state.currentId) {
        state.activeFamilyId = targetId;
        state.expandedGrandchildren.clear();
        state.gcAutoInitDone = false;
        renderFamilyChart(state.currentId);
        requestAnimationFrame(() => centerChartOnFocus());
      }
      return;
    }

    const openBtn = e.target.closest('[data-open-person]');
    if (openBtn) {
      openPerson(openBtn.dataset.openPerson);
      return;
    }

    const famBtn = e.target.closest('[data-family-id]');
    if (famBtn) {
      const val = famBtn.dataset.familyId;
      state.activeFamilyId = val === 'ALL' ? 'ALL' : Number(val);
      state.expandedGrandchildren.clear();
      state.gcAutoInitDone = false;
      renderFamilyChart(state.currentId);
      requestAnimationFrame(() => centerChartOnFocus());
      return;
    }

    const gcBtn = e.target.closest('[data-toggle-gc]');
    if (gcBtn) {
      const cid = Number(gcBtn.dataset.toggleGc);
      if (state.expandedGrandchildren.has(cid)) state.expandedGrandchildren.delete(cid);
      else state.expandedGrandchildren.add(cid);
      renderFamilyChart(state.currentId);
      return;
    }

    const alphaGBtn = e.target.closest('[data-alpha-gender]');
    if (alphaGBtn) {
      state.alphaGender = alphaGBtn.dataset.alphaGender;
      state.alphaPage = 1;
      renderAlphaExplorer();
      return;
    }

    const alphaBtn = e.target.closest('[data-alpha]');
    if (alphaBtn) {
      state.alphaLetter = alphaBtn.dataset.alpha;
      state.alphaPage = 1;
      renderAlphaExplorer();
      return;
    }

    const genGBtn = e.target.closest('[data-gen-gender]');
    if (genGBtn) {
      state.genGender = genGBtn.dataset.genGender;
      state.genPage = 1;
      renderGenExplorer();
      return;
    }

    const genBtn = e.target.closest('[data-gen]');
    if (genBtn) {
      state.genFilter = Number(genBtn.dataset.gen);
      state.genPage = 1;
      renderGenExplorer();
      return;
    }

    const pageBtn = e.target.closest('[data-page-kind]');
    if (pageBtn && !pageBtn.disabled) {
      const val = Number(pageBtn.dataset.pageVal);
      if (pageBtn.dataset.pageKind === 'alpha') {
        state.alphaPage = val;
        renderAlphaExplorer();
      } else {
        state.genPage = val;
        renderGenExplorer();
      }
      elExplorerSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  });

  // أزرار الشريط العلوي والتنقل
  $('brandHomeBtn').addEventListener('click', goHome);
  $('topHomeBtn').addEventListener('click', goHome);
  $('showExplorerBtn').addEventListener('click', goHome);
  $('topFindBtn').addEventListener('click', () => {
    goHome();
    setTimeout(() => elSearchInput.focus(), 60);
  });
  $('topKinBtn').addEventListener('click', openKinshipModal);

  elBackBtn.addEventListener('click', () => {
    const prev = state.history.pop();
    if (prev) openPerson(prev, { fromBack: true });
    elBackBtn.disabled = state.history.length === 0;
  });

  // التبويبات
  $('tabChartBtn').addEventListener('click', () => setViewTab('chart'));
  $('tabLineageBtn').addEventListener('click', () => setViewTab('lineage'));
  $('tabRelativesBtn').addEventListener('click', () => setViewTab('relatives'));
  $('expBranchesBtn').addEventListener('click', () => setExplorerTab('branches'));
  $('expAlphaBtn').addEventListener('click', () => setExplorerTab('alpha'));
  $('expGenBtn').addEventListener('click', () => setExplorerTab('gen'));

  // أدوات المخطط
  $('zoomInBtn').addEventListener('click', () => applyZoom(state.zoom + 0.12));
  $('zoomOutBtn').addEventListener('click', () => applyZoom(state.zoom - 0.12));
  $('centerTreeBtn').addEventListener('click', centerChartOnFocus);
  $('fullscreenTreeBtn').addEventListener('click', () => toggleFullscreen());
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && elChartViewport.classList.contains('fullscreen')) {
      toggleFullscreen(false);
    }
  });

  // سحب بالماوس + تكبير/تصغير بإصبعين
  let isDragging = false, dragStartX = 0, dragStartY = 0, scrollStartX = 0, scrollStartY = 0;
  elChartViewport.addEventListener('mousedown', (e) => {
    if (e.target.closest('button')) return;
    isDragging = true;
    elChartViewport.classList.add('dragging');
    dragStartX = e.clientX;
    dragStartY = e.clientY;
    scrollStartX = elChartViewport.scrollLeft;
    scrollStartY = elChartViewport.scrollTop;
  });
  window.addEventListener('mousemove', (e) => {
    if (!isDragging) return;
    elChartViewport.scrollLeft = scrollStartX - (e.clientX - dragStartX);
    elChartViewport.scrollTop = scrollStartY - (e.clientY - dragStartY);
  });
  window.addEventListener('mouseup', () => {
    if (!isDragging) return;
    isDragging = false;
    elChartViewport.classList.remove('dragging');
  });

  let pinch = 0;
  const touchDist = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  elChartViewport.addEventListener('touchstart', (e) => {
    if (e.touches.length === 2) pinch = touchDist(e.touches) / state.zoom;
  }, { passive: true });
  elChartViewport.addEventListener('touchmove', (e) => {
    if (e.touches.length === 2 && pinch) {
      e.preventDefault();
      applyZoom(touchDist(e.touches) / pinch);
    }
  }, { passive: false });
  elChartViewport.addEventListener('touchend', () => { pinch = 0; });

  // المشاركة والتصحيح وقائمة الحفظ والتحميل
  $('quickShareBtn').addEventListener('click', () => {
    if (state.currentId) sharePerson(state.currentId);
  });
  $('quickFixBtn').addEventListener('click', () => {
    if (state.currentId) openFixModal(state.currentId);
  });

  elExportBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const isOpen = !elExportMenu.hidden;
    elExportMenu.hidden = isOpen;
    elExportBtn.setAttribute('aria-expanded', String(!isOpen));
  });

  $('actDownloadPng').addEventListener('click', () => {
    closeExportMenu();
    if (state.currentId) downloadPersonPng(state.currentId);
  });
  $('actSharePng').addEventListener('click', () => {
    closeExportMenu();
    if (state.currentId) sharePersonPng(state.currentId);
  });
  $('actDownloadSvg').addEventListener('click', () => {
    closeExportMenu();
    if (state.currentId) downloadPersonSvg(state.currentId);
  });
  $('actPrintPdf').addEventListener('click', () => {
    closeExportMenu();
    setViewTab('chart');
    setTimeout(() => window.print(), 120);
  });
  $('actDownloadTxt').addEventListener('click', () => {
    closeExportMenu();
    if (state.currentId) downloadPersonTxt(state.currentId);
  });
  $('actCopyLink').addEventListener('click', () => {
    closeExportMenu();
    if (state.currentId) copyText(getPersonUrl(state.currentId), 'تم نسخ رابط الشخص بنجاح');
  });

  // أحداث حاسبة القرابة
  [['a', elKinInputA], ['b', elKinInputB]].forEach(([slot, inp]) => {
    inp.addEventListener('input', () => {
      kinState[slot] = null;
      updateKinshipOutput();
      renderKinDropdown(slot, inp.value);
    });
    inp.addEventListener('focus', () => {
      if (!kinState[slot] && inp.value.trim()) renderKinDropdown(slot, inp.value);
    });
  });

  elKinshipModal.addEventListener('click', (e) => {
    const opt = e.target.closest('[data-kin-id]');
    if (opt) {
      setKinSlot(opt.dataset.kinSlot, opt.dataset.kinId);
      return;
    }
    if (e.target.closest('[data-open-person]')) {
      closeModal(elKinshipModal);
      return;
    }
    if (!e.target.closest('.kin-picker')) {
      elKinResultsA.hidden = true;
      elKinResultsB.hidden = true;
    }
  });
  $('closeKinshipBtn').addEventListener('click', () => closeModal(elKinshipModal));
  $('kinSwapBtn').addEventListener('click', () => {
    const tmpId = kinState.a;
    const tmpVal = elKinInputA.value;
    kinState.a = kinState.b;
    kinState.b = tmpId;
    elKinInputA.value = elKinInputB.value;
    elKinInputB.value = tmpVal;
    elKinResultsA.hidden = true;
    elKinResultsB.hidden = true;
    updateKinshipOutput();
  });
  elKinUseCurrent.addEventListener('click', () => {
    if (state.currentId) setKinSlot('a', state.currentId);
  });
  $('kinClearBtn').addEventListener('click', () => {
    kinState.a = null;
    kinState.b = null;
    elKinInputA.value = '';
    elKinInputB.value = '';
    elKinResultsA.hidden = true;
    elKinResultsB.hidden = true;
    updateKinshipOutput();
  });

  // أحداث نافذة التصحيح
  $('closeFixModalBtn').addEventListener('click', () => closeModal(elFixModal));
  const elFixWhatsappBtn = $('fixWhatsappBtn');
  if (elFixWhatsappBtn && ARCHIVE_CONTACT.whatsappPhones.length > 0) {
    elFixWhatsappBtn.textContent = ARCHIVE_CONTACT.whatsappPhones[0].label;

    elFixWhatsappBtn.addEventListener('click', () => {
      const payload = buildFixPayload();
      if (!payload) return;
      const phone = ARCHIVE_CONTACT.whatsappPhones[0].phone.replace(/\D/g, '');
      window.open('https://wa.me/' + phone + '?text=' + encodeURIComponent(payload.message), '_blank', 'noopener,noreferrer');
    });

    // إنشاء زر مباشر للرقم الثاني تلقائيًا بجانب الزر الأول
    if (ARCHIVE_CONTACT.whatsappPhones.length > 1 && !$('fixWhatsappBtn2')) {
      const second = ARCHIVE_CONTACT.whatsappPhones[1];
      const btn2 = document.createElement('button');
      btn2.type = 'button';
      btn2.id = 'fixWhatsappBtn2';
      btn2.className = elFixWhatsappBtn.className;
      btn2.textContent = second.label;
      btn2.addEventListener('click', () => {
        const payload = buildFixPayload();
        if (!payload) return;
        const phone = second.phone.replace(/\D/g, '');
        window.open('https://wa.me/' + phone + '?text=' + encodeURIComponent(payload.message), '_blank', 'noopener,noreferrer');
      });
      elFixWhatsappBtn.insertAdjacentElement('afterend', btn2);
    }
  }
  elFixGoogleBtn.addEventListener('click', async () => {
    const payload = buildFixPayload();
    if (!payload) return;
    const hasEntries = Object.values(ARCHIVE_CONTACT.googleFormEntries || {}).some(Boolean);
    if (!hasEntries) {
      await copyText(payload.message, 'تم نسخ بيانات السجل — الصقها في نموذج Google');
    }
    window.open(buildGoogleFormUrl(payload), '_blank', 'noopener,noreferrer');
    closeModal(elFixModal);
  });
  $('fixCopyBtn').addEventListener('click', () => {
    const payload = buildFixPayload();
    if (payload) copyText(payload.message, 'تم نسخ بيانات التصحيح');
  });

  // إغلاق أي نافذة منبثقة عند الضغط بالخارج أو زر Esc
  document.querySelectorAll('dialog.modal').forEach((dialog) => {
    let pointerDownOutside = false;
    dialog.addEventListener('pointerdown', (e) => {
      const rect = dialog.getBoundingClientRect();
      pointerDownOutside = e.target === dialog && !isPointInsideRect(e.clientX, e.clientY, rect);
    });
    dialog.addEventListener('click', (e) => {
      const shouldClose = e.target === dialog && e.detail !== 0 && pointerDownOutside;
      pointerDownOutside = false;
      if (!shouldClose) return;
      const rect = dialog.getBoundingClientRect();
      if (!isPointInsideRect(e.clientX, e.clientY, rect)) closeModal(dialog);
    });
    dialog.addEventListener('cancel', (e) => {
      e.preventDefault();
      closeModal(dialog);
    });
  });

  // تثبيت التطبيق (PWA) وتحميل نسخة كاملة تشمل الذكور والإناث والعائلات
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    state.deferredInstallPrompt = e;
  });
  const openInstallModal = () => openModal(elInstallModal);
  $('installAppBtn').addEventListener('click', openInstallModal);
  $('openInstallHelpFooterBtn').addEventListener('click', openInstallModal);
  $('closeInstallModalBtn').addEventListener('click', () => closeModal(elInstallModal));

  $('triggerNativeInstallBtn').addEventListener('click', async () => {
    if (!state.deferredInstallPrompt) {
      showToast('استخدم الخطوات أدناه لتثبيت التطبيق من قائمة المتصفح');
      return;
    }
    state.deferredInstallPrompt.prompt();
    await state.deferredInstallPrompt.userChoice;
    state.deferredInstallPrompt = null;
    closeModal(elInstallModal);
  });

  $('downloadDataBtn').addEventListener('click', () => {
    const payload = JSON.stringify({
      rootId: ROOT_ID,
      branches: BRANCH_DEFS,
      people: DATA.people,
      families: Array.isArray(DATA.families) ? DATA.families : []
    }, null, 1);
    triggerFileDownload(payload, 'haddadin-archive-full.json', 'application/json;charset=utf-8');
    showToast('تم تحميل نسخة الأرشيف الكاملة (ذكور وإناث)');
  });

  // دعم زر الرجوع في المتصفح
  window.addEventListener('popstate', () => {
    const m = location.hash.match(/^#person=(\d+)$/);
    if (m) openPerson(Number(m[1]), { keepUrl: true, fromBack: true });
    else goHome();
  });

  // تسجيل Service Worker
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch(() => { });
    });
  }

  /* =========================================================
     11. التهيئة الأولية
     ========================================================= */
  ensureLegendHasFemale();
  renderHomeStatsAndChips();
  renderBranchesExplorer();

  const hashMatch = window.location.hash.match(/^#person=(\d+)$/);
  if (hashMatch) {
    openPerson(Number(hashMatch[1]), { keepUrl: true, noScroll: true });
  }
})();