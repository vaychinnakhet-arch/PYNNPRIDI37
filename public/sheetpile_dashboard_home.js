/**
 * PYNN EKKAMAI 12 — Home Dashboard: 3-Phase Live Engineering Progress Plan
 *
 * Phases (Top-Right Menu Switcher on index.html):
 *  1. 🧱 งานฐานราก 21 ฐาน (ACTIVE DEFAULT) — 4-Stage Footings (ลีน · เหล็ก · ไม้แบบ · คอนกรีต) + Multi-Step Sheet Pile Pit (Step 1–8)
 *  2. 🛡️ งาน Sheet Pile & ขุดดิน — Live ERSS Sheet Pile (144 pcs) + 2-Level Excavation (-2.90 / -3.80m)
 *  3. 🏗️ งานเสาเข็ม 93 ต้น — 100% Completed Piling S-Curve & KPI Console
 *
 * Preserves 100% of the Official Report-Style Dashboard Card Layout:
 *  - Header Bar + Live Summary Pill + Primary 3D Studio CTA + Report Shortcuts
 *  - 2 Live Engineering Plates (Left: Live 3D Top/Iso/Pit/BIM Embed · Right: Live Architectural Cross-Section SVG)
 *  - 2 Clean Engineering Summary Tables (Left: Activity BOQ Summary · Right: Zone / Gridline Ledger)
 */
(function () {
  'use strict';

  const SP_STORAGE_KEY = 'pynn_sheetpile_state_v1';
  const LEGACY_SP_KEY = 'pynn_ekkamai12_sheetpile_v2';
  const FTG_STORAGE_KEY = 'pynn_footing_state_v2';
  const SUPABASE_URL = 'https://gyzrsrxzzturoqwhuiul.supabase.co';
  const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imd5enJzcnh6enR1cm9xd2h1aXVsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzU0ODYxNDcsImV4cCI6MjA5MTA2MjE0N30.CJAFW3acVnOwb5hvSDO6H0TGPTK__MOTBdgUxUWpM70';
  const THAI_MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];

  let cachedSpMeta = null;
  let cachedFtgMeta = null;
  let activeHomePhase = 'footing';

  function todayIso() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function formatThaiDate(iso) {
    const d = iso ? new Date(iso + 'T00:00:00') : new Date();
    if (Number.isNaN(d.getTime())) return iso || '';
    return `${d.getDate()} ${THAI_MONTHS[d.getMonth()]} ${d.getFullYear() + 543}`;
  }

  function esc(s) {
    return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  // ===========================================================================
  // PART A — FOOTING (21 BASES × QUANTITY-WEIGHTED BOQ + SIMPLE PIT + LIVE 3D)
  // ===========================================================================
  let homePlate2Mode = 'active3d'; // 'active3d' | 'section'
  let homeFtgFilter = 'all';       // 'all' | 'pit' | 'active' | 'outside'
  let homeFtgSearch = '';
  let homeFtgSyncTimer = null;

  function readFootingState() {
    try {
      const raw = localStorage.getItem(FTG_STORAGE_KEY);
      if (raw) {
        const p = JSON.parse(raw);
        return {
          reportDate: p.reportDate || todayIso(),
          footings: p.footings && typeof p.footings === 'object' ? p.footings : {},
          pit4: p.pit4 && typeof p.pit4 === 'object' ? p.pit4 : { dates: {} },
          pitSteps: p.pitSteps && typeof p.pitSteps === 'object' ? p.pitSteps : { STEP1: { subtasks: { excavate: true } } },
          spRemoved: p.spRemoved && typeof p.spRemoved === 'object' ? p.spRemoved : {},
          bracingRemoved: p.bracingRemoved && typeof p.bracingRemoved === 'object' ? p.bracingRemoved : {},
          updatedAt: p.updatedAt || null,
        };
      }
    } catch (_) {}
    return {
      reportDate: todayIso(),
      footings: {},
      pit4: { dates: {} },
      pitSteps: { STEP1: { subtasks: { excavate: true } } },
      spRemoved: {},
      bracingRemoved: {},
      updatedAt: null,
    };
  }

  async function pushHomeFootingToSupabase(st) {
    try {
      const getRes = await fetch(SUPABASE_URL + '/rest/v1/project_data?id=eq.1&select=data', {
        headers: { apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + SUPABASE_ANON_KEY },
        cache: 'no-store',
      });
      if (!getRes.ok) return;
      const rows = await getRes.json();
      if (!rows?.[0]?.data) return;
      const data = rows[0].data;
      data.footingProgress = st;
      data.footingLastUpdated = st.updatedAt || new Date().toISOString();
      await fetch(SUPABASE_URL + '/rest/v1/project_data?id=eq.1', {
        method: 'PATCH',
        headers: {
          apikey: SUPABASE_ANON_KEY,
          Authorization: 'Bearer ' + SUPABASE_ANON_KEY,
          'Content-Type': 'application/json',
          Prefer: 'return=minimal',
        },
        body: JSON.stringify({ data }),
      });
    } catch (_) {}
  }

  function saveHomeFootingState(st) {
    st.updatedAt = new Date().toISOString();
    try {
      localStorage.setItem(FTG_STORAGE_KEY, JSON.stringify(st));
    } catch (_) {}

    // Notify both embedded 3D iframes immediately for zero-reload live update!
    ['home-ftg-3d-frame', 'home-ftg-active3d-frame'].forEach((id) => {
      const fr = document.getElementById(id);
      if (fr && fr.contentWindow) {
        try { fr.contentWindow.postMessage({ type: 'FTG_STATE_UPDATED' }, '*'); } catch (_) {}
      }
    });

    renderFootingDashboard();
    clearTimeout(homeFtgSyncTimer);
    homeFtgSyncTimer = setTimeout(() => pushHomeFootingToSupabase(st), 550);
  }

  function ensureFtgRec(st, fid) {
    if (!st.footings[fid]) {
      st.footings[fid] = {
        lean: false, rebar: false, pedRebar: false, formwork: false,
        concrete: false, lift1Only: false, stripForm: false, dates: {},
      };
    }
    if (!st.footings[fid].dates) st.footings[fid].dates = {};
    return st.footings[fid];
  }

  function toggleHomeFootingStage(fid, stageKey) {
    const st = readFootingState();
    const rec = ensureFtgRec(st, fid);
    const rDate = st.reportDate || todayIso();
    const fm = (cachedFtgMeta?.footings || []).find((x) => x.id === fid);
    const hasPed = fm ? fm.boq?.has_pedestal !== false : true;

    const setStage = (k, val) => {
      rec[k] = val;
      if (val) {
        if (!rec.dates[k]) rec.dates[k] = rDate;
      } else {
        delete rec.dates[k];
      }
    };

    if (stageKey === 'all100') {
      const allDone = Boolean(rec.concrete);
      const next = !allDone;
      ['lean', 'rebar', 'formwork', 'concrete'].forEach((k) => {
        rec[k] = next;
        if (next) rec.dates[k] = rec.dates[k] || rDate;
        else delete rec.dates[k];
      });
      if (hasPed) {
        rec.pedRebar = next;
        if (next) rec.dates.pedRebar = rec.dates.pedRebar || rDate;
        else delete rec.dates.pedRebar;
      }
      rec.lift1Only = false;
      if (!next) { rec.stripForm = false; delete rec.dates.stripForm; }
      saveHomeFootingState(st);
      return;
    }

    if (stageKey === 'lift1Only' && fid === 'F18A') {
      const next = !rec.lift1Only;
      rec.lift1Only = next;
      if (next) {
        ['lean', 'rebar', 'pedRebar', 'formwork'].forEach((k) => setStage(k, true));
        rec.concrete = false;
        delete rec.dates.concrete;
        rec.dates.lift1Only = rDate;
      } else {
        delete rec.dates.lift1Only;
      }
      saveHomeFootingState(st);
      return;
    }

    const next = !rec[stageKey];
    setStage(stageKey, next);

    if (next) {
      if (stageKey === 'rebar') setStage('lean', true);
      if (stageKey === 'pedRebar') { setStage('lean', true); setStage('rebar', true); }
      if (stageKey === 'formwork') {
        setStage('lean', true); setStage('rebar', true);
        if (hasPed) setStage('pedRebar', true);
      }
      if (stageKey === 'concrete') {
        setStage('lean', true); setStage('rebar', true);
        if (hasPed) setStage('pedRebar', true);
        setStage('formwork', true);
        rec.lift1Only = false;
      }
      if (stageKey === 'stripForm') {
        setStage('lean', true); setStage('rebar', true);
        if (hasPed) setStage('pedRebar', true);
        setStage('formwork', true); setStage('concrete', true);
        rec.lift1Only = false;
      }
    } else {
      if (stageKey === 'lean') {
        ['rebar', 'pedRebar', 'formwork', 'concrete', 'stripForm'].forEach((k) => setStage(k, false));
        rec.lift1Only = false;
      }
      if (stageKey === 'rebar') {
        ['pedRebar', 'formwork', 'concrete', 'stripForm'].forEach((k) => setStage(k, false));
        rec.lift1Only = false;
      }
      if (stageKey === 'formwork') {
        ['concrete', 'stripForm'].forEach((k) => setStage(k, false));
        rec.lift1Only = false;
      }
      if (stageKey === 'concrete') {
        setStage('stripForm', false);
      }
    }

    saveHomeFootingState(st);
  }

  function runHomePitQuickAction(actionKey) {
    const st = readFootingState();
    if (!st.pit4 || typeof st.pit4 !== 'object') st.pit4 = {};
    if (!st.pit4.dates || typeof st.pit4.dates !== 'object') st.pit4.dates = {};
    const rDate = st.reportDate || todayIso();
    const PIT_IDS = ['F20A', 'F18A', 'F1C0_B', 'F1C0_C', 'F1C0_E'];
    const STEP2_IDS = ['F20A', 'F1C0_B', 'F1C0_C', 'F1C0_E'];

    const setStages = (ids, stages, val) => {
      ids.forEach((fid) => {
        const rec = ensureFtgRec(st, fid);
        stages.forEach((k) => {
          rec[k] = val;
          if (val) rec.dates[k] = rec.dates[k] || rDate;
          else delete rec.dates[k];
        });
        if (val && stages.includes('concrete')) rec.lift1Only = false;
      });
    };

    if (actionKey === 'STEP1') {
      const allDone = PIT_IDS.every((id) => Boolean(st.footings[id]?.lean)) && Boolean(st.pit4.pilecut || PIT_IDS.every((id) => Boolean(st.footings[id]?.lean)));
      const next = !allDone;
      st.pit4.pilecut = next;
      if (next) st.pit4.dates.pilecut = rDate; else delete st.pit4.dates.pilecut;
      setStages(PIT_IDS, ['lean'], next);
      if (!next) setStages(PIT_IDS, ['rebar', 'pedRebar', 'formwork', 'concrete', 'stripForm'], false);
    } else if (actionKey === 'STEP2') {
      const allDone = STEP2_IDS.every((id) => Boolean(st.footings[id]?.concrete));
      const next = !allDone;
      if (next) {
        st.pit4.pilecut = true; st.pit4.dates.pilecut = st.pit4.dates.pilecut || rDate;
        setStages(PIT_IDS, ['lean'], true);
        setStages(STEP2_IDS, ['lean', 'rebar', 'pedRebar', 'formwork', 'concrete'], true);
      } else {
        setStages(STEP2_IDS, ['rebar', 'pedRebar', 'formwork', 'concrete', 'stripForm'], false);
      }
    } else if (actionKey === 'STEP3') {
      const rec18 = ensureFtgRec(st, 'F18A');
      const allDone = Boolean(rec18.rebar && rec18.pedRebar && rec18.formwork && (rec18.lift1Only || rec18.concrete) && st.pit4.sw1_slab);
      const next = !allDone;
      if (next) {
        setStages(['F18A'], ['lean', 'rebar', 'pedRebar', 'formwork'], true);
        if (!rec18.concrete) { rec18.lift1Only = true; rec18.dates.lift1Only = rDate; }
        st.pit4.sw1_slab = true; st.pit4.dates.sw1_slab = rDate;
      } else {
        setStages(['F18A'], ['rebar', 'pedRebar', 'formwork', 'concrete', 'stripForm'], false);
        rec18.lift1Only = false;
        st.pit4.sw1_slab = false; delete st.pit4.dates.sw1_slab;
      }
    } else if (actionKey === 'STEP4') {
      const rec18 = ensureFtgRec(st, 'F18A');
      const allDone = Boolean(rec18.concrete && st.pit4.starter_ws && (st.pit4.sand_unstrut || PIT_IDS.every((id) => Boolean(st.footings[id]?.stripForm))));
      const next = !allDone;
      if (next) {
        st.pit4.sw1_slab = true; st.pit4.dates.sw1_slab = st.pit4.dates.sw1_slab || rDate;
        st.pit4.starter_ws = true; st.pit4.dates.starter_ws = rDate;
        st.pit4.waterstop = true; st.pit4.dates.waterstop = rDate;
        st.pit4.sand_unstrut = true; st.pit4.dates.sand_unstrut = rDate;
        setStages(PIT_IDS, ['lean', 'rebar', 'pedRebar', 'formwork', 'concrete', 'stripForm'], true);
        ['STRUT_01_West', 'STRUT_02_East', 'CORNER_NW', 'CORNER_NE', 'CORNER_SW', 'CORNER_SE'].forEach((bId) => {
          st.bracingRemoved[bId] = st.bracingRemoved[bId] || rDate;
        });
      } else {
        st.pit4.starter_ws = false; st.pit4.waterstop = false; st.pit4.sand_unstrut = false;
        setStages(PIT_IDS, ['stripForm'], false);
        rec18.concrete = false;
        rec18.lift1Only = true;
        st.bracingRemoved = {};
      }
    } else if (actionKey === 'STEP5') {
      const next = !Boolean(st.pit4.c1a_conc);
      st.pit4.c1a_rebar = next;
      st.pit4.c1a_conc = next;
      if (next) { st.pit4.dates.c1a_rebar = rDate; st.pit4.dates.c1a_conc = rDate; }
      else { delete st.pit4.dates.c1a_rebar; delete st.pit4.dates.c1a_conc; }
    } else if (actionKey === 'STEP6') {
      const next = !Boolean(st.pit4.c2a_conc);
      st.pit4.c2a_rebar = next;
      st.pit4.c2a_conc = next;
      if (next) { st.pit4.dates.c2a_rebar = rDate; st.pit4.dates.c2a_conc = rDate; }
      else { delete st.pit4.dates.c2a_rebar; delete st.pit4.dates.c2a_conc; }
    }
    saveHomeFootingState(st);
  }

  function computeSingleFtgPct(rec, fm) {
    if (!rec) return 0;
    const hasPed = fm ? fm.boq?.has_pedestal !== false : true;
    let p = 0;
    if (rec.lean) p += 10;
    if (rec.rebar) p += hasPed ? 25 : 35;
    if (hasPed && (rec.pedRebar || (rec.rebar && rec.concrete))) p += 10;
    if (rec.formwork) p += 15;
    if (rec.concrete) {
      p += 40;
    } else if (fm?.id === 'F18A' && rec.lift1Only) {
      p += 40 * (40.39 / 49.94);
    }
    return Math.min(100, Math.round(p));
  }

  function computeFootingStats(state, meta) {
    const ftgs = Array.isArray(meta?.footings) ? meta.footings : [];
    const rDate = state.reportDate || todayIso();

    const totals = {
      count: ftgs.length || 21,
      leanCnt: 0, leanTodayCnt: 0, leanM2: 0, leanTodayM2: 0, leanTotalM2: 0,
      rebarFtgCnt: 0, rebarFtgTodayCnt: 0, rebarFtgKg: 0, rebarFtgTodayKg: 0, rebarFtgTotalKg: 0,
      rebarPedCnt: 0, rebarPedTargetCnt: 0, rebarPedTodayCnt: 0, rebarPedKg: 0, rebarPedTodayKg: 0, rebarPedTotalKg: 0,
      rebarCnt: 0, rebarTodayCnt: 0, rebarKg: 0, rebarTotalKg: 0,
      formCnt: 0, formTodayCnt: 0, formM2: 0, formTodayM2: 0, formTotalM2: 0,
      concCnt: 0, concTodayCnt: 0, concM3: 0, concTodayM3: 0, concTotalM3: 0,
      stripCnt: 0, stripTodayCnt: 0, stripM2: 0, stripTodayM2: 0,
    };

    const perFooting = [];
    let todayFootingsCount = 0;

    if (ftgs.length > 0) {
      ftgs.forEach((f) => {
        const rec = state.footings[f.id] || {};
        const dts = rec.dates || {};
        const boq = f.boq || {};
        const lM2    = Number(boq.lean_m2) || 0;
        const rFtgKg = Number(boq.rebar_ftg_kg ?? boq.rebar_kg) || 0;
        const rPedKg = Number(boq.rebar_ped_kg) || 0;
        const hasPed = boq.has_pedestal !== undefined ? Boolean(boq.has_pedestal) : rPedKg > 0;
        const fM2    = Number(boq.formwork_m2) || 0;
        const cM3    = Number(boq.concrete_m3) || 0;

        totals.leanTotalM2     += lM2;
        totals.rebarFtgTotalKg += rFtgKg;
        totals.rebarPedTotalKg += rPedKg;
        totals.rebarTotalKg    += rFtgKg + rPedKg;
        totals.formTotalM2     += fM2;
        totals.concTotalM3     += cM3;
        if (hasPed) totals.rebarPedTargetCnt++;

        let touchedToday = false;
        if (rec.lean) {
          totals.leanCnt++; totals.leanM2 += lM2;
          if (dts.lean === rDate) { totals.leanTodayCnt++; totals.leanTodayM2 += lM2; touchedToday = true; }
        }
        if (rec.rebar) {
          totals.rebarFtgCnt++; totals.rebarCnt++;
          totals.rebarFtgKg += rFtgKg; totals.rebarKg += rFtgKg;
          if (dts.rebar === rDate) { totals.rebarFtgTodayCnt++; totals.rebarFtgTodayKg += rFtgKg; touchedToday = true; }
        }
        const pedDone = hasPed && Boolean(rec.pedRebar || (rec.rebar && rec.concrete));
        if (pedDone) {
          totals.rebarPedCnt++;
          totals.rebarPedKg += rPedKg; totals.rebarKg += rPedKg;
          if (dts.pedRebar === rDate) { totals.rebarPedTodayCnt++; totals.rebarPedTodayKg += rPedKg; touchedToday = true; }
        }
        if (rec.formwork) {
          totals.formCnt++; totals.formM2 += fM2;
          if (dts.formwork === rDate) { totals.formTodayCnt++; totals.formTodayM2 += fM2; touchedToday = true; }
        }
        let pouredM3 = 0;
        const lift1Active = Boolean(rec.lift1Only || (f.id === 'F18A' && !rec.concrete && state.pitSteps?.STEP4?.subtasks?.concrete));
        if (rec.concrete) {
          pouredM3 = cM3;
          totals.concCnt++; totals.concM3 += cM3;
          if (dts.concrete === rDate) { totals.concTodayCnt++; totals.concTodayM3 += cM3; touchedToday = true; }
        } else if (f.id === 'F18A' && lift1Active) {
          pouredM3 = 40.39;
          totals.concM3 += 40.39;
          if (dts.lift1Only === rDate) { totals.concTodayM3 += 40.39; touchedToday = true; }
        }
        if (rec.stripForm) {
          totals.stripCnt++; totals.stripM2 += fM2;
          if (dts.stripForm === rDate) { totals.stripTodayCnt++; totals.stripTodayM2 += fM2; touchedToday = true; }
        }

        if (touchedToday) todayFootingsCount++;

        const pct = computeSingleFtgPct({ ...rec, pedRebar: pedDone, lift1Only: lift1Active }, f);
        const isActive = Boolean(rec.lean || rec.rebar || pedDone || rec.formwork || rec.concrete || lift1Active || rec.stripForm);

        perFooting.push({
          id: f.id,
          no: f.no,
          zone: f.zone,
          mark: f.mark,
          grid: f.grid,
          hasPedestal: hasPed,
          lean_m2: lM2,
          rebar_ftg_kg: rFtgKg,
          rebar_ped_kg: rPedKg,
          formwork_m2: fM2,
          concrete_m3: cM3,
          poured_m3: pouredM3,
          projectWeightPct: Number(f.project_weight_pct) || 0,
          leanDone: Boolean(rec.lean),
          rebarDone: Boolean(rec.rebar),
          pedDone,
          formDone: Boolean(rec.formwork),
          concDone: Boolean(rec.concrete),
          lift1Only: lift1Active,
          stripDone: Boolean(rec.stripForm),
          workedToday: touchedToday,
          isActive,
          pct,
        });
      });
    } else {
      totals.leanTotalM2 = 284.4;
      totals.rebarFtgTotalKg = 10315.5;
      totals.rebarPedTotalKg = 736.2;
      totals.rebarPedTargetCnt = 17;
      totals.rebarTotalKg = 11051.7;
      totals.formTotalM2 = 183.4;
      totals.concTotalM3 = 155.59;
    }

    const leanTot = totals.leanTotalM2 || 284.44;
    const rFtgTot = totals.rebarFtgTotalKg || 10315.5;
    const rPedTot = totals.rebarPedTotalKg || 736.2;
    const formTot = totals.formTotalM2 || 183.35;
    const concTot = totals.concTotalM3 || 155.59;

    const leanPct     = +(Math.min(100, (totals.leanM2 / leanTot) * 100)).toFixed(1);
    const rebarFtgPct = +(Math.min(100, (totals.rebarFtgKg / rFtgTot) * 100)).toFixed(1);
    const rebarPedPct = +(Math.min(100, (totals.rebarPedKg / rPedTot) * 100)).toFixed(1);
    const formPct     = +(Math.min(100, (totals.formM2 / formTot) * 100)).toFixed(1);
    const concPct     = +(Math.min(100, (totals.concM3 / concTot) * 100)).toFixed(1);
    const stripPct    = +(Math.min(100, (totals.stripM2 / formTot) * 100)).toFixed(1);

    const overallPct = +(
      0.10 * leanPct +
      0.25 * rebarFtgPct +
      0.10 * rebarPedPct +
      0.15 * formPct +
      0.40 * concPct
    ).toFixed(1);

    const spRemEntries = Object.entries(state.spRemoved || {});
    const spRemTotal = 144;
    const spRemDone = spRemEntries.length;
    const spRemToday = spRemEntries.filter(([, dt]) => dt === rDate).length;
    const spRemPct = +(Math.min(100, (spRemDone / spRemTotal) * 100)).toFixed(1);
    const brRemDone = Object.keys(state.bracingRemoved || {}).length;

    const pitFtgs = perFooting.filter((pf) => pf.zone === 'pit');
    const p4 = state.pit4 || {};
    let pitExtraConcDone = 0;
    if (p4.sw1_slab) pitExtraConcDone += 5.70;
    if (p4.starter_ws) pitExtraConcDone += 3.15;
    if (p4.c1a_conc) pitExtraConcDone += 6.85;
    if (p4.c2a_conc) pitExtraConcDone += 16.40;
    const pitConcTot = (pitFtgs.reduce((a, x) => a + x.concrete_m3, 0) || 91.34) + 32.10;
    const pitConcDone = pitFtgs.reduce((a, x) => a + x.poured_m3, 0) + pitExtraConcDone;

    // Build the exact 6 Pit Steps (STEP 1..6: Footings + Water Tank SW1 + Lift Core 1A/Stair + Lift Core 2A/Water Tank W2)
    const pitLeanCnt = pitFtgs.filter((x) => x.leanDone).length;
    const step2Ftgs = pitFtgs.filter((x) => x.id === 'F20A' || x.id.startsWith('F1C0'));
    const s2DoneCnt = (step2Ftgs.length && step2Ftgs.every((x) => x.rebarDone && x.pedDone) ? 1 : 0)
      + (step2Ftgs.length && step2Ftgs.every((x) => x.formDone) ? 1 : 0)
      + (step2Ftgs.length && step2Ftgs.every((x) => x.concDone) ? 1 : 0);
    const f18aPf = perFooting.find((x) => x.id === 'F18A');
    const s3DoneCnt = (f18aPf?.rebarDone && f18aPf?.pedDone && f18aPf?.formDone ? 1 : 0)
      + ((f18aPf?.lift1Only || f18aPf?.concDone) ? 1 : 0)
      + (Boolean(p4.sw1_slab) ? 1 : 0);
    const s4DoneCnt = (Boolean(p4.starter_ws || p4.waterstop) ? 1 : 0)
      + (f18aPf?.concDone ? 1 : 0)
      + ((Boolean(p4.sand_unstrut) || (pitFtgs.length && pitFtgs.every((x) => x.stripDone) && brRemDone >= 6)) ? 1 : 0);
    const s5DoneCnt = (Boolean(p4.c1a_rebar || p4.c1a_conc) ? 1 : 0) + (Boolean(p4.c1a_conc) ? 1 : 0);
    const s6DoneCnt = (Boolean(p4.c2a_rebar || p4.c2a_conc) ? 1 : 0) + (Boolean(p4.c2a_conc) ? 1 : 0);

    const s1Pct = pitFtgs.length ? Math.round((((pitLeanCnt === pitFtgs.length ? 1 : 0) + (Boolean(p4.pilecut || pitLeanCnt === pitFtgs.length) ? 1 : 0)) / 2) * 100) : 0;
    const s2Pct = Math.round((s2DoneCnt / 3) * 100);
    const s3Pct = Math.round((s3DoneCnt / 3) * 100);
    const s4Pct = Math.round((s4DoneCnt / 3) * 100);
    const s5Pct = Math.round((s5DoneCnt / 2) * 100);
    const s6Pct = Math.round((s6DoneCnt / 2) * 100);

    const pitStepRows = [
      { id: 'STEP1', code: 'STEP 1', short: 'ตัดเข็ม 41 ต้น & เทลีน 5 ฐาน',        pct: s1Pct, isDone: s1Pct === 100 },
      { id: 'STEP2', code: 'STEP 2', short: 'ฐาน F20A & F1:C0×3 (37.2 ม³)',         pct: s2Pct, isDone: s2Pct === 100 },
      { id: 'STEP3', code: 'STEP 3', short: 'F18A ชั้น 1 + พื้นบ่อน้ำดี SW1',        pct: s3Pct, isDone: s3Pct === 100 },
      { id: 'STEP4', code: 'STEP 4', short: 'ท็อป F18A + ตีนบ่อ & ถอดค้ำยัน',       pct: s4Pct, isDone: s4Pct === 100 },
      { id: 'STEP5', code: 'STEP 5', short: 'ผนังลิฟต์ CORE 1A & ผนังบันได',         pct: s5Pct, isDone: s5Pct === 100 },
      { id: 'STEP6', code: 'STEP 6', short: 'ผนังลิฟต์ CORE 2A & ผนังบ่อน้ำดี W2',   pct: s6Pct, isDone: s6Pct === 100 },
    ];
    const pitStepAvg = (s1Pct + s2Pct + s3Pct + s4Pct + s5Pct + s6Pct) / 6;
    const pitOverallPct = +(Math.min(100, (pitStepAvg * 0.55) + ((pitConcDone / pitConcTot) * 100 * 0.45))).toFixed(1);

    return {
      reportDate: rDate,
      todayFootingsCount,
      activeFootingsCount: perFooting.filter((x) => x.isActive).length,
      totals: {
        ...totals,
        leanM2: +totals.leanM2.toFixed(1),
        leanTotalM2: +leanTot.toFixed(1),
        leanPct,
        rebarFtgKg: +totals.rebarFtgKg.toFixed(1),
        rebarFtgTotalKg: +rFtgTot.toFixed(1),
        rebarFtgTon: +(totals.rebarFtgKg / 1000).toFixed(2),
        rebarFtgTotalTon: +(rFtgTot / 1000).toFixed(2),
        rebarFtgPct,
        rebarPedKg: +totals.rebarPedKg.toFixed(1),
        rebarPedTotalKg: +rPedTot.toFixed(1),
        rebarPedPct,
        formM2: +totals.formM2.toFixed(1),
        formTotalM2: +formTot.toFixed(1),
        formPct,
        concM3: +totals.concM3.toFixed(2),
        concTotalM3: +concTot.toFixed(2),
        concPct,
        stripM2: +totals.stripM2.toFixed(1),
        stripPct,
        overallPct,
      },
      perFooting,
      spRemoval: {
        total: spRemTotal,
        removed: spRemDone,
        today: spRemToday,
        pct: spRemPct,
        bracingRemoved: brRemDone,
        bracingTotal: 10,
      },
      pit: {
        steps: pitStepRows,
        overallPct: pitOverallPct,
        concDoneM3: +pitConcDone.toFixed(2),
        concTotalM3: +pitConcTot.toFixed(2),
      },
    };
  }

  // Optional Secondary View in Plate 2: Simplified Pit Cross-Section SVG
  function renderFootingSectionSvg(s) {
    const pitSteps = s.pit?.steps || [];
    const isStepDone = (id) => {
      const found = pitSteps.find((x) => x.id === id);
      return found ? found.pct === 100 : false;
    };
    const s2Done = isStepDone('STEP1');
    const s3Done = isStepDone('STEP2');
    const s4Done = isStepDone('STEP3');
    const s5Done = isStepDone('STEP4');
    const s6Done = isStepDone('STEP4');

    return `
      <svg viewBox="0 0 640 400" xmlns="http://www.w3.org/2000/svg" class="w-full aspect-[16/10] bg-white block" style="font-family:'Prompt','Sarabun',sans-serif;">
        <rect x="16" y="64" width="430" height="84" fill="#F5EFE6" />
        <rect x="16" y="148" width="430" height="72" fill="#EDE3D5" />
        <rect x="16" y="220" width="430" height="156" fill="#E2E8F0" />
        <line x1="16" y1="64" x2="446" y2="64" stroke="#1D2B45" stroke-width="2" />
        <text x="22" y="57" font-size="9.5" font-weight="800" fill="#1D2B45">GL. ±0.00 ม.</text>

        <rect x="28" y="148" width="58" height="6" fill="${s.totals.leanCnt > 0 ? '#EAB308' : '#E2E8F0'}" stroke="#1D2B45" stroke-width="1" />
        <rect x="32" y="108" width="50" height="40" fill="${s.totals.concCnt > 0 ? '#10B981' : '#E0F2FE'}" stroke="#1D2B45" stroke-width="1.5" />
        <rect x="51" y="76" width="12" height="32" fill="#CBD5E1" stroke="#1D2B45" stroke-width="1.2" />
        <text x="57" y="127" text-anchor="middle" font-size="8" font-weight="800" fill="${s.totals.concCnt > 0 ? '#FFFFFF' : '#1D2B45'}">ฐานนอกบ่อ</text>
        <text x="57" y="138" text-anchor="middle" font-size="7.2" font-weight="700" fill="${s.totals.concCnt > 0 ? '#ECFDF5' : '#1D2B45'}">16 ฐาน</text>

        <rect x="114" y="64" width="118" height="162" fill="#F8FAFC" />
        <rect x="232" y="64" width="186" height="214" fill="#F8FAFC" />
        <rect x="102" y="58" width="12" height="284" fill="#0369A1" stroke="#1D2B45" stroke-width="1.4" />
        <rect x="418" y="58" width="12" height="304" fill="#1D2B45" stroke="#0F172A" stroke-width="1.4" />

        <circle cx="108" cy="22" r="13" fill="#FFFFFF" stroke="#1D2B45" stroke-width="1.8" />
        <text x="108" y="25.5" text-anchor="middle" font-size="9.5" font-weight="800" fill="#1D2B45">3–4</text>
        <circle cx="232" cy="22" r="13" fill="#FFFFFF" stroke="#1D2B45" stroke-width="1.8" />
        <text x="232" y="25.5" text-anchor="middle" font-size="9.5" font-weight="800" fill="#1D2B45">5–6</text>
        <circle cx="424" cy="22" r="13" fill="#FFFFFF" stroke="#1D2B45" stroke-width="1.8" />
        <text x="424" y="25.5" text-anchor="middle" font-size="9.5" font-weight="800" fill="#1D2B45">7</text>

        <rect x="114" y="112" width="304" height="11" fill="${s6Done ? '#F1F5F9' : '#F26B2A'}" fill-opacity="${s6Done ? '0.55' : '0.92'}" stroke="#1D2B45" stroke-width="1.2" ${s6Done ? 'stroke-dasharray="4,3"' : ''} />
        <text x="266" y="120.5" text-anchor="middle" font-size="7.8" font-weight="800" fill="${s6Done ? '#64748B' : '#FFFFFF'}">
          ${s6Done ? 'รื้อถอนค้ำยัน Strut EL -1.00 ม. แล้ว' : 'ค้ำยัน Waler / Strut H-350 @ EL -1.00 ม.'}
        </text>

        <rect x="114" y="216" width="118" height="10" fill="${s2Done ? '#EAB308' : '#E2E8F0'}" stroke="#1D2B45" stroke-width="1" />
        <rect x="232" y="268" width="186" height="10" fill="${s2Done ? '#EAB308' : '#E2E8F0'}" stroke="#1D2B45" stroke-width="1" />

        <rect x="128" y="164" width="92" height="52" fill="${s3Done ? '#10B981' : '#DBEAFE'}" stroke="#1D2B45" stroke-width="1.5" />
        <text x="174" y="188" text-anchor="middle" font-size="8.8" font-weight="800" fill="${s3Done ? '#FFFFFF' : '#1D2B45'}">F20A : CORE 1A</text>
        <text x="174" y="201" text-anchor="middle" font-size="7.5" font-weight="700" fill="${s3Done ? '#ECFDF5' : '#1E3A8A'}">35.88 ม³ · -1.70ม.</text>

        <rect x="382" y="230" width="28" height="38" fill="${s3Done ? '#10B981' : '#DBEAFE'}" stroke="#1D2B45" stroke-width="1.3" />
        <text x="396" y="252" text-anchor="middle" font-size="6.8" font-weight="800" fill="${s3Done ? '#FFFFFF' : '#1D2B45'}">F1:C0</text>

        <rect x="238" y="212" width="136" height="56" fill="${s4Done ? '#10B981' : '#EDE9FE'}" stroke="#1D2B45" stroke-width="1.5" />
        <text x="306" y="238" text-anchor="middle" font-size="8.8" font-weight="800" fill="${s4Done ? '#FFFFFF' : '#1D2B45'}">F18A : CORE 2A (Lift 1)</text>
        <text x="306" y="251" text-anchor="middle" font-size="7.3" font-weight="700" fill="${s4Done ? '#ECFDF5' : '#5B21B6'}">40.39 ม³ · EL -3.60 → -2.50ม.</text>

        <rect x="238" y="194" width="136" height="18" fill="${s5Done ? '#059669' : '#FEF3C7'}" stroke="#1D2B45" stroke-width="1.4" />
        <text x="306" y="206" text-anchor="middle" font-size="7.4" font-weight="800" fill="${s5Done ? '#FFFFFF' : '#92400E'}">F18A Lift 2 (+9.55 ม³ · รวม 49.94 ม³)</text>

        <g font-size="8.5" font-weight="700">
          <rect x="452" y="18" width="178" height="360" rx="6" fill="#FAF5EE" stroke="#1D2B45" stroke-width="1.4" />
          <rect x="452" y="18" width="178" height="26" rx="6" fill="#1D2B45" />
          <text x="541" y="35" text-anchor="middle" font-size="9.2" font-weight="800" fill="#FFFFFF">ฐานในบ่อ Sheet Pile (${s.pit.overallPct}%)</text>
          ${pitSteps.map((ps, idx) => {
            const y = 54 + idx * 51;
            const done = ps.pct === 100;
            const part = ps.pct > 0 && ps.pct < 100;
            return `
              <rect x="460" y="${y}" width="162" height="42" rx="5" fill="${done ? '#DCFCE7' : (part ? '#FEF3C7' : '#FFFFFF')}" stroke="${done ? '#10B981' : '#CBD5E1'}" stroke-width="1.2" />
              <text x="468" y="${y + 16}" font-size="8.2" font-weight="800" fill="${done ? '#065F46' : '#1D2B45'}">${esc(ps.code)} · ${esc(ps.short)}</text>
              <text x="615" y="${y + 32}" text-anchor="end" font-size="8.2" font-family="Space Mono,monospace" font-weight="800" fill="${done ? '#059669' : (part ? '#B45309' : '#64748B')}">${ps.pct}%</text>
              <rect x="468" y="${y + 26}" width="112" height="6" rx="3" fill="#E2E8F0" />
              <rect x="468" y="${y + 26}" width="${Math.round(1.12 * ps.pct)}" height="6" rx="3" fill="${done ? '#10B981' : '#F26B2A'}" />
            `;
          }).join('')}
        </g>
      </svg>
    `;
  }

  function buildFootingTablesHtml(s) {
    const t = s.totals;
    const spR = s.spRemoval || { total: 144, removed: 0, today: 0, pct: 0, bracingRemoved: 0, bracingTotal: 10 };
    const pfAll = Array.isArray(s.perFooting) ? s.perFooting : [];

    const q = homeFtgSearch.trim().toLowerCase();
    const filtered = pfAll.filter((pf) => {
      if (homeFtgFilter === 'pit' && pf.zone !== 'pit') return false;
      if (homeFtgFilter === 'outside' && pf.zone === 'pit') return false;
      if (homeFtgFilter === 'active' && !pf.isActive) return false;
      if (q) {
        const hay = `${pf.mark} ${pf.id} ${pf.grid}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const stageChip = (fid, stageKey, done, label, subQty, isCyan = false) => {
      const cls = done
        ? (isCyan
          ? 'bg-[#06B6D4] text-white border-[#1D2B45]'
          : 'bg-[#10B981] text-white border-[#1D2B45]')
        : 'bg-white hover:bg-[#FAF5EE] text-[#1D2B45] border-[#CBD5E1] hover:border-[#1D2B45]';
      return `
        <button type="button" data-home-ftg="${esc(fid)}" data-home-stage="${stageKey}"
          class="px-2 py-1 rounded-lg border text-[10.5px] font-bold leading-tight cursor-pointer transition-all inline-flex items-center gap-1 ${cls}">
          <span>${done ? '✓' : '○'} ${label}</span>
          ${subQty ? `<span class="font-mono text-[9.5px] opacity-90">(${subQty})</span>` : ''}
        </button>
      `;
    };

    const filterBtn = (key, label, count) => `
      <button type="button" data-home-filter="${key}"
        class="px-3 py-1 rounded-full border-[1.5px] border-[#1D2B45] font-display text-[11px] font-extrabold cursor-pointer transition-all ${
          homeFtgFilter === key ? 'bg-[#1D2B45] text-white shadow-[2px_2px_0px_#F26B2A]' : 'bg-white hover:bg-[#FAF5EE] text-[#1D2B45]'
        }">${label} <span class="font-mono text-[10px] opacity-85">(${count})</span></button>
    `;

    return `
      <!-- 1. Quantity-Weighted BOQ KPI Cards + Summary Strip (All % strictly by Actual Quantity!) -->
      <div class="lg:col-span-12 space-y-3">
        <div class="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-7 gap-2">
          ${[
            { title: '1. ลีนรองก้นฐาน', pct: `${t.leanPct}%`, qty: `${t.leanM2} / ${t.leanTotalM2} ตร.ม.`, sub: `${t.leanCnt}/21 ฐาน · นน. 10%`, accent: 'bg-[#FEF9C3] border-[#CA8A04]' },
            { title: '2. เหล็กตะกร้าฐาน', pct: `${t.rebarFtgPct}%`, qty: `${t.rebarFtgKg} / ${t.rebarFtgTotalKg} กก.`, sub: `${t.rebarFtgCnt}/21 ฐาน · นน. 25%`, accent: 'bg-[#F3E8FF] border-[#7C3AED]' },
            { title: '3. เหล็กตอม่อ/เสา', pct: `${t.rebarPedPct}%`, qty: `${t.rebarPedKg} / ${t.rebarPedTotalKg} กก.`, sub: `${t.rebarPedCnt}/${t.rebarPedTargetCnt || 17} ฐาน · นน. 10%`, accent: 'bg-[#FCE7F3] border-[#DB2777]' },
            { title: '4. ไม้แบบฐานราก', pct: `${t.formPct}%`, qty: `${t.formM2} / ${t.formTotalM2} ตร.ม.`, sub: `${t.formCnt}/21 ฐาน · นน. 15%`, accent: 'bg-[#E0F2FE] border-[#0284C7]' },
            { title: '5. เทคอนกรีตฐาน', pct: `${t.concPct}%`, qty: `${t.concM3} / ${t.concTotalM3} ม³`, sub: `${t.concCnt}/21 ฐาน · นน. 40%`, accent: 'bg-[#DCFCE7] border-[#10B981]' },
            { title: '6. รื้อถอนไม้แบบ', pct: `${t.stripPct}%`, qty: `${t.stripM2} / ${t.formTotalM2} ตร.ม.`, sub: `รื้อแล้ว ${t.stripCnt}/21 ฐาน`, accent: 'bg-[#ECFEFF] border-[#06B6D4]' },
            { title: '🌟 โปรเกรสรวมจริง', pct: `${t.overallPct}%`, qty: `คิดตามปริมาณ 100%`, sub: `รื้อชีตไพล์ ${spR.removed}/144 (${spR.pct}%)`, accent: 'bg-[#1D2B45] border-[#1D2B45] text-white is-dark' },
          ].map((k) => `
            <div class="rounded-xl border-2 border-[#1D2B45] p-2.5 ${k.isDark || k.accent.includes('is-dark') ? 'bg-[#1D2B45] text-white' : 'bg-[#FAF5EE]/70 text-[#1D2B45]'} flex flex-col justify-between">
              <div class="flex items-center justify-between gap-1">
                <span class="font-display text-[10.5px] font-extrabold truncate">${k.title}</span>
                <span class="font-mono text-sm font-black ${k.accent.includes('is-dark') ? 'text-[#34D399]' : 'text-[#059669]'}">${k.pct}</span>
              </div>
              <div class="font-mono text-[10.5px] font-bold mt-1 ${k.accent.includes('is-dark') ? 'text-amber-200' : 'text-[#1D2B45]'}">${k.qty}</div>
              <div class="text-[9.5px] ${k.accent.includes('is-dark') ? 'text-slate-300' : 'text-[#3E4B69]'} font-semibold">${k.sub}</div>
            </div>
          `).join('')}
        </div>

        <!-- 2. Interactive 21-Footing Quick-Update & Per-Footing % Schedule right on Home Dashboard! -->
        <div class="border-2 border-[#1D2B45] rounded-2xl bg-white overflow-hidden shadow-[3px_3px_0px_#1D2B45]">
          <!-- Control Bar + Easy 1-Click Pit Footings Shortcuts -->
          <div class="bg-[#FAF5EE] border-b-2 border-[#1D2B45] p-3 space-y-2.5">
            <div class="flex flex-col md:flex-row md:items-center md:justify-between gap-2">
              <div>
                <h3 class="font-display text-xs sm:text-sm font-black text-[#1D2B45]">
                  ⚡ ตารางอัปเดตงานและรายงาน % แยกรายฐาน (ครบ 21 ฐาน · กดปุ่มเพื่ออัปเดตแปลน Top &amp; โมเดล 3D ทันที)
                </h3>
                <p class="text-[11px] text-[#3E4B69] font-semibold">
                  คิด % ตามปริมาณจริง (เทฐานเล็ก % น้อย · เทฐานลิฟต์ใหญ่ % มาก) · เมื่อเทคอนกรีตเสร็จ ฐานนั้น = <b>100%</b>
                </p>
              </div>
              <div class="flex flex-wrap items-center gap-1.5">
                ${filterBtn('all', 'ทั้งหมด', pfAll.length)}
                ${filterBtn('pit', '🕳️ ในบ่อชีตไพล์ (อัปง่าย)', pfAll.filter((x) => x.zone === 'pit').length)}
                ${filterBtn('active', '🌟 กำลังทำ/เสร็จแล้ว', pfAll.filter((x) => x.isActive).length)}
                ${filterBtn('outside', 'นอกบ่อ', pfAll.filter((x) => x.zone !== 'pit').length)}
                <input id="home-ftg-search-inp" type="search" value="${esc(homeFtgSearch)}" placeholder="ค้นหา F6 : C4, F18A..."
                  class="px-2.5 py-1 rounded-full border-[1.5px] border-[#1D2B45] bg-white text-xs font-semibold outline-none w-40" />
              </div>
            </div>

            <!-- 6-Step Pit Progress Menu (STEP 1..6: Footings + SW1 + Lift Core 1A/Stair + Core 2A/W2 — Green when Complete!) -->
            <div class="pt-1.5 border-t border-[#E2D9CC] space-y-1.5">
              <div class="flex items-center justify-between text-[11px] flex-wrap gap-1">
                <span class="font-display font-extrabold text-[#1D2B45]">🕳️ สเต็ปงานในบ่อ Sheet Pile (ฐานราก · พื้นบ่อน้ำดี · ผนังลิฟต์ · ผนังบันได · ผนังบ่อน้ำดี · ครบ = สีเขียว · รวม ${s.pit.overallPct}%):</span>
                <span class="font-mono text-[10.5px] font-bold text-[#059669]">คอนกรีตในบ่อ ${s.pit.concDoneM3} / ${s.pit.concTotalM3} ม³</span>
              </div>
              <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                ${(s.pit.steps || []).map((ps) => `
                  <button type="button" data-home-pit-quick="${ps.id}"
                    class="px-3 py-2 rounded-xl border-2 text-left cursor-pointer transition-all flex items-center justify-between gap-2 ${
                      ps.isDone
                        ? 'bg-[#10B981] text-white border-[#1D2B45] shadow-[2px_2px_0px_#1D2B45]'
                        : (ps.pct > 0
                          ? 'bg-[#EFF6FF] text-[#0052CC] border-[#0066FF]'
                          : 'bg-white hover:bg-[#ECFDF5] text-[#1D2B45] border-[#1D2B45]')
                    }">
                    <div class="min-w-0">
                      <div class="font-display text-xs font-black">${ps.isDone ? '✓ ' : ''}${esc(ps.code)}</div>
                      <div class="text-[10px] font-semibold truncate ${ps.isDone ? 'text-[#ECFDF5]' : 'opacity-85'}">${esc(ps.short)}</div>
                    </div>
                    <span class="font-mono text-xs font-black shrink-0">${ps.pct}%</span>
                  </button>
                `).join('')}
              </div>
            </div>
          </div>

          <!-- 21-Footing Interactive Table -->
          <div class="overflow-x-auto max-h-[480px] overflow-y-auto">
            <table class="w-full border-collapse text-xs">
              <thead class="sticky top-0 z-10 bg-[#1D2B45] text-white text-left">
                <tr>
                  <th class="px-2 py-2 text-center font-mono" style="width:36px;">#</th>
                  <th class="px-2.5 py-2">ชื่อฐานราก (Footing : Col)</th>
                  <th class="px-2 py-2">กดอัปเดตขั้นตอนรายฐาน (คลิกปุ่มเพื่อติ๊ก/ยกเลิก · แสดงปริมาณจริงของฐานนั้น)</th>
                  <th class="px-2.5 py-2 text-right" style="width:110px;">% ฐานนี้</th>
                  <th class="px-2.5 py-2 text-right" style="width:115px;">สัดส่วนรวม</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-[#E2D9CC]">
                ${filtered.map((pf) => {
                  const earnedPct = +(((pf.projectWeightPct || 0) * (pf.pct || 0)) / 100).toFixed(2);
                  const rowBg = pf.workedToday
                    ? 'bg-[#EFF6FF]'
                    : (pf.pct >= 100 ? 'bg-[#ECFDF5]/60' : 'bg-white hover:bg-[#FAF5EE]/40');
                  return `
                    <tr class="${rowBg}">
                      <td class="px-2 py-2 text-center font-mono font-bold text-[#3E4B69]">${pf.no}</td>
                      <td class="px-2.5 py-2 whitespace-nowrap">
                        <div class="flex items-center gap-1.5">
                          <span class="font-display font-black text-sm text-[#1D2B45]">${esc(pf.mark)}</span>
                          ${pf.zone === 'pit' ? '<span class="px-1.5 py-0.5 rounded bg-[#E0F2FE] border border-[#0284C7] text-[#0369A1] font-mono text-[9.5px] font-extrabold">ในบ่อ SP</span>' : ''}
                          ${pf.workedToday ? '<span class="px-1.5 py-0.5 rounded bg-[#0066FF] text-white font-mono text-[9.5px] font-bold">วันนี้</span>' : ''}
                        </div>
                        <div class="font-mono text-[10.5px] text-[#3E4B69]">Grid ${esc(pf.grid)} · คอนกรีต ${pf.concrete_m3} ม³</div>
                      </td>
                      <td class="px-2 py-2">
                        <div class="flex flex-wrap items-center gap-1.5">
                          ${stageChip(pf.id, 'lean', pf.leanDone, '1.ลีน', `${pf.lean_m2} ตร.ม.`)}
                          ${stageChip(pf.id, 'rebar', pf.rebarDone, '2.เหล็กฐาน', `${pf.rebar_ftg_kg} กก.`)}
                          ${pf.hasPedestal
                            ? stageChip(pf.id, 'pedRebar', pf.pedDone, '3.เหล็กตอม่อ', `${pf.rebar_ped_kg} กก.`)
                            : '<span class="px-2 py-1 rounded-lg border border-dashed border-slate-200 text-[10px] text-slate-400">ไม่มีตอม่อ</span>'}
                          ${stageChip(pf.id, 'formwork', pf.formDone, '4.ไม้แบบ', `${pf.formwork_m2} ตร.ม.`)}
                          ${pf.id === 'F18A' ? `
                            <button type="button" data-home-ftg="F18A" data-home-stage="lift1Only"
                              class="px-2 py-1 rounded-lg border text-[10.5px] font-bold cursor-pointer ${
                                pf.lift1Only && !pf.concDone ? 'bg-[#7C3AED] text-white border-[#1D2B45]' : 'bg-[#F5F3FF] text-[#6D28D9] border-[#C4B5FD]'
                              }">${pf.lift1Only && !pf.concDone ? '✓' : '○'} เทชั้น 1 (40.4 ม³)</button>
                          ` : ''}
                          ${stageChip(pf.id, 'concrete', pf.concDone, '5.เทคอนกรีต', `${pf.concrete_m3} ม³`)}
                          ${stageChip(pf.id, 'stripForm', pf.stripDone, '6.รื้อแบบ', '', true)}
                          <button type="button" data-home-ftg="${esc(pf.id)}" data-home-stage="all100"
                            class="px-2 py-1 rounded-lg border border-[#1D2B45] text-[10px] font-extrabold cursor-pointer ${
                              pf.concDone ? 'bg-[#ECFDF5] text-[#065F46]' : 'bg-[#FFF7ED] hover:bg-[#FFEDD5] text-[#C2410C]'
                            }" title="ติ๊กครบทุกขั้นจนเทคอนกรีตเสร็จ 100%">${pf.concDone ? 'ครบ 100%' : '⚡ จบ 100%'}</button>
                        </div>
                      </td>
                      <td class="px-2.5 py-2 text-right whitespace-nowrap">
                        <div class="font-mono text-sm font-black ${pf.pct >= 100 ? 'text-[#059669]' : (pf.pct > 0 ? 'text-[#0066FF]' : 'text-slate-400')}">${pf.pct}%</div>
                        <div class="w-20 ml-auto h-1.5 rounded-full bg-slate-200 overflow-hidden mt-0.5">
                          <div class="h-full ${pf.pct >= 100 ? 'bg-[#10B981]' : 'bg-[#0066FF]'}" style="width:${pf.pct}%"></div>
                        </div>
                      </td>
                      <td class="px-2.5 py-2 text-right font-mono whitespace-nowrap">
                        <div class="font-bold text-[#1D2B45]">${earnedPct}% <span class="text-slate-400">/ ${pf.projectWeightPct}%</span></div>
                        <div class="text-[9.5px] text-[#3E4B69]">ของทั้งโครงการ</div>
                      </td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;
  }

  function bindHomeFootingTableEvents() {
    const host = document.getElementById('home-ftg-tables-slot');
    if (!host) return;

    host.querySelectorAll('[data-home-ftg]').forEach((btn) => {
      btn.onclick = () => {
        toggleHomeFootingStage(btn.dataset.homeFtg, btn.dataset.homeStage);
      };
    });

    host.querySelectorAll('[data-home-filter]').forEach((btn) => {
      btn.onclick = () => {
        homeFtgFilter = btn.dataset.homeFilter || 'all';
        renderFootingDashboard();
      };
    });

    host.querySelectorAll('[data-home-pit-quick]').forEach((btn) => {
      btn.onclick = () => {
        runHomePitQuickAction(btn.dataset.homePitQuick);
      };
    });

    const searchInp = host.querySelector('#home-ftg-search-inp');
    if (searchInp) {
      searchInp.oninput = (e) => {
        homeFtgSearch = e.target.value || '';
        const pos = e.target.selectionStart;
        renderFootingDashboard();
        const nextInp = document.getElementById('home-ftg-search-inp');
        if (nextInp) {
          nextInp.focus();
          try { nextInp.setSelectionRange(pos, pos); } catch (_) {}
        }
      };
    }
  }

  function renderFootingDashboard() {
    const host = document.getElementById('portal-footing-panel');
    const state = readFootingState();
    const s = computeFootingStats(state, cachedFtgMeta);
    const t = s.totals;
    const dateFull = formatThaiDate(s.reportDate);

    // Update Top-Right Pill Badge even when viewing another tab
    const topBadge = document.getElementById('badge-phase-footing');
    if (topBadge) {
      topBadge.textContent = `${t.overallPct}%`;
      if (t.overallPct >= 100) {
        topBadge.className = 'px-1.5 py-0.5 rounded-full bg-[#ECFDF5] text-[#065F46] border border-[#10B981] font-mono text-[10px] font-black';
      }
    }

    if (!host || activeHomePhase !== 'footing') return;

    // Mount shell + persistent 3D iframes ONCE so they never reload on state/focus updates!
    if (!document.getElementById('home-ftg-3d-frame')) {
      const isVercel = window.location.hostname.includes('vercel.app');
      const embedTopSrc = isVercel ? '/footing?embed=top' : 'footing.html?embed=top';
      const embedActive3dSrc = isVercel ? '/footing?embed=active3d' : 'footing.html?embed=active3d';

      host.innerHTML = `
        <div class="doodle-card-hero mb-6 p-4 sm:p-5 md:p-6 relative bg-white border-2.5 border-[#1D2B45] rounded-3xl shadow-[6px_6px_0px_#1D2B45] space-y-4">
          <!-- Header & Primary Action Bar -->
          <div class="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3 border-b-2 border-[#1D2B45] pb-3.5">
            <div>
              <div class="flex items-center gap-2 flex-wrap">
                <h2 class="font-display text-lg sm:text-xl font-black text-[#1D2B45] tracking-tight">
                  ผังความก้าวหน้างานฐานราก ค.ส.ล. 21 ฐาน (ลีน · เหล็กฐาน · เหล็กตอม่อ · ไม้แบบ · คอนกรีต)
                </h2>
                <span id="home-ftg-summary-pill" class="doodle-pill bg-[#ECFDF5] border-[#10B981] text-[#065F46] text-[10.5px] font-mono font-bold"></span>
              </div>
              <p id="home-ftg-date-sub" class="text-xs text-[#3E4B69] font-semibold mt-1"></p>
            </div>

            <div class="flex flex-wrap items-center gap-2 shrink-0">
              <label class="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#FAF5EE] border-2 border-[#1D2B45] text-xs font-bold text-[#1D2B45]">
                <span>📅 วันที่รายงาน:</span>
                <input id="home-ftg-date-picker" type="date" value="${esc(s.reportDate)}" class="bg-transparent font-mono font-extrabold text-xs outline-none cursor-pointer" />
              </label>
              <a href="footing.html" class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#F26B2A] hover:bg-[#E05615] text-white border-2 border-[#1D2B45] font-display text-xs sm:text-sm font-bold shadow-[3px_3px_0px_#1D2B45] transition-all">
                <span>🧱 เปิดหน้า 3D เต็มจอ &amp; รื้อชีตไพล์</span>
                <span>→</span>
              </a>
              <a href="footing.html?report=daily" class="px-3 py-2 rounded-xl bg-white hover:bg-[#FEF3C7] border-2 border-[#1D2B45] text-[#1D2B45] font-display text-xs font-bold shadow-[2px_2px_0px_#1D2B45] transition-all">
                📄 รายงาน PDF 4 หน้า (รวม 3D ในหน้าเดียว)
              </a>
              <a href="footing.html?report=summary" class="px-3 py-2 rounded-xl bg-white hover:bg-[#E0F2FE] border-2 border-[#1D2B45] text-[#1D2B45] font-display text-xs font-bold shadow-[2px_2px_0px_#1D2B45] transition-all">
                📸 แคปส่ง LINE
              </a>
              <button type="button" onclick="enterAppView('residential')" class="px-3 py-2 rounded-xl bg-white hover:bg-[#FFF1F2] border-2 border-[#1D2B45] text-[#1D2B45] font-display text-xs font-bold shadow-[2px_2px_0px_#1D2B45] cursor-pointer transition-all">
                ตรวจห้อง QC
              </button>
            </div>
          </div>

          <!-- Report-Style Legend + 2 Live Engineering Plates (Left: Top Plan with Marks | Right: Live 3D Active Footings!) -->
          <div>
            <div class="flex items-center justify-between flex-wrap gap-2 mb-2">
              <h3 class="font-display text-xs sm:text-sm font-black text-[#1D2B45]">
                ผังแปลน TOP VIEW (ระบุชื่อ F1–F20A : C0–CORE 2A) &amp; โมเดล 3D เฉพาะฐานรากที่ดำเนินงาน
              </h3>
              <div id="home-ftg-legend" class="flex items-center gap-2.5 text-[11px] font-bold text-[#1D2B45] flex-wrap"></div>
            </div>

            <div class="grid grid-cols-1 lg:grid-cols-2 gap-3.5 sm:gap-4">
              <!-- Plate 1: Top Plan -->
              <figure class="border-2 border-[#1D2B45] rounded-xl overflow-hidden bg-white shadow-[3px_3px_0px_#1D2B45] m-0">
                <div class="bg-[#FAF5EE] border-b-2 border-[#1D2B45] px-2.5 sm:px-3 py-1.5 text-[10.5px] sm:text-[11px] font-mono font-bold text-[#1D2B45] flex items-center justify-between gap-2">
                  <span class="truncate">1. แปลน TOP VIEW ระบุชื่อฐานราก (F1–F20A) &amp; ชีตไพล์ 144 แผ่น</span>
                  <span id="home-ftg-3d-badge" class="text-[#065F46] shrink-0"></span>
                </div>
                <div id="home-ftg-3d-slot" class="w-full aspect-[4/3] sm:aspect-[16/10] bg-white">
                  <iframe id="home-ftg-3d-frame" src="${embedTopSrc}" title="แปลน TOP VIEW งานฐานราก 21 ฐาน" class="w-full h-full border-0 bg-white block" loading="eager"></iframe>
                </div>
              </figure>

              <!-- Plate 2: Live 3D Active-Footings Spotlight OR Pit Cross-Section -->
              <figure class="border-2 border-[#1D2B45] rounded-xl overflow-hidden bg-white shadow-[3px_3px_0px_#1D2B45] m-0">
                <div class="bg-[#FAF5EE] border-b-2 border-[#1D2B45] px-2.5 sm:px-3 py-1 text-[10.5px] sm:text-[11px] font-mono font-bold text-[#1D2B45] flex items-center justify-between gap-2">
                  <span id="home-plate2-title" class="truncate">2. 🌟 โมเดล 3D เฉพาะฐานรากที่ดำเนินงาน (หมุนซูมดูเหล็กได้)</span>
                  <div class="inline-flex rounded-full border border-[#1D2B45] overflow-hidden bg-white text-[10px] font-display font-extrabold shrink-0">
                    <button id="btn-home-p2-3d" type="button" class="px-2 py-0.5 cursor-pointer bg-[#1D2B45] text-white">🌟 3D ฐานที่ทำ</button>
                    <button id="btn-home-p2-sec" type="button" class="px-2 py-0.5 border-l border-[#1D2B45] cursor-pointer text-[#1D2B45]">📐 รูปตัดบ่อ SP</button>
                  </div>
                </div>
                <div id="home-ftg-active3d-wrap" class="w-full aspect-[4/3] sm:aspect-[16/10] bg-white">
                  <iframe id="home-ftg-active3d-frame" src="${embedActive3dSrc}" title="โมเดล 3D เฉพาะฐานรากที่ดำเนินงาน" class="w-full h-full border-0 bg-white block" loading="lazy"></iframe>
                </div>
                <div id="home-ftg-sec-slot" class="hidden w-full aspect-[4/3] sm:aspect-[16/10] bg-white"></div>
              </figure>
            </div>
          </div>

          <!-- Quantity-Weighted KPI Cards + Interactive 21-Footing Quick-Update Schedule -->
          <div id="home-ftg-tables-slot" class="grid grid-cols-1 lg:grid-cols-12 gap-4 pt-1"></div>
        </div>
      `;

      const dp = document.getElementById('home-ftg-date-picker');
      if (dp) {
        dp.onchange = (e) => {
          const st = readFootingState();
          st.reportDate = e.target.value || todayIso();
          saveHomeFootingState(st);
        };
      }

      const syncPlate2Toggle = () => {
        const is3d = homePlate2Mode === 'active3d';
        document.getElementById('home-ftg-active3d-wrap')?.classList.toggle('hidden', !is3d);
        document.getElementById('home-ftg-sec-slot')?.classList.toggle('hidden', is3d);
        const b1 = document.getElementById('btn-home-p2-3d');
        const b2 = document.getElementById('btn-home-p2-sec');
        const ttl = document.getElementById('home-plate2-title');
        if (b1) b1.className = `px-2 py-0.5 cursor-pointer ${is3d ? 'bg-[#1D2B45] text-white' : 'text-[#1D2B45]'}`;
        if (b2) b2.className = `px-2 py-0.5 border-l border-[#1D2B45] cursor-pointer ${!is3d ? 'bg-[#1D2B45] text-white' : 'text-[#1D2B45]'}`;
        if (ttl) ttl.textContent = is3d
          ? '2. 🌟 โมเดล 3D เฉพาะฐานรากที่ดำเนินงาน (หมุนซูมดูเหล็กฐาน + ตอม่อได้)'
          : '2. 📐 รูปตัดระดับฐานรากในบ่อ Sheet Pile & ฐานรากนอกบ่อ';
      };
      document.getElementById('btn-home-p2-3d')?.addEventListener('click', () => { homePlate2Mode = 'active3d'; syncPlate2Toggle(); });
      document.getElementById('btn-home-p2-sec')?.addEventListener('click', () => { homePlate2Mode = 'section'; syncPlate2Toggle(); });
    }

    const dpEl = document.getElementById('home-ftg-date-picker');
    if (dpEl && dpEl.value !== s.reportDate) dpEl.value = s.reportDate;

    const pillEl = document.getElementById('home-ftg-summary-pill');
    if (pillEl) {
      pillEl.textContent = `โปรเกรสรวม ${t.overallPct}% (ตามปริมาณ) · เทแล้ว ${t.concM3}/${t.concTotalM3} ม³ (${t.concCnt}/21 ฐาน) · รื้อ SP ${s.spRemoval.removed}/144`;
    }

    const dateEl = document.getElementById('home-ftg-date-sub');
    if (dateEl) {
      dateEl.textContent = `อัปเดต ณ วันที่ ${dateFull} · คิด % ตามปริมาณงานจริงทุกหมวด · กดปุ่มในตารางด้านล่างเพื่ออัปเดตงานรายฐานได้ทันที`;
    }

    const legEl = document.getElementById('home-ftg-legend');
    if (legEl) {
      legEl.innerHTML = `
        <span class="inline-flex items-center gap-1"><span class="inline-block w-3 h-3 bg-white border border-[#1D2B45]"></span>ขาวใส = รอทำ</span>
        <span class="inline-flex items-center gap-1"><span class="inline-block w-3 h-3 bg-[#0066FF] border border-[#1D2B45]"></span>สีฟ้า = ทำวันนี้ (${s.todayFootingsCount} ฐาน)</span>
        <span class="inline-flex items-center gap-1"><span class="inline-block w-3 h-3 bg-[#10B981] border border-[#1D2B45]"></span>สีเขียว = เทเสร็จสะสม (${t.concCnt}/21)</span>
        <span class="inline-flex items-center gap-1"><span class="inline-block w-3 h-3 bg-[#06B6D4] border border-[#1D2B45]"></span>ฟ้ารื้อ = รื้อแบบ/ถอน SP วันนี้ (${(t.stripTodayCnt || 0) + (s.spRemoval.today || 0)})</span>
      `;
    }

    const b3d = document.getElementById('home-ftg-3d-badge');
    if (b3d) b3d.textContent = `รวม ${t.overallPct}% · เริ่มทำแล้ว ${s.activeFootingsCount}/21 ฐาน`;

    const secSlot = document.getElementById('home-ftg-sec-slot');
    if (secSlot) secSlot.innerHTML = renderFootingSectionSvg(s);

    const tblSlot = document.getElementById('home-ftg-tables-slot');
    if (tblSlot) {
      tblSlot.innerHTML = buildFootingTablesHtml(s);
      bindHomeFootingTableEvents();
    }
  }

  // ===========================================================================
  // PART B — SHEET PILE (144 PCS) & 2-LEVEL EXCAVATION (-2.90 / -3.80m) (100% PRESERVED)
  // ===========================================================================
  function readSheetPileState() {
    try {
      const raw = localStorage.getItem(SP_STORAGE_KEY) || localStorage.getItem(LEGACY_SP_KEY);
      if (raw) {
        const p = JSON.parse(raw);
        return {
          excavationDepth: Math.max(0, Math.min(3.80, Number(p.excavationDepth) || 0)),
          statuses: p.statuses && typeof p.statuses === 'object' ? p.statuses : {},
          statusDates: p.statusDates && typeof p.statusDates === 'object' ? p.statusDates : {},
          reportDate: p.reportDate || todayIso(),
          preloadTons: Number(p.preloadTons) || 0,
        };
      }
    } catch (_) {}
    return {
      excavationDepth: 0,
      statuses: {},
      statusDates: {},
      reportDate: todayIso(),
      preloadTons: 0,
    };
  }

  function computeSheetPileStats(state, meta) {
    const items = Array.isArray(meta?.items) ? meta.items : [];
    const statuses = state.statuses || {};
    const statusDates = state.statusDates || {};
    const reportDate = state.reportDate || todayIso();

    const sides = {
      N: { key: 'N', label: 'แนว Grid A–B (เหนือ)', short: 'Grid A–B', spec: 'FSP-3 · 12ม.(15)+13.5ม.(33)', total: 48, done: 0, today: 0, progress: 0, items: [] },
      S: { key: 'S', label: 'แนว Grid E (ใต้)', short: 'Grid E', spec: 'FSP-3 · 12ม.(15)+13.5ม.(33)', total: 48, done: 0, today: 0, progress: 0, items: [] },
      W: { key: 'W', label: 'แนว Grid 3–4 (ตะวันตก)', short: 'Grid 3–4', spec: 'FSP-3 · 12.00 ม. (Case B)', total: 24, done: 0, today: 0, progress: 0, items: [] },
      E: { key: 'E', label: 'แนว Grid 7 (ตะวันออก)', short: 'Grid 7', spec: 'FSP-3 · 13.50 ม. (Case A)', total: 24, done: 0, today: 0, progress: 0, items: [] },
    };
    const caseA = { total: 90, done: 0, lengthM: 13.5, weightTon: 72.9 };
    const caseB = { total: 54, done: 0, lengthM: 12.0, weightTon: 38.88 };

    const spItems = items.filter((x) => x.category === 'sheetpile');
    if (spItems.length > 0) {
      Object.values(sides).forEach((b) => { b.total = 0; });
      caseA.total = 0; caseB.total = 0;
      spItems.forEach((it) => {
        const sKey = it.side === 'Corner' ? 'C' : (it.id.split('_')[1] || 'S').toUpperCase();
        const b = sides[sKey] || sides.S;
        const isB = it.case === 'B' || Number(it.depth_m) === 12;
        b.total += 1;
        b.items.push(it);
        if (isB) caseB.total += 1; else caseA.total += 1;
        if (statuses[it.id] === 'done') {
          b.done += 1;
          if (isB) caseB.done += 1; else caseA.done += 1;
          if (statusDates[it.id] === reportDate) b.today += 1;
        } else if (statuses[it.id] === 'progress') {
          b.progress += 1;
        }
      });
    } else {
      Object.entries(statuses).forEach(([id, st]) => {
        if (!id.startsWith('SP_')) return;
        const sKey = (id.split('_')[1] || 'S').toUpperCase();
        const b = sides[sKey] || sides.S;
        if (st === 'done') {
          b.done += 1;
          if (statusDates[id] === reportDate) b.today += 1;
        } else if (st === 'progress') {
          b.progress += 1;
        }
      });
    }
    caseA.pct = caseA.total ? Math.round((caseA.done / caseA.total) * 100) : 0;
    caseB.pct = caseB.total ? Math.round((caseB.done / caseB.total) * 100) : 0;

    const spTotal = Object.values(sides).reduce((a, s) => a + s.total, 0) || 144;
    const spDone = Object.values(sides).reduce((a, s) => a + s.done, 0);
    const spToday = Object.values(sides).reduce((a, s) => a + s.today, 0);
    const spMeters = +(spDone * 0.4).toFixed(1);
    const spPct = Math.round((spDone / spTotal) * 100);

    const walerDefs = [
      { id: 'WALER_North', len: 18.92 },
      { id: 'WALER_South', len: 18.92 },
      { id: 'WALER_West', len: 8.02 },
      { id: 'WALER_East', len: 8.02 },
    ];
    let walerDoneM = 0;
    walerDefs.forEach((w) => { if (statuses[w.id] === 'done') walerDoneM += w.len; });

    const strutDefs = [
      { id: 'STRUT_01_West', len: 6.57 },
      { id: 'STRUT_02_East', len: 6.57 },
      { id: 'CORNER_NW', len: 6.405 },
      { id: 'CORNER_NE', len: 6.405 },
      { id: 'CORNER_SW', len: 6.405 },
      { id: 'CORNER_SE', len: 6.405 },
    ];
    const strutDone = strutDefs.filter((x) => statuses[x.id] === 'done').length;
    const strutDoneM = +strutDefs.reduce((a, x) => a + (statuses[x.id] === 'done' ? x.len : 0), 0).toFixed(2);
    const bkDone = statuses['BRACKETS_ALL'] === 'done';
    const jackDone = ['JACK_01_West', 'JACK_02_East'].filter((id) => statuses[id] === 'done').length;

    const pcItems = items.filter((x) => x.category === 'packing_concrete');
    let pcDoneM = 0, pcTotalM = 0, pcDoneVol = 0, pcTotalVol = 0;
    pcItems.forEach((it) => {
      const l = Number(it.length_m) || 0;
      const v = Number(it.vol_m3) || 0;
      pcTotalM += l; pcTotalVol += v;
      if (statuses[it.id] === 'done') { pcDoneM += l; pcDoneVol += v; }
    });
    if (pcTotalM === 0) pcTotalM = 55.62;
    if (pcTotalVol === 0) pcTotalVol = 5.936;

    const bracingPct = Math.round(
      ((walerDoneM / 53.88) * 0.35 + (strutDone / 6) * 0.25 + (bkDone ? 0.1 : 0) + (pcDoneM / pcTotalM) * 0.2 + (jackDone / 2) * 0.1) * 100
    );

    const depth = Math.max(0, Math.min(3.80, Number(state.excavationDepth) || 0));
    const stages = [
      { top: 0, bot: 1.5, vol: 255.01 },
      { top: 1.5, bot: 2.5, vol: 170.01 },
      { top: 2.5, bot: 2.90, vol: 68.00 },
      { top: 2.90, bot: 3.80, vol: 93.05 },
    ].map((st) => {
      const th = st.bot - st.top;
      const dug = Math.max(0, Math.min(th, depth - st.top));
      return { ...st, pct: Math.round((dug / th) * 100), dugVol: +(st.vol * (dug / th)).toFixed(2) };
    });
    const exTotalVol = 586.07;
    const exDugVol = +stages.reduce((a, x) => a + x.dugVol, 0).toFixed(2);
    const exPct = Math.min(100, Math.round((exDugVol / exTotalVol) * 100));

    return {
      reportDate,
      statuses,
      statusDates,
      sp: { sides, caseA, caseB, total: spTotal, done: spDone, today: spToday, meters: spMeters, pct: spPct },
      bracing: {
        walerDoneM: +walerDoneM.toFixed(2), walerTotalM: 53.88,
        strutDone, strutTotal: 6, strutDoneM, strutTotalM: 38.76,
        bkDone, jackDone,
        pcDoneM: +pcDoneM.toFixed(2), pcTotalM: +pcTotalM.toFixed(2),
        pcDoneVol: +pcDoneVol.toFixed(2), pcTotalVol: +pcTotalVol.toFixed(2),
        pct: bracingPct,
      },
      ex: { depth, stages, dugVol: exDugVol, totalVol: exTotalVol, pct: exPct },
    };
  }

  function renderSpSectionSvg(s) {
    const depth = Math.max(0, Math.min(3.80, Number(s.ex.depth) || 0));
    const elToY = (d) => {
      if (d <= 1.5) return 64 + (d / 1.5) * (132 - 64);
      if (d <= 2.5) return 132 + ((d - 1.5) / 1.0) * (178 - 132);
      if (d <= 2.90) return 178 + ((d - 2.5) / 0.40) * (206 - 178);
      if (d <= 3.80) return 206 + ((d - 2.90) / 0.90) * (258 - 206);
      return 258 + ((d - 3.80) / 9.70) * (352 - 258);
    };
    const splitX = 235;
    const yW = Math.round(elToY(Math.min(depth, 2.90)));
    const yE = Math.round(elToY(depth));
    const hasBracing = (s.bracing.walerDoneM > 0 || s.bracing.strutDone > 0);
    const remVol = Math.max(0, +(s.ex.totalVol - s.ex.dugVol).toFixed(1));
    const dugHW = Math.max(0, yW - 64);
    const remHW = Math.max(0, 206 - yW);
    const dugHE = Math.max(0, yE - 64);
    const remHE = Math.max(0, 258 - yE);

    return `
      <svg viewBox="0 0 640 400" xmlns="http://www.w3.org/2000/svg" class="w-full aspect-[16/10] bg-white block" style="font-family:'Prompt','Sarabun',sans-serif;">
        <defs>
          <pattern id="home-hatch-soil" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1="0" y1="0" x2="0" y2="10" stroke="#B45309" stroke-width="1.4" stroke-opacity="0.38" />
          </pattern>
          <pattern id="home-hatch-clay" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
            <line x1="0" y1="0" x2="0" y2="12" stroke="#64748B" stroke-width="1" stroke-opacity="0.22" />
          </pattern>
        </defs>
        <rect x="20" y="64" width="420" height="68" fill="#E8DCCB" fill-opacity="0.45" />
        <rect x="20" y="132" width="420" height="46" fill="#DDD0BE" fill-opacity="0.50" />
        <rect x="20" y="178" width="420" height="80" fill="#CBD5E1" fill-opacity="0.40" />
        <rect x="20" y="258" width="420" height="116" fill="#E2E8F0" fill-opacity="0.55" />
        <rect x="20" y="258" width="420" height="116" fill="url(#home-hatch-clay)" />
        <rect x="122" y="206" width="${splitX - 122}" height="52" fill="#CBD5E1" fill-opacity="0.80" />
        <rect x="122" y="206" width="${splitX - 122}" height="52" fill="url(#home-hatch-clay)" />

        <line x1="115" y1="36" x2="115" y2="62" stroke="#1D2B45" stroke-width="1" stroke-dasharray="3,2" />
        <circle cx="115" cy="22" r="14" fill="#FFFFFF" stroke="#1D2B45" stroke-width="2" />
        <text x="115" y="26" text-anchor="middle" font-size="10" font-weight="800" fill="#1D2B45">3–4</text>
        <line x1="425" y1="36" x2="425" y2="62" stroke="#1D2B45" stroke-width="1" stroke-dasharray="3,2" />
        <circle cx="425" cy="22" r="14" fill="#FFFFFF" stroke="#1D2B45" stroke-width="2" />
        <text x="425" y="26" text-anchor="middle" font-size="11" font-weight="800" fill="#1D2B45">7</text>
        <line x1="132" y1="22" x2="408" y2="22" stroke="#1D2B45" stroke-width="1.2" />
        <polygon points="132,22 139,18 139,26" fill="#1D2B45" />
        <polygon points="408,22 401,18 401,26" fill="#1D2B45" />
        <rect x="172" y="11" width="196" height="22" rx="4" fill="#FFFFFF" stroke="#1D2B45" stroke-width="1.2" />
        <text x="270" y="26" text-anchor="middle" font-size="10" font-weight="800" fill="#1D2B45">บ่อ 19.10 ม. (Case B: -2.90 · Case A: -3.80)</text>
        <line x1="20" y1="64" x2="444" y2="64" stroke="#1D2B45" stroke-width="2" />
        <text x="24" y="58" font-size="10" font-weight="800" fill="#1D2B45">GL. 0.00 ม.</text>

        ${dugHW > 0 ? `<rect x="122" y="64" width="${splitX - 122}" height="${dugHW}" fill="#E0F2FE" />` : ''}
        ${remHW > 0 ? `<rect x="122" y="${yW}" width="${splitX - 122}" height="${remHW}" fill="#FDE6C4" /><rect x="122" y="${yW}" width="${splitX - 122}" height="${remHW}" fill="url(#home-hatch-soil)" />` : ''}
        ${dugHE > 0 ? `<rect x="${splitX}" y="64" width="${418 - splitX}" height="${dugHE}" fill="#E0F2FE" />` : ''}
        ${remHE > 0 ? `<rect x="${splitX}" y="${yE}" width="${418 - splitX}" height="${remHE}" fill="#FDE6C4" /><rect x="${splitX}" y="${yE}" width="${418 - splitX}" height="${remHE}" fill="url(#home-hatch-soil)" />` : ''}

        <line x1="122" y1="132" x2="418" y2="132" stroke="#64748B" stroke-width="1" stroke-dasharray="4,3" />
        <line x1="122" y1="178" x2="418" y2="178" stroke="#64748B" stroke-width="1" stroke-dasharray="4,3" />
        <line x1="${splitX}" y1="64" x2="${splitX}" y2="258" stroke="#64748B" stroke-width="1" stroke-dasharray="3,2" />

        <rect x="122" y="104" width="296" height="11" fill="${hasBracing ? '#10B981' : '#FFFFFF'}" fill-opacity="0.94" stroke="${hasBracing ? '#065F46' : '#475569'}" stroke-width="1.5" ${hasBracing ? '' : 'stroke-dasharray="4,2"'} />
        <text x="270" y="112.5" text-anchor="middle" font-size="8.2" font-weight="800" fill="${hasBracing ? '#FFFFFF' : '#334155'}">Waler H-350 / Main &amp; Diagonal Strut · Packing 280 ksc (EL -1.00 ม.)</text>

        <rect x="122" y="198" width="${splitX - 122}" height="8" fill="#94A3B8" fill-opacity="0.85" stroke="#334155" stroke-width="0.9" />
        <rect x="${splitX}" y="250" width="${418 - splitX}" height="8" fill="#94A3B8" fill-opacity="0.85" stroke="#334155" stroke-width="0.9" />

        <polyline points="122,206 ${splitX},206 ${splitX},258 418,258" fill="none" stroke="#DC2626" stroke-width="2.2" stroke-dasharray="5,2.5" />
        <rect x="124" y="211" width="110" height="16" rx="3" fill="#EFF6FF" stroke="#0369A1" stroke-width="1" />
        <text x="179" y="222" text-anchor="middle" font-size="7.9" font-weight="800" fill="#0369A1">Case B -2.90 ม. (ลีน 20ซม.)</text>
        <rect x="242" y="262" width="166" height="17" rx="3" fill="#FEF2F2" stroke="#DC2626" stroke-width="1" />
        <text x="325" y="273.5" text-anchor="middle" font-size="8.2" font-weight="800" fill="#B91C1C">Case A -3.80 ม. (ลีน 20 ซม.)</text>

        ${depth > 0 ? `
          <polyline points="122,${yW} ${splitX},${yW} ${splitX},${yE} 418,${yE}" fill="none" stroke="#0284C7" stroke-width="2.8" />
          <rect x="156" y="${Math.max(66, Math.min(Math.min(yW, yE) - 34, 168))}" width="228" height="30" rx="5" fill="#0284C7" stroke="#1D2B45" stroke-width="1.5" />
          <text x="270" y="${Math.max(78, Math.min(Math.min(yW, yE) - 21, 180))}" text-anchor="middle" font-size="10" font-weight="800" fill="#FFFFFF">ขุดแล้ว EL -${depth.toFixed(2)} ม. (${s.ex.pct}%)</text>
          <text x="270" y="${Math.max(91, Math.min(Math.min(yW, yE) - 8, 193))}" text-anchor="middle" font-size="9" font-weight="700" fill="#E0F2FE">${s.ex.dugVol} / ${s.ex.totalVol} ลบ.ม. (เหลือ ${remVol})</text>
        ` : `
          <rect x="160" y="72" width="220" height="28" rx="5" fill="#FFFFFF" stroke="#1D2B45" stroke-width="1.5" />
          <text x="270" y="85" text-anchor="middle" font-size="10" font-weight="800" fill="#1D2B45">ยังไม่เริ่มขุดดิน (EL 0.00 ม.)</text>
          <text x="270" y="96" text-anchor="middle" font-size="8.8" font-weight="700" fill="#B45309">ปริมาตรรอขุด 2 ระดับ รวม ${s.ex.totalVol} ลบ.ม.</text>
        `}

        <rect x="108" y="60" width="14" height="274" fill="#0369A1" stroke="#0F172A" stroke-width="1.5" />
        <rect x="418" y="60" width="14" height="294" fill="#1D2B45" stroke="#0F172A" stroke-width="1.5" />
        <text x="115" y="348" text-anchor="middle" font-size="8.5" font-weight="800" fill="#0369A1">FSP-3</text>
        <text x="115" y="359" text-anchor="middle" font-size="8.5" font-weight="800" fill="#0369A1">12.0ม.(B)</text>
        <text x="425" y="368" text-anchor="middle" font-size="8.5" font-weight="800" fill="#1D2B45">FSP-3</text>
        <text x="425" y="379" text-anchor="middle" font-size="8.5" font-weight="800" fill="#1D2B45">13.5ม.(A)</text>

        <line x1="122" y1="334" x2="235" y2="334" stroke="#0369A1" stroke-width="1.2" stroke-dasharray="4,2" />
        <line x1="235" y1="354" x2="444" y2="354" stroke="#1D2B45" stroke-width="1.2" stroke-dasharray="4,2" />
        <rect x="132" y="316" width="128" height="16" rx="3" fill="#EFF6FF" stroke="#0369A1" stroke-width="1" />
        <text x="196" y="327" text-anchor="middle" font-size="8.2" font-weight="800" fill="#0369A1">Case B: 54 แผ่น · 12.0 ม.</text>
        <rect x="266" y="337" width="144" height="16" rx="3" fill="#FFFFFF" stroke="#1D2B45" stroke-width="1" />
        <text x="338" y="348" text-anchor="middle" font-size="8.2" font-weight="800" fill="#1D2B45">Case A: 90 แผ่น · 13.5 ม.</text>

        <text x="102" y="99" text-anchor="end" font-size="8.5" font-weight="800" fill="#78350F">S1: 0→-1.5m</text>
        <text x="102" y="158" text-anchor="end" font-size="8.5" font-weight="800" fill="#78350F">S2: -1.5→-2.5</text>
        <text x="102" y="196" text-anchor="end" font-size="8.5" font-weight="800" fill="#0369A1">S3a: -2.90m</text>
        <text x="102" y="236" text-anchor="end" font-size="8.5" font-weight="800" fill="#B91C1C">S3b: -3.80m</text>

        <g font-size="9.2" font-weight="700">
          <rect x="448" y="64" width="182" height="68" fill="#F5EFE6" stroke="#1D2B45" stroke-width="1" />
          <text x="455" y="79" font-size="8.8" font-weight="800" fill="#78350F">EL 0.00 → -1.50 ม. (Stage 1)</text>
          <text x="455" y="94" font-size="9.2" font-weight="800" fill="#1D2B45">L1 ดินถม (Fill)</text>
          <text x="455" y="108" font-size="8.5" fill="#475569">ปริมาตรขุด 255.01 ลบ.ม.</text>
          <rect x="448" y="132" width="182" height="46" fill="#EDE3D5" stroke="#1D2B45" stroke-width="1" />
          <text x="455" y="146" font-size="8.8" font-weight="800" fill="#78350F">EL -1.50 → -2.50 ม. (Stage 2)</text>
          <text x="455" y="160" font-size="9" font-weight="800" fill="#1D2B45">L2 ดินเหนียวปนซิลท์ (170.01 ม³)</text>
          <rect x="448" y="178" width="182" height="80" fill="#E2E8F0" stroke="#1D2B45" stroke-width="1" />
          <text x="455" y="193" font-size="8.5" font-weight="800" fill="#0369A1">S3a: -2.50→-2.90 ม. (68.00 ม³)</text>
          <text x="455" y="207" font-size="8.5" font-weight="800" fill="#B91C1C">S3b: -2.90→-3.80 ม. (93.05 ม³)</text>
          <text x="455" y="223" font-size="8.8" font-weight="800" fill="#1D2B45">L3a ดินเหนียวอ่อน + ลีน 20 ซม.</text>
          <text x="455" y="238" font-size="8.2" fill="#475569">B -2.90 · A -3.80 (ลีน 34.0 ม³)</text>
          <rect x="448" y="258" width="182" height="96" fill="#F1F5F9" stroke="#1D2B45" stroke-width="1" />
          <text x="455" y="275" font-size="8.8" font-weight="800" fill="#DC2626">EL -3.80 → -13.50 ม.</text>
          <text x="455" y="292" font-size="9.2" font-weight="800" fill="#1D2B45">L3 ดินเหนียวอ่อนมาก</text>
          <text x="455" y="307" font-size="8.3" fill="#475569">JIS FSP-III (400×125×13 มม.)</text>
          <text x="455" y="328" font-size="8.5" font-weight="800" fill="#0369A1">ปลาย Case B: EL -12.00 ม.</text>
          <text x="455" y="343" font-size="8.5" font-weight="800" fill="#1D2B45">ปลาย Case A: EL -13.50 ม.</text>
        </g>
      </svg>
    `;
  }

  function buildSpTablesHtml(s) {
    return `
      <div class="lg:col-span-6 overflow-x-auto">
        <h3 class="font-display text-xs font-black text-[#1D2B45] border-b-2 border-[#1D2B45] pb-1 mb-2">
          สรุปความก้าวหน้าหมวดงาน ERSS (รุ่น JIS FSP-III / SP-3)
        </h3>
        <table class="w-full border-collapse border border-[#1D2B45] text-xs">
          <thead>
            <tr class="bg-[#1D2B45] text-white text-left">
              <th class="border border-[#1D2B45] px-2 py-1.5">หมวดงาน (รุ่น &amp; ความยาว)</th>
              <th class="border border-[#1D2B45] px-2 py-1.5 text-right">ผลงานสะสม</th>
              <th class="border border-[#1D2B45] px-2 py-1.5 text-right">เป้าหมาย</th>
              <th class="border border-[#1D2B45] px-2 py-1.5 text-right">%</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td class="border border-[#1D2B45] px-2 py-1.5 font-bold">1. ชีตไพล์ JIS FSP-III · Case A (13.50 ม.)</td>
              <td class="border border-[#1D2B45] px-2 py-1.5 text-right font-mono font-bold text-[#065F46]">${s.sp.caseA.done} แผ่น</td>
              <td class="border border-[#1D2B45] px-2 py-1.5 text-right font-mono">${s.sp.caseA.total} แผ่น (72.9 ตัน)</td>
              <td class="border border-[#1D2B45] px-2 py-1.5 text-right font-mono font-black">${s.sp.caseA.pct}%</td>
            </tr>
            <tr class="bg-[#F0F9FF]/60">
              <td class="border border-[#1D2B45] px-2 py-1.5 font-bold">2. ชีตไพล์ JIS FSP-III · Case B (12.00 ม.)</td>
              <td class="border border-[#1D2B45] px-2 py-1.5 text-right font-mono font-bold text-[#0369A1]">${s.sp.caseB.done} แผ่น</td>
              <td class="border border-[#1D2B45] px-2 py-1.5 text-right font-mono">${s.sp.caseB.total} แผ่น (38.9 ตัน)</td>
              <td class="border border-[#1D2B45] px-2 py-1.5 text-right font-mono font-black">${s.sp.caseB.pct}%</td>
            </tr>
            <tr class="bg-[#FAF5EE]/60">
              <td class="border border-[#1D2B45] px-2 py-1.5 font-bold">3. Waler / Main &amp; Diagonal Strut · Packing (280 ksc) · Preload (20.71 ตัน)</td>
              <td class="border border-[#1D2B45] px-2 py-1.5 text-right font-mono">Waler ${s.bracing.walerDoneM}ม. · Strut/Diag ${s.bracing.strutDone}/6 · PC ${s.bracing.pcDoneVol}ม³</td>
              <td class="border border-[#1D2B45] px-2 py-1.5 text-right font-mono">53.88ม. · 38.76ม. · ${s.bracing.pcTotalVol} ม³</td>
              <td class="border border-[#1D2B45] px-2 py-1.5 text-right font-mono font-black">${s.bracing.pct}%</td>
            </tr>
            <tr>
              <td class="border border-[#1D2B45] px-2 py-1.5 font-bold">4. ขุดดิน 2 ระดับ + ลีน 20 ซม. (Case B -2.90 / Case A -3.80 ม.)</td>
              <td class="border border-[#1D2B45] px-2 py-1.5 text-right font-mono font-bold text-[#0284C7]">EL.-${s.ex.depth.toFixed(2)} ม. (${s.ex.dugVol} ม³)</td>
              <td class="border border-[#1D2B45] px-2 py-1.5 text-right font-mono">586.07 ม³ (+ลีน 34 ม³)</td>
              <td class="border border-[#1D2B45] px-2 py-1.5 text-right font-mono font-black">${s.ex.pct}%</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="lg:col-span-6 overflow-x-auto">
        <h3 class="font-display text-xs font-black text-[#1D2B45] border-b-2 border-[#1D2B45] pb-1 mb-2">
          ตารางจำนวน Sheet Pile JIS FSP-III (400×125×13 มม.) แยกตามแนว
        </h3>
        <table class="w-full border-collapse border border-[#1D2B45] text-[11px]">
          <thead>
            <tr class="bg-[#FAF5EE] text-left">
              <th class="border border-[#1D2B45] px-2 py-1.5">แนว Gridline</th>
              <th class="border border-[#1D2B45] px-2 py-1.5">รุ่น / ความยาว</th>
              <th class="border border-[#1D2B45] px-1.5 py-1.5 text-right">แบบ</th>
              <th class="border border-[#1D2B45] px-1.5 py-1.5 text-right">กดแล้ว</th>
              <th class="border border-[#1D2B45] px-1.5 py-1.5 text-right">เหลือ</th>
              <th class="border border-[#1D2B45] px-1.5 py-1.5 text-right">%</th>
            </tr>
          </thead>
          <tbody>
            ${Object.values(s.sp.sides).map((side) => {
              const pct = side.total ? Math.round((side.done / side.total) * 100) : 0;
              return `<tr>
                <td class="border border-[#1D2B45] px-2 py-1 font-bold whitespace-nowrap">${esc(side.label)}</td>
                <td class="border border-[#1D2B45] px-2 py-1 font-mono text-[10px] text-[#334155] whitespace-nowrap">${esc(side.spec)}</td>
                <td class="border border-[#1D2B45] px-1.5 py-1 text-right font-mono">${side.total}</td>
                <td class="border border-[#1D2B45] px-1.5 py-1 text-right font-mono font-bold text-[#065F46]">${side.done}</td>
                <td class="border border-[#1D2B45] px-1.5 py-1 text-right font-mono text-[#E64C3C]">${side.total - side.done}</td>
                <td class="border border-[#1D2B45] px-1.5 py-1 text-right font-mono font-bold">${pct}%</td>
              </tr>`;
            }).join('')}
            <tr class="bg-slate-100 font-extrabold">
              <td class="border border-[#1D2B45] px-2 py-1">รวมทั้งหมด (SY295)</td>
              <td class="border border-[#1D2B45] px-2 py-1 font-mono text-[10px]">13.5ม.(90) · 12ม.(54) · 111.8ตัน</td>
              <td class="border border-[#1D2B45] px-1.5 py-1 text-right font-mono">${s.sp.total}</td>
              <td class="border border-[#1D2B45] px-1.5 py-1 text-right font-mono text-[#065F46]">${s.sp.done}</td>
              <td class="border border-[#1D2B45] px-1.5 py-1 text-right font-mono text-[#E64C3C]">${s.sp.total - s.sp.done}</td>
              <td class="border border-[#1D2B45] px-1.5 py-1 text-right font-mono">${s.sp.pct}%</td>
            </tr>
          </tbody>
        </table>
      </div>
    `;
  }

  function renderSheetPileDashboard() {
    const host = document.getElementById('portal-sheetpile-panel');
    const state = readSheetPileState();
    const s = computeSheetPileStats(state, cachedSpMeta);
    const dateFull = formatThaiDate(s.reportDate);

    const spBadge = document.getElementById('badge-phase-sheetpile');
    if (spBadge) {
      const avgPct = Math.round((s.sp.pct + s.ex.pct) / 2);
      spBadge.textContent = `${avgPct > 0 ? avgPct : 100}%`;
    }

    if (!host || activeHomePhase !== 'sheetpile') return;

    if (!document.getElementById('home-sp-3d-frame')) {
      host.innerHTML = `
        <div class="doodle-card-hero mb-6 p-4 sm:p-5 md:p-6 relative bg-white border-2.5 border-[#1D2B45] rounded-3xl shadow-[6px_6px_0px_#1D2B45] space-y-5">
          <div class="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 border-b-2 border-[#1D2B45] pb-3.5">
            <div>
              <div class="flex items-center gap-2 flex-wrap">
                <h2 class="font-display text-lg sm:text-xl font-black text-[#1D2B45] tracking-tight">
                  ผังแสดงความก้าวหน้างานป้องกันดิน Sheet Pile &amp; งานขุดดิน
                </h2>
                <span id="home-sp-summary-pill" class="doodle-pill bg-[#ECFDF5] border-[#10B981] text-[#065F46] text-[10.5px] font-mono font-bold"></span>
              </div>
              <p id="home-sp-date-sub" class="text-xs text-[#3E4B69] font-semibold mt-1"></p>
            </div>

            <div class="flex flex-wrap items-center gap-2 shrink-0">
              <a href="sheetpile.html" class="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#F26B2A] hover:bg-[#E05615] text-white border-2 border-[#1D2B45] font-display text-xs sm:text-sm font-bold shadow-[3px_3px_0px_#1D2B45] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none transition-all">
                <span>🛡️ เข้าสู่หน้างาน 3D Sheet Pile &amp; ขุดดิน</span>
                <span>→</span>
              </a>
              <a href="footing.html" class="px-3 py-2 rounded-xl bg-white hover:bg-[#E0F2FE] border-2 border-[#1D2B45] text-[#1D2B45] font-display text-xs font-bold shadow-[2px_2px_0px_#1D2B45] transition-all">
                🧱 ผังฐานราก 3D
              </a>
              <button type="button" onclick="enterAppView('residential')" class="px-3 py-2 rounded-xl bg-white hover:bg-[#FFF1F2] border-2 border-[#1D2B45] text-[#1D2B45] font-display text-xs font-bold shadow-[2px_2px_0px_#1D2B45] cursor-pointer transition-all">
                ตรวจห้อง QC
              </button>
            </div>
          </div>

          <div>
            <div class="flex items-center justify-between flex-wrap gap-2 mb-2.5">
              <h3 class="font-display text-xs sm:text-sm font-black text-[#1D2B45]">
                ผังแปลนแสดงความก้าวหน้า &amp; รูปตัดระดับขุดดิน
              </h3>
              <div id="home-sp-legend" class="flex items-center gap-3 text-[11px] font-bold text-[#1D2B45] flex-wrap"></div>
            </div>

            <div class="grid grid-cols-1 lg:grid-cols-2 gap-3.5 sm:gap-4">
              <figure class="border-2 border-[#1D2B45] rounded-xl overflow-hidden bg-white shadow-[3px_3px_0px_#1D2B45] m-0">
                <div class="bg-[#FAF5EE] border-b-2 border-[#1D2B45] px-2.5 sm:px-3 py-1.5 text-[10.5px] sm:text-[11px] font-mono font-bold text-[#1D2B45] flex items-center justify-between gap-2">
                  <span class="truncate">1. แปลน TOP VIEW 3D โซนชีตไพล์</span>
                  <span id="home-sp-3d-badge" class="text-[#065F46] shrink-0"></span>
                </div>
                <div id="home-sp-3d-slot" class="w-full aspect-[4/3] sm:aspect-[16/10] bg-white">
                  <iframe id="home-sp-3d-frame" src="${window.location.hostname.includes('vercel.app') ? '/sheetpile?embed=top' : 'sheetpile.html?embed=top'}" title="แปลน 3D โซนชีตไพล์และค้ำยัน" class="w-full h-full border-0 bg-white block" loading="eager"></iframe>
                </div>
              </figure>

              <figure class="border-2 border-[#1D2B45] rounded-xl overflow-hidden bg-white shadow-[3px_3px_0px_#1D2B45] m-0">
                <div class="bg-[#FAF5EE] border-b-2 border-[#1D2B45] px-2.5 sm:px-3 py-1.5 text-[10.5px] sm:text-[11px] font-mono font-bold text-[#1D2B45] flex items-center justify-between gap-2">
                  <span class="truncate">2. รูปตัดระดับขุดดิน 2 ระดับ + ลีน 20 ซม. (-2.90 / -3.80 ม.)</span>
                  <span id="home-sp-sec-badge" class="text-[#0284C7] shrink-0"></span>
                </div>
                <div id="home-sp-sec-slot"></div>
              </figure>
            </div>
          </div>

          <div id="home-sp-tables-slot" class="grid grid-cols-1 lg:grid-cols-12 gap-4 pt-1"></div>
        </div>
      `;
    }

    const pillEl = document.getElementById('home-sp-summary-pill');
    if (pillEl) pillEl.textContent = `SP ${s.sp.done}/${s.sp.total} (${s.sp.pct}%) · ขุดดิน EL.-${s.ex.depth.toFixed(2)} ม. (${s.ex.pct}%)`;

    const dateEl = document.getElementById('home-sp-date-sub');
    if (dateEl) dateEl.textContent = `อัปเดต ณ วันที่ ${dateFull} · แสดงผลเชื่อมตรงกับหน้างาน 3D แบบ Real-time`;

    const legEl = document.getElementById('home-sp-legend');
    if (legEl) {
      legEl.innerHTML = `
        <span class="inline-flex items-center gap-1.5"><span class="inline-block w-3 h-3 bg-[#0284C7] border border-[#1D2B45]"></span>ทำวันนี้ (${s.sp.today})</span>
        <span class="inline-flex items-center gap-1.5"><span class="inline-block w-3 h-3 bg-[#10B981] border border-[#1D2B45]"></span>เสร็จสะสม (${s.sp.done})</span>
        <span class="inline-flex items-center gap-1.5"><span class="inline-block w-3 h-3 bg-[#F8FAFC] border border-[#334155]"></span>ยังไม่ทำ (${s.sp.total - s.sp.done})</span>
      `;
    }

    const b3d = document.getElementById('home-sp-3d-badge');
    if (b3d) b3d.textContent = `${s.sp.done}/${s.sp.total} (${s.sp.pct}%)`;

    const bSec = document.getElementById('home-sp-sec-badge');
    if (bSec) bSec.textContent = `EL.-${s.ex.depth.toFixed(2)} ม. (${s.ex.pct}%)`;

    const secSlot = document.getElementById('home-sp-sec-slot');
    if (secSlot) secSlot.innerHTML = renderSpSectionSvg(s);

    const tblSlot = document.getElementById('home-sp-tables-slot');
    if (tblSlot) tblSlot.innerHTML = buildSpTablesHtml(s);
  }

  function renderAllActiveDashboards() {
    renderFootingDashboard();
    renderSheetPileDashboard();
  }

  // ===========================================================================
  // PART C — 3-PHASE HOME SWITCHER & CLOUD SYNC
  // ===========================================================================
  window.switchHomePhase = function (phase) {
    const next = (phase === 'sheetpile' || phase === 'piling') ? phase : 'footing';
    activeHomePhase = next;

    const ftgPanel = document.getElementById('portal-footing-panel');
    const spPanel  = document.getElementById('portal-sheetpile-panel');
    const pilPanel = document.getElementById('portal-piling-panel');

    if (ftgPanel) ftgPanel.classList.toggle('hidden', next !== 'footing');
    if (spPanel)  spPanel.classList.toggle('hidden',  next !== 'sheetpile');
    if (pilPanel) pilPanel.classList.toggle('hidden', next !== 'piling');

    const activeCls = ['bg-[#1D2B45]', 'text-white', 'shadow-[3px_3px_0px_#F26B2A]'];
    const idleCls   = ['bg-white', 'text-[#1D2B45]', 'hover:bg-[#FAF5EE]', 'shadow-[2px_2px_0px_#1D2B45]'];

    [
      { id: 'btn-phase-footing',   key: 'footing' },
      { id: 'btn-phase-sheetpile', key: 'sheetpile' },
      { id: 'btn-phase-piling',    key: 'piling' },
    ].forEach(({ id, key }) => {
      const btn = document.getElementById(id);
      if (!btn) return;
      const isAct = next === key;
      btn.setAttribute('aria-pressed', isAct ? 'true' : 'false');
      activeCls.forEach((c) => btn.classList.toggle(c, isAct));
      idleCls.forEach((c) => btn.classList.toggle(c, !isAct));
    });

    if (next === 'footing') {
      renderFootingDashboard();
    } else if (next === 'sheetpile') {
      renderSheetPileDashboard();
    } else {
      setTimeout(() => window.dispatchEvent(new Event('resize')), 40);
    }
  };

  function init() {
    const hash = (window.location.hash || '').toLowerCase();
    const initial = hash === '#piling' ? 'piling' : (hash === '#sheetpile' ? 'sheetpile' : 'footing');
    window.switchHomePhase(initial);

    // Load Footing BIM Metadata
    fetch('footing_bim_metadata.json?v=20261216_ftg3')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) {
          cachedFtgMeta = data;
          renderFootingDashboard();
        }
      })
      .catch(() => {});

    // Load Sheet Pile Metadata
    fetch('sheetpile_metadata.json?v=20261201_v3')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) {
          cachedSpMeta = data;
          renderSheetPileDashboard();
        }
      })
      .catch(() => {});

    // Single Supabase Sync for both Footing & Sheet Pile Progress
    fetch(SUPABASE_URL + '/rest/v1/project_data?id=eq.1&select=data', {
      headers: { apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + SUPABASE_ANON_KEY },
      cache: 'no-store',
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((rows) => {
        const data = rows?.[0]?.data;
        if (!data || typeof data !== 'object') return;

        // 1. Sync Footing Progress
        const remoteFtg = data.footingProgress;
        if (remoteFtg && typeof remoteFtg === 'object') {
          const localRaw = localStorage.getItem(FTG_STORAGE_KEY);
          const localParsed = localRaw ? JSON.parse(localRaw) : null;
          const localTs = localParsed?.updatedAt ? Date.parse(localParsed.updatedAt) : 0;
          const remoteTs = remoteFtg.updatedAt ? Date.parse(remoteFtg.updatedAt) : 0;
          const hasRemoteFtg = Object.values(remoteFtg.footings || {}).some((r) => r && (r.lean || r.rebar || r.formwork || r.concrete));
          const localFtgEmpty = !localParsed || !Object.values(localParsed.footings || {}).some((r) => r && (r.lean || r.rebar || r.formwork || r.concrete));
          if (!localParsed || (localFtgEmpty && hasRemoteFtg) || remoteTs > localTs) {
            localStorage.setItem(FTG_STORAGE_KEY, JSON.stringify(remoteFtg));
            renderFootingDashboard();
          }
        }

        // 2. Sync Sheet Pile Progress
        const remoteSp = data.sheetpileProgress;
        if (remoteSp && typeof remoteSp === 'object') {
          const localRaw = localStorage.getItem(SP_STORAGE_KEY);
          const localParsed = localRaw ? JSON.parse(localRaw) : null;
          const localTs = localParsed?.updatedAt ? Date.parse(localParsed.updatedAt) : 0;
          const remoteTs = remoteSp.updatedAt ? Date.parse(remoteSp.updatedAt) : 0;
          const hasRemoteSp = (Number(remoteSp.excavationDepth) || 0) > 0
            || Object.values(remoteSp.statuses || {}).some((v) => v === 'done' || v === 'progress');
          const localSpEmpty = !localParsed || (
            (Number(localParsed.excavationDepth) || 0) <= 0
            && !Object.values(localParsed.statuses || {}).some((v) => v === 'done' || v === 'progress')
          );
          if (!localParsed || (localSpEmpty && hasRemoteSp) || remoteTs > localTs) {
            localStorage.setItem(SP_STORAGE_KEY, JSON.stringify(remoteSp));
            renderSheetPileDashboard();
          }
        }
      })
      .catch(() => {});

    window.addEventListener('storage', (e) => {
      if (e.key === FTG_STORAGE_KEY) renderFootingDashboard();
      if (e.key === SP_STORAGE_KEY) renderSheetPileDashboard();
    });
    window.addEventListener('focus', renderAllActiveDashboards);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
