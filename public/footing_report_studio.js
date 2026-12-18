/**
 * PYNN EKKAMAI 12 — Footing & Multi-Step Pit Report Studio (Official Sansiri 4-Page Daily Report PDF + LINE Capture)
 *
 * Preserves 100% of the Official SANSIRI 4-Page Daily Report Format:
 *  - Page 1: รายงานการทำงานประจำวัน (24h Dual Weather Clocks, Row 1: เข็ม 93 ต้น 100%, Row 2: Sheet Pile & ขุดดิน 100%,
 *            Row 3: งานฐานราก 21 ฐาน & บ่อ Sheet Pile [3.1 ลีน · 3.2 เหล็ก · 3.3 ไม้แบบ · 3.4 คอนกรีต · 3.5 สเต็ปในบ่อ],
 *            3-Col Manpower/Equipment, Problems/Materials, Dual Signatures synced project-wide)
 *  - Page 2: รายงานผังความก้าวหน้างานฐานราก & สเต็ปในบ่อ (4-View Engineering Plates + 4-Activity & Zone/Pit-Step Tables)
 *  - Page 3: ภาพถ่ายหน้างาน (6 Photos + Multi-Upload + 1-Click 3D Snapshot)
 *  - Page 4: เอกสารอนุมัติ Consult / Conzol (Shared project-wide table + Excel Paste + Supabase Sync)
 */
(function () {
  'use strict';

  const CONFIG_KEY = 'pynn_ekkamai12_ftg_daily_cfg_v1';
  const SHARED_PILING_CONFIG_KEY = 'PE12_DAILY_REPORT_CONFIG';
  const SUPABASE_URL = 'https://gyzrsrxzzturoqwhuiul.supabase.co';
  const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imd5enJzcnh6enR1cm9xd2h1aXVsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzU0ODYxNDcsImV4cCI6MjA5MTA2MjE0N30.CJAFW3acVnOwb5hvSDO6H0TGPTK__MOTBdgUxUWpM70';
  const SHARED_SIG_FIELDS = ['toCompany', 'recipient', 'authorCompany', 'author', 'authorRole', 'authorSignatureImg', 'reviewerCompany', 'reviewer', 'reviewerRole', 'reviewerSignatureImg', 'conzolMode', 'conzolTitle', 'conzolTable', 'conzolImageUrl', 'conzolRotate90', 'conzolUpdatedAt'];
  const THAI_MONTHS_SHORT = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  const THAI_MONTHS_FULL = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];

  const WEATHER_CYCLE = ['none', 'clear', 'cloudy', 'rain'];
  const WEATHER_PALETTE = {
    none:   { fill: '#FFFFFF', label: 'ไม่ระบุ' },
    clear:  { fill: '#67E8F9', label: 'ปลอดโปร่ง' },
    cloudy: { fill: '#FDE047', label: 'ไม่แจ่มใส' },
    rain:   { fill: '#FDBA74', label: 'ฝนตก' },
  };

  function todayIso() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function formatThaiDateShort(iso) {
    const d = iso ? new Date(iso + 'T00:00:00') : new Date();
    if (Number.isNaN(d.getTime())) return iso || '';
    return `${d.getDate()} ${THAI_MONTHS_SHORT[d.getMonth()]} ${d.getFullYear() + 543}`;
  }

  function formatThaiDateFull(iso) {
    const d = iso ? new Date(iso + 'T00:00:00') : new Date();
    if (Number.isNaN(d.getTime())) return iso || '';
    return `${d.getDate()} ${THAI_MONTHS_FULL[d.getMonth()]} ${d.getFullYear() + 543}`;
  }

  function esc(s) {
    return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function getConzolStatusStyle(rawVal) {
    const up = String(rawVal || '').trim().toUpperCase().replace(/\s+/g, ' ');
    if (!up) return { bg: '#FFFFFF', color: '#1E293B', bold: false };
    if (
      up === 'NP' || up === 'NA' || up === 'N/A' || up === 'NAP' || up === 'R' || up === 'RR' || up === 'R&R' ||
      up.startsWith('NOT APPROV') || up.includes('REJECT') || up.includes('REVISE') ||
      up.includes('ไม่อนุมัติ') || up.includes('ไม่ผ่าน') || up.includes('แก้ไข')
    ) {
      return { bg: '#FEE2E2', color: '#B91C1C', bold: true };
    }
    if (
      up === 'APN' || up === 'AAN' || up === 'AN' || up === 'AP/N' || up === 'AP-N' || up === 'AP(N)' ||
      up.includes('AS NOTE') || up.includes('ตามหมายเหตุ') || up.includes('มีเงื่อนไข')
    ) {
      return { bg: '#FEF3C7', color: '#B45309', bold: true };
    }
    if (up === 'AP' || up === 'APP' || up === 'APPROVE' || up === 'APPROVED' || up.includes('อนุมัติ') || up === 'PASS' || up === 'OK') {
      return { bg: '#DCFCE7', color: '#166534', bold: true };
    }
    if (up === 'UR' || up === 'RV' || up === 'PENDING' || up === 'WAIT' || up.includes('รอตรวจ')) {
      return { bg: '#E0F2FE', color: '#0369A1', bold: true };
    }
    return { bg: '#F8FAFC', color: '#334155', bold: true };
  }

  function getBridge() {
    return window.__FTG_REPORT_BRIDGE__ || null;
  }

  function defaultWeatherHours() {
    const h = {};
    for (let i = 0; i < 24; i++) h[i] = (i >= 8 && i < 17) ? 'clear' : 'none';
    return h;
  }

  function sanitizeLegacyMaterials(list, defaults) {
    if (!Array.isArray(list) || list.length === 0) return defaults.map((x) => ({ ...x }));
    const renamed = [];
    list.forEach((m) => {
      if (m && typeof m.label === 'string' && (/โครงเคร่าเหล็ก SHS 50×50/.test(m.label) || /ชุดไม้แบบไม้อัดฟิล์มดำ 20 มม\. \+ เฟรมเหล็กกล่อง/.test(m.label))) {
        renamed.push({ label: 'ไม้อัดฟิล์มดำ 20 มม. (แบบหล่อคอนกรีต)', count: m.count ?? 183.4, unit: m.unit || 'ตร.ม.' });
        renamed.push({ label: 'เฟรมเหล็กกล่อง (โครงรับไม้แบบ)', count: 1, unit: 'ชุด' });
      } else {
        renamed.push(m);
      }
    });
    const isLegacyDefault = renamed.some((m) => /Lean Concrete|คอนกรีตหยาบ|คอนกรีตโครงสร้างฐานราก|Waterstop/i.test(String(m?.label || '')));
    if (!isLegacyDefault) return renamed;
    const kept = renamed.filter((m) => !/Lean Concrete|คอนกรีตหยาบ|คอนกรีตโครงสร้างฐานราก|Waterstop/i.test(String(m?.label || '')));
    const extras = [
      { label: 'น้ำยาประสานคอนกรีต (Bonding Agent)', count: 2, unit: 'ถัง' },
      { label: 'น้ำยาบ่มคอนกรีต (Curing Compound)', count: 2, unit: 'ถัง' },
      { label: 'น้ำยาทาแบบ (Form Oil) + ลวดผูกเหล็ก / ลูกปูน', count: 1, unit: 'ชุด' },
    ];
    extras.forEach((ex) => {
      if (!kept.some((k) => String(k?.label || '').includes(ex.label.slice(0, 10)))) kept.push({ ...ex });
    });
    return kept;
  }

  function loadCfg() {
    const base = {
      projectName: 'PYNN EKKAMAI 12',
      toCompany: 'บริษัท แสนสิริ จำกัด (มหาชน)',
      recipient: 'คุณ วิสุทธิ์ จันทร์วัฒรังกูล',
      date: todayIso(),
      attachmentPages: 5,
      show3dStripInReport: true,
      workPermit: 'none',
      workPermitOther: '',
      normalHours: '8',
      overtimeHours: '0',
      startTime: '08:00',
      endTime: '17:00',
      weatherImpact: 'none',
      weatherHours: defaultWeatherHours(),
      remarks1: 'แล้วเสร็จ',
      remarks2: 'แล้วเสร็จ',
      remarks31: '',
      remarks32: '',
      remarks33: '',
      remarks34: '',
      remarks35: '',
      remarks36: '',
      remarks4: '',
      p2PlanLayout: 'top_only',
      extraRows: [
        { title: '', location: '', qty: '', done: '', pct: '', remarks: '' },
      ],
      manpower: {
        mgmt: [
          { label: 'ผู้จัดการงานก่อสร้าง', count: 1 },
          { label: 'วิศวกรโครงการ', count: 1 },
          { label: 'โฟร์แมนโครงสร้าง', count: 2 },
          { label: 'เจ้าหน้าที่ความปลอดภัย (จป.)', count: 1 },
          { label: 'ธุรการ / Drawing / QS', count: 1 },
        ],
        workers: [
          { label: 'ช่างเหล็กเสริมฐานราก', count: 8 },
          { label: 'ช่างไม้แบบ / โครงเคร่าเหล็ก', count: 6 },
          { label: 'ช่างปูน / เทลีน & คอนกรีต', count: 6 },
          { label: 'Survey / ช่างสำรวจระดับ', count: 2 },
          { label: 'คนงานสกัดตัดหัวเข็ม / ทั่วไป', count: 5 },
          { label: 'ช่างไฟ / ปั๊มน้ำ', count: 1 },
        ],
        machinery: [
          { label: 'รถแบ็คโฮขุดเปิดหลุมฐานราก', count: 1, unit: 'คัน' },
          { label: 'รถโม่คอนกรีตผสมเสร็จ (Ready-Mix)', count: 2, unit: 'คัน' },
          { label: 'เครื่องจี้เขย่าคอนกรีต (Vibrator)', count: 3, unit: 'เครื่อง' },
          { label: 'เครื่องดัด/ตัดเหล็กไฟฟ้า', count: 2, unit: 'เครื่อง' },
          { label: 'ปั๊มสูบน้ำก้นบ่อ', count: 2, unit: 'เครื่อง' },
        ],
      },
      obstacles: '',
      solutions: '',
      materials: [
        { label: 'เหล็กเส้นเสริมฐานราก DB12 / DB16 / DB20 / DB25 (SD40)', count: 11.05, unit: 'ตัน' },
        { label: 'ไม้อัดฟิล์มดำ 20 มม. (แบบหล่อคอนกรีต)', count: 183.4, unit: 'ตร.ม.' },
        { label: 'เฟรมเหล็กกล่อง (โครงรับไม้แบบ)', count: 1, unit: 'ชุด' },
        { label: 'น้ำยาประสานคอนกรีต (Bonding Agent)', count: 2, unit: 'ถัง' },
        { label: 'น้ำยาบ่มคอนกรีต (Curing Compound)', count: 2, unit: 'ถัง' },
        { label: 'น้ำยาทาแบบ (Form Oil) + ลวดผูกเหล็ก / ลูกปูน', count: 1, unit: 'ชุด' },
      ],
      authorCompany: 'บริษัท แสนสิริ จำกัด (มหาชน)',
      author: 'นายนิวัฒน์ เวียงชัย',
      authorRole: 'ผู้จัดการส่วนก่อสร้าง',
      authorSignatureImg: '',
      reviewerCompany: 'บริษัท แสนสิริ จำกัด (มหาชน)',
      reviewer: 'นายสุวิทย์ สุขศรี',
      reviewerRole: 'ผู้ช่วยผู้จัดการฝ่ายพัฒนาโครงการแนวสูง',
      reviewerSignatureImg: '',
      conzolMode: 'table',
      conzolTitle: 'UPDATE รายการเอกสารอนุมัติ Conzol ประจำวัน',
      conzolImageUrl: '',
      conzolRotate90: false,
      conzolTable: {
        columns: ['ลำดับ', 'ID', 'รายการ', 'STATUS', 'หมายเหตุ'],
        rows: [
          { isGroup: true, label: 'Material' },
          { isGroup: false, cells: ['1', 'PE12-SSRC-SSR-MAT-STR-012:00', 'ขออนุมัติใช้น้ำยาประสานคอนกรีต', 'AP', ''] },
          { isGroup: false, cells: ['2', 'PE12-SSRC-SSR-MAT-STR-013:00', 'ขออนุมัติใช้ปูน Non-Shrink เกร้าท์', 'AP', ''] },
          { isGroup: false, cells: ['3', 'PE12-SSRC-SSR-MAT-STR-002:00', 'ขออนุมัติใช้คอนกรีตสำเร็จรูป', 'AP', ''] },
          { isGroup: false, cells: ['4', 'PE12-SSRC-SSR-MAT-STR-003:00', 'ขออนุมัติใช้เสาเข็ม', 'AP', ''] },
          { isGroup: false, cells: ['5', 'PE12-SSRC-SSR-MAT-STR-004:00', 'ขออนุมัติใช้เหล็กเส้นเสริมคอนกรีต', 'AP', ''] },
          { isGroup: false, cells: ['6', 'PE12-SSRC-SSR-MAT-STR-007:00', 'ขออนุมัติใช้ตะแกรงกัน Joint', 'AP', ''] },
          { isGroup: false, cells: ['7', 'PE12-SSRC-SSR-MAT-STR-005:00', 'ขออนุมัติใช้ Waterstop', 'AP', ''] },
          { isGroup: true, label: 'Shop Drawing' },
          { isGroup: false, cells: ['8', 'PE12-SSRC-SSR-SHOP-STR-002:00', 'แปลนค่าพิกัดเข็ม', 'AP', ''] },
          { isGroup: false, cells: ['9', 'PE12-SSRC-SSR-SHOP-STR-011:00', 'แบบขยายเสาชั้น 1-8', 'AP', ''] },
          { isGroup: false, cells: ['10', 'PE12-SSRC-SSR-SHOP-STR-007:00', 'แปลนโครงสร้างพื้นถังเก็บน้ำชั้นใต้ดิน', 'APN', '***ในกรณีที่มีการขยายหรือปรับแนวผนังถังเก็บน้ำเพื่อเพิ่มปริมาตร ให้นำเสนอต่อผู้ออกแบบอีกครั้ง'] },
          { isGroup: false, cells: ['11', 'PE12-SSRC-SSR-SHOP-STR-008:00', 'รูปตัดถังเก็บน้ำใต้ดิน', 'APN', '***ในกรณีที่มีการขยายหรือปรับแนวผนังถังเก็บน้ำเพื่อเพิ่มปริมาตร ให้นำเสนอต่อผู้ออกแบบอีกครั้ง'] },
        ],
      },
    };

    let merged = { ...base };
    try {
      const raw = localStorage.getItem(CONFIG_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        merged = {
          ...merged,
          ...parsed,
          weatherHours: { ...base.weatherHours, ...(parsed.weatherHours || {}) },
          manpower: {
            mgmt: parsed.manpower?.mgmt || base.manpower.mgmt,
            workers: parsed.manpower?.workers || base.manpower.workers,
            machinery: parsed.manpower?.machinery || base.manpower.machinery,
          },
          materials: sanitizeLegacyMaterials(parsed.materials, base.materials),
          extraRows: Array.isArray(parsed.extraRows) ? parsed.extraRows.slice(0, 1) : base.extraRows,
        };
      }
    } catch (_) {}

    // Sync shared Conzol & signature fields from project-wide store
    try {
      const sharedRaw = localStorage.getItem(SHARED_PILING_CONFIG_KEY);
      if (sharedRaw) {
        const sc = JSON.parse(sharedRaw);
        SHARED_SIG_FIELDS.forEach((k) => {
          if (sc[k] !== undefined && sc[k] !== null && sc[k] !== '') merged[k] = sc[k];
        });
      }
    } catch (_) {}

    merged.date = getBridge()?.getState?.()?.reportDate || todayIso();
    return merged;
  }

  let cfgSyncTimer = null;
  let cfgSyncInFlight = false;
  let cfgSyncStatus = { state: 'idle', timeStr: '' };

  function updateCloudSyncBadge() {
    const btn = document.getElementById('ftg-cz-sync-supabase');
    if (!btn) return;
    if (cfgSyncStatus.state === 'syncing') {
      btn.textContent = '⏳ กำลังซิงค์...';
    } else if (cfgSyncStatus.state === 'synced') {
      btn.textContent = cfgSyncStatus.timeStr ? `☁️ ซิงค์แล้ว ${cfgSyncStatus.timeStr}` : '☁️ ซิงค์แล้ว';
    } else if (cfgSyncStatus.state === 'error') {
      btn.textContent = '⚠️ ซิงค์ไม่สำเร็จ';
    } else {
      btn.textContent = '☁️ ซิงค์ Supabase';
    }
  }

  async function pushReportCfgToSupabase(cfg, opts = {}) {
    if (cfgSyncInFlight) return false;
    cfgSyncInFlight = true;
    cfgSyncStatus = { state: 'syncing', timeStr: cfgSyncStatus.timeStr };
    updateCloudSyncBadge();
    try {
      const getRes = await fetch(SUPABASE_URL + '/rest/v1/project_data?id=eq.1&select=data', {
        headers: { apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + SUPABASE_ANON_KEY },
        cache: 'no-store',
      });
      if (!getRes.ok) throw new Error('GET HTTP ' + getRes.status);
      const rows = await getRes.json();
      if (!rows?.[0]?.data) throw new Error('Empty project_data');
      const data = rows[0].data;
      const nowIso = new Date().toISOString();
      const conzolTs = cfg.conzolUpdatedAt || nowIso;

      const existingDr = (data.dailyReportConfig && typeof data.dailyReportConfig === 'object') ? data.dailyReportConfig : {};
      const sharedPatch = {};
      SHARED_SIG_FIELDS.forEach((k) => { if (cfg[k] !== undefined) sharedPatch[k] = cfg[k]; });
      sharedPatch.conzolUpdatedAt = conzolTs;
      data.dailyReportConfig = { ...existingDr, ...sharedPatch };
      data.dailyReportConfigLastUpdated = nowIso;
      data.conzolLastUpdated = conzolTs;

      data.footingReportCfg = {
        projectName: cfg.projectName,
        workPermit: cfg.workPermit,
        workPermitOther: cfg.workPermitOther,
        normalHours: cfg.normalHours,
        overtimeHours: cfg.overtimeHours,
        startTime: cfg.startTime,
        endTime: cfg.endTime,
        weatherImpact: cfg.weatherImpact,
        weatherHours: cfg.weatherHours,
        attachmentPages: cfg.attachmentPages,
        remarks1: cfg.remarks1,
        remarks2: cfg.remarks2,
        remarks31: cfg.remarks31,
        remarks32: cfg.remarks32,
        remarks33: cfg.remarks33,
        remarks34: cfg.remarks34,
        remarks35: cfg.remarks35,
        remarks36: cfg.remarks36,
        remarks4: cfg.remarks4,
        p2PlanLayout: cfg.p2PlanLayout,
        show3dStripInReport: cfg.show3dStripInReport,
        extraRows: cfg.extraRows,
        manpower: cfg.manpower,
        materials: cfg.materials,
        obstacles: cfg.obstacles,
        solutions: cfg.solutions,
        updatedAt: cfg.updatedAt || nowIso,
      };

      const patchRes = await fetch(SUPABASE_URL + '/rest/v1/project_data?id=eq.1', {
        method: 'PATCH',
        headers: {
          apikey: SUPABASE_ANON_KEY,
          Authorization: 'Bearer ' + SUPABASE_ANON_KEY,
          'Content-Type': 'application/json',
          Prefer: 'return=minimal',
        },
        body: JSON.stringify({ data }),
      });
      if (!patchRes.ok) throw new Error('PATCH HTTP ' + patchRes.status);
      const d = new Date();
      cfgSyncStatus = { state: 'synced', timeStr: `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` };
      updateCloudSyncBadge();
      if (opts.showToast) getBridge()?.showToast?.(opts.toastMsg || '☁️ ซิงค์ข้อมูลรายงานขึ้น Supabase แล้ว');
      return true;
    } catch (e) {
      cfgSyncStatus = { state: 'error', timeStr: cfgSyncStatus.timeStr };
      updateCloudSyncBadge();
      return false;
    } finally {
      cfgSyncInFlight = false;
    }
  }

  function saveCfg(cfg, opts = {}) {
    const nowIso = new Date().toISOString();
    if (!opts.skipCloud) {
      cfg.updatedAt = nowIso;
      if (opts.conzol) cfg.conzolUpdatedAt = nowIso;
    }
    try { localStorage.setItem(CONFIG_KEY, JSON.stringify(cfg)); } catch (_) {}
    try {
      const existing = JSON.parse(localStorage.getItem(SHARED_PILING_CONFIG_KEY) || '{}');
      SHARED_SIG_FIELDS.forEach((k) => { if (cfg[k] !== undefined) existing[k] = cfg[k]; });
      localStorage.setItem(SHARED_PILING_CONFIG_KEY, JSON.stringify(existing));
    } catch (_) {}

    if (!opts.skipCloud) {
      clearTimeout(cfgSyncTimer);
      if (opts.immediate) pushReportCfgToSupabase(cfg, opts);
      else cfgSyncTimer = setTimeout(() => pushReportCfgToSupabase(cfg, opts), 650);
    }
  }

  async function pullSharedCfgFromSupabase(cfg, onUpdated) {
    if (cfgSyncInFlight) return;
    try {
      const res = await fetch(SUPABASE_URL + '/rest/v1/project_data?id=eq.1&select=data', {
        headers: { apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + SUPABASE_ANON_KEY },
        cache: 'no-store',
      });
      if (!res.ok) return;
      const rows = await res.json();
      const data = rows?.[0]?.data;
      if (!data) return;
      let changed = false;

      const sc = data.dailyReportConfig;
      if (sc && typeof sc === 'object') {
        SHARED_SIG_FIELDS.forEach((k) => {
          if (sc[k] !== undefined && sc[k] !== null && sc[k] !== '' && JSON.stringify(cfg[k]) !== JSON.stringify(sc[k])) {
            cfg[k] = sc[k];
            changed = true;
          }
        });
      }
      const rf = data.footingReportCfg;
      if (rf && typeof rf === 'object') {
        const remoteTs = Date.parse(rf.updatedAt || '') || 0;
        const localTs = Date.parse(cfg.updatedAt || '') || 0;
        if (!localTs || remoteTs > localTs) {
          Object.keys(rf).forEach((k) => {
            if (rf[k] !== undefined && JSON.stringify(cfg[k]) !== JSON.stringify(rf[k])) {
              cfg[k] = k === 'materials' ? sanitizeLegacyMaterials(rf[k], defaultCfg().materials) : rf[k];
              changed = true;
            }
          });
        }
      }
      if (changed) {
        saveCfg(cfg, { skipCloud: true });
        if (typeof onUpdated === 'function') onUpdated();
      }
    } catch (_) {}
  }

  function getStats() {
    return getBridge()?.computeStats?.() || {
      reportDate: todayIso(),
      totals: {
        count: 21,
        leanCnt: 0, leanTodayCnt: 0, leanM2: 0, leanTodayM2: 0, leanTotalM2: 284.4, leanPct: 0,
        rebarFtgCnt: 0, rebarFtgTodayCnt: 0, rebarFtgKg: 0, rebarFtgTodayKg: 0, rebarFtgTotalKg: 10315.5, rebarFtgTon: 0, rebarFtgTotalTon: 10.32, rebarFtgPct: 0,
        rebarPedCnt: 0, rebarPedTargetCnt: 17, rebarPedTodayCnt: 0, rebarPedKg: 0, rebarPedTodayKg: 0, rebarPedTotalKg: 736.2, rebarPedTon: 0, rebarPedTotalTon: 0.74, rebarPedPct: 0,
        rebarCnt: 0, rebarTodayCnt: 0, rebarKg: 0, rebarTotalKg: 11051.7, rebarTon: 0, rebarTotalTon: 11.05, rebarPct: 0,
        formCnt: 0, formTodayCnt: 0, formM2: 0, formTodayM2: 0, formTotalM2: 183.4, formPct: 0,
        concCnt: 0, concTodayCnt: 0, concM3: 0, concTodayM3: 0, concTotalM3: 155.59, concPct: 0,
        stripCnt: 0, stripTodayCnt: 0, stripM2: 0, stripTodayM2: 0, stripTotalM2: 183.4, stripPct: 0,
        overallPct: 0,
      },
      perFooting: [],
      zones: {},
      spRemoval: {
        total: 144, removed: 0, remaining: 144, today: 0, pct: 0,
        sides: {
          N: { key: 'N', label: 'แนวเหนือ Grid A–B', total: 48, removed: 0, today: 0 },
          S: { key: 'S', label: 'แนวใต้ Grid E',     total: 48, removed: 0, today: 0 },
          W: { key: 'W', label: 'แนวตะวันตก Grid 3–4',total: 24, removed: 0, today: 0 },
          E: { key: 'E', label: 'แนวตะวันออก Grid 7', total: 24, removed: 0, today: 0 },
        },
        bracingTotal: 10, bracingRemoved: 0, bracingToday: 0,
      },
      pit: { steps: [], overallPct: 0, concDoneM3: 0, concTotalM3: 88.64 },
      todayItems: [],
    };
  }

  // Architectural SVG Cross-Section of Outside Footings (-0.70..-2.10m) + Multi-Step Sheet Pile Pit (Step 1-8, -3.60m -> -0.25m)
  function renderFootingPitSectionSvg(s) {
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
    const s7aDone = isStepDone('STEP5');
    const s7bDone = isStepDone('STEP6');

    return `
      <svg viewBox="0 0 640 400" xmlns="http://www.w3.org/2000/svg" class="w-full aspect-[16/10] bg-white block" style="font-family:'Prompt','Sarabun',sans-serif;">
        <!-- Background Soil Layers -->
        <rect x="16" y="64" width="430" height="84" fill="#F5EFE6" />
        <rect x="16" y="148" width="430" height="72" fill="#EDE3D5" />
        <rect x="16" y="220" width="430" height="156" fill="#E2E8F0" />

        <!-- GL 0.00 Line -->
        <line x1="16" y1="64" x2="446" y2="64" stroke="#1D2B45" stroke-width="2" />
        <text x="22" y="57" font-size="9.5" font-weight="800" fill="#1D2B45">GL. ±0.00 ม.</text>

        <!-- Outside Footing Example (Left of Pit: Grid 1-3, BOT -1.60m) -->
        <rect x="30" y="148" width="54" height="6" fill="#EAB308" stroke="#1D2B45" stroke-width="1" />
        <rect x="34" y="108" width="46" height="40" fill="${s.totals.concCnt > 0 ? '#10B981' : '#E0F2FE'}" stroke="#1D2B45" stroke-width="1.5" />
        <line x1="38" y1="142" x2="76" y2="142" stroke="#7C3AED" stroke-width="2" stroke-dasharray="3,1.5" />
        <rect x="51" y="76" width="12" height="32" fill="#CBD5E1" stroke="#1D2B45" stroke-width="1.2" />
        <text x="57" y="128" text-anchor="middle" font-size="8" font-weight="800" fill="#1D2B45">F5/F6</text>
        <text x="57" y="138" text-anchor="middle" font-size="7.2" font-weight="700" fill="#1D2B45">นอกบ่อ</text>
        <text x="57" y="166" text-anchor="middle" font-size="7.2" font-weight="800" fill="#92400E">ลีน+เข็ม I-40</text>

        <!-- Excavated Pit Void (Grid 3-4 to Grid 7) -->
        <rect x="114" y="64" width="118" height="162" fill="#F8FAFC" />
        <rect x="232" y="64" width="186" height="214" fill="#F8FAFC" />

        <!-- Left & Right Sheet Pile Walls -->
        <rect x="102" y="58" width="12" height="284" fill="#0369A1" stroke="#1D2B45" stroke-width="1.4" />
        <rect x="418" y="58" width="12" height="304" fill="#1D2B45" stroke="#0F172A" stroke-width="1.4" />

        <!-- Grid Bubbles -->
        <circle cx="108" cy="22" r="13" fill="#FFFFFF" stroke="#1D2B45" stroke-width="1.8" />
        <text x="108" y="25.5" text-anchor="middle" font-size="9.5" font-weight="800" fill="#1D2B45">3–4</text>
        <circle cx="232" cy="22" r="13" fill="#FFFFFF" stroke="#1D2B45" stroke-width="1.8" />
        <text x="232" y="25.5" text-anchor="middle" font-size="9.5" font-weight="800" fill="#1D2B45">5–6</text>
        <circle cx="424" cy="22" r="13" fill="#FFFFFF" stroke="#1D2B45" stroke-width="1.8" />
        <text x="424" y="25.5" text-anchor="middle" font-size="9.5" font-weight="800" fill="#1D2B45">7</text>

        <!-- Bracing Strut @ EL -1.00m (Dashed if removed in Step 6!) -->
        <rect x="114" y="112" width="304" height="10" fill="${s6Done ? '#F1F5F9' : '#F26B2A'}" fill-opacity="${s6Done ? '0.5' : '0.9'}" stroke="#1D2B45" stroke-width="1.2" ${s6Done ? 'stroke-dasharray="4,3"' : ''} />
        <text x="266" y="120" text-anchor="middle" font-size="7.8" font-weight="800" fill="${s6Done ? '#64748B' : '#FFFFFF'}">
          ${s6Done ? 'รื้อถอนค้ำยัน Strut EL -1.00 ม. แล้ว (Step 6 เสร็จ)' : 'ค้ำยัน Waler / Strut H-350 @ EL -1.00 ม. (รื้อใน Step 6)'}
        </text>

        <!-- Step 2: 20cm Pit Lean Pads (Case B -2.70m & Case A -3.60m) -->
        <rect x="114" y="216" width="118" height="10" fill="${s2Done ? '#EAB308' : '#E2E8F0'}" stroke="#1D2B45" stroke-width="1" />
        <rect x="232" y="268" width="186" height="10" fill="${s2Done ? '#EAB308' : '#E2E8F0'}" stroke="#1D2B45" stroke-width="1" />

        <!-- Step 3 (Pour 1): F20A (-2.70 -> -1.70m) & F1:C0 (-3.45 -> -2.75m) -->
        <rect x="128" y="164" width="92" height="52" fill="${s3Done ? '#10B981' : '#DBEAFE'}" stroke="#1D2B45" stroke-width="1.5" />
        <text x="174" y="188" text-anchor="middle" font-size="9" font-weight="800" fill="${s3Done ? '#FFFFFF' : '#1D2B45'}">F20A (Step 3)</text>
        <text x="174" y="201" text-anchor="middle" font-size="7.5" font-weight="700" fill="${s3Done ? '#ECFDF5' : '#1E3A8A'}">35.88 ม³ · -1.70ม.</text>

        <rect x="382" y="230" width="28" height="38" fill="${s3Done ? '#10B981' : '#DBEAFE'}" stroke="#1D2B45" stroke-width="1.3" />
        <text x="396" y="252" text-anchor="middle" font-size="6.8" font-weight="800" fill="${s3Done ? '#FFFFFF' : '#1D2B45'}">F1:C0</text>

        <!-- Step 4 (Pour 2): F18A Lift 1 (-3.60 -> -2.50m) + SW1 Base Slab (-2.75 -> -2.50m) -->
        <rect x="238" y="212" width="92" height="56" fill="${s4Done ? '#10B981' : '#EDE9FE'}" stroke="#1D2B45" stroke-width="1.5" />
        <text x="284" y="238" text-anchor="middle" font-size="8.8" font-weight="800" fill="${s4Done ? '#FFFFFF' : '#1D2B45'}">F18A Lift 1 (S4)</text>
        <text x="284" y="251" text-anchor="middle" font-size="7.3" font-weight="700" fill="${s4Done ? '#ECFDF5' : '#5B21B6'}">EL -3.60 → -2.50ม.</text>

        <rect x="330" y="230" width="52" height="38" fill="#FDE68A" fill-opacity="0.65" stroke="#92400E" stroke-width="0.9" stroke-dasharray="2,2" />
        <text x="356" y="252" text-anchor="middle" font-size="6.8" font-weight="700" fill="#92400E">ทราย+ลีน</text>
        <rect x="330" y="212" width="80" height="18" fill="${s4Done ? '#10B981' : '#EDE9FE'}" stroke="#1D2B45" stroke-width="1.4" />
        <text x="370" y="224" text-anchor="middle" font-size="7.5" font-weight="800" fill="${s4Done ? '#FFFFFF' : '#1D2B45'}">พื้นถังน้ำ SW1 (S4)</text>

        <!-- Step 5 (Pour 3): F18A Lift 2 Cap 30cm (-2.50 -> -2.20m) + Starter Wall (-2.00m) + Waterstop -->
        <rect x="238" y="194" width="92" height="18" fill="${s5Done ? '#059669' : '#FEF3C7'}" stroke="#1D2B45" stroke-width="1.4" />
        <text x="284" y="206" text-anchor="middle" font-size="7.4" font-weight="800" fill="${s5Done ? '#FFFFFF' : '#92400E'}">F18A Cap 30ซม. (S5)</text>
        <rect x="398" y="182" width="12" height="30" fill="${s5Done ? '#059669' : '#FEF3C7'}" stroke="#1D2B45" stroke-width="1.2" />

        <!-- Step 6: Sand Backfill + Bracing Lean @ EL -1.70m -->
        <rect x="114" y="164" width="14" height="52" fill="${s6Done ? '#FCD34D' : '#F1F5F9'}" stroke="#1D2B45" stroke-width="0.9" />
        <rect x="410" y="164" width="8" height="48" fill="${s6Done ? '#FCD34D' : '#F1F5F9'}" stroke="#1D2B45" stroke-width="0.9" />

        <!-- Step 7A & 7B: Core 1A, Core 2A & Water Tank W2 Walls up to EL -0.25m -->
        <rect x="142" y="78" width="12" height="86" fill="${s7aDone ? '#10B981' : '#F8FAFC'}" stroke="#1D2B45" stroke-width="1.2" stroke-dasharray="${s7aDone ? '' : '3,2'}" />
        <rect x="196" y="78" width="12" height="86" fill="${s7aDone ? '#10B981' : '#F8FAFC'}" stroke="#1D2B45" stroke-width="1.2" stroke-dasharray="${s7aDone ? '' : '3,2'}" />
        <text x="175" y="96" text-anchor="middle" font-size="7.5" font-weight="800" fill="#1D2B45">CORE 1A (S7A)</text>

        <rect x="246" y="78" width="12" height="116" fill="${s7bDone ? '#10B981' : '#F8FAFC'}" stroke="#1D2B45" stroke-width="1.2" stroke-dasharray="${s7bDone ? '' : '3,2'}" />
        <rect x="318" y="78" width="12" height="116" fill="${s7bDone ? '#10B981' : '#F8FAFC'}" stroke="#1D2B45" stroke-width="1.2" stroke-dasharray="${s7bDone ? '' : '3,2'}" />
        <rect x="398" y="78" width="12" height="104" fill="${s7bDone ? '#10B981' : '#F8FAFC'}" stroke="#1D2B45" stroke-width="1.2" stroke-dasharray="${s7bDone ? '' : '3,2'}" />
        <text x="288" y="96" text-anchor="middle" font-size="7.5" font-weight="800" fill="#1D2B45">CORE 2A (S7B)</text>
        <text x="364" y="96" text-anchor="middle" font-size="7.5" font-weight="800" fill="#0369A1">ถังน้ำ W2 (S7B)</text>

        <!-- Right Legend Box: 8 Pit Steps Live Checklist -->
        <g font-size="8.5" font-weight="700">
          <rect x="452" y="20" width="176" height="356" rx="6" fill="#FAF5EE" stroke="#1D2B45" stroke-width="1.4" />
          <rect x="452" y="20" width="176" height="24" rx="6" fill="#1D2B45" />
          <text x="540" y="36" text-anchor="middle" font-size="9.2" font-weight="800" fill="#FFFFFF">สเต็ปในบ่อ Sheet Pile (${s.pit.overallPct}%)</text>
          ${(pitSteps.length ? pitSteps : [
            { code: 'Step 1', short: 'ขุดดิน -2.90/-3.80ม.', pct: 100 },
            { code: 'Step 2', short: 'ลีน 20ซม.+ตัดเข็ม 41 ต้น', pct: 0 },
            { code: 'Step 3', short: 'เท F20A & F1:C0×3', pct: 0 },
            { code: 'Step 4', short: 'เท F18A(L1) & พื้น SW1', pct: 0 },
            { code: 'Step 5', short: 'ท็อป F18A+Waterstop', pct: 0 },
            { code: 'Step 6', short: 'ลีนยัน -1.70 & ถอด Strut', pct: 0 },
            { code: 'Step 7A', short: 'เทผนังลิฟต์ CORE 1A', pct: 0 },
            { code: 'Step 7B', short: 'เทผนัง CORE 2A & W2', pct: 0 },
            { code: 'Step 8', short: 'ถอดแบบผนังจบงานบ่อ', pct: 0 },
          ]).map((ps, idx) => {
            const y = 54 + idx * 35;
            const done = ps.pct === 100;
            const part = ps.pct > 0 && ps.pct < 100;
            return `
              <rect x="460" y="${y}" width="160" height="29" rx="4" fill="${done ? '#DCFCE7' : (part ? '#FEF3C7' : '#FFFFFF')}" stroke="${done ? '#10B981' : '#CBD5E1'}" stroke-width="1.1" />
              <text x="467" y="${y + 12}" font-size="8" font-weight="800" fill="${done ? '#065F46' : '#1D2B45'}">${esc(ps.code)} · ${esc(ps.short || '')}</text>
              <text x="613" y="${y + 23}" text-anchor="end" font-size="8" font-family="Space Mono,monospace" font-weight="800" fill="${done ? '#059669' : (part ? '#B45309' : '#64748B')}">${ps.pct}%</text>
              <rect x="467" y="${y + 18}" width="112" height="5" rx="2.5" fill="#E2E8F0" />
              <rect x="467" y="${y + 18}" width="${Math.round(1.12 * ps.pct)}" height="5" rx="2.5" fill="${done ? '#10B981' : '#F26B2A'}" />
            `;
          }).join('')}
        </g>
      </svg>
    `;
  }
  window.renderFootingPitSectionSvg = renderFootingPitSectionSvg;

  function buildWeatherClockSvg(clockType, weatherHours) {
    const hours = clockType === 'day'
      ? [12, 13, 14, 15, 16, 17, 6, 7, 8, 9, 10, 11]
      : [0, 1, 2, 3, 4, 5, 18, 19, 20, 21, 22, 23];
    const cx = 74, cy = 57, r = 38, deg2rad = Math.PI / 180;
    let pathsHtml = '', spokesHtml = '', labelsHtml = '';

    hours.forEach((h, idx) => {
      const startDeg = -90 + idx * 30;
      const endDeg = startDeg + 30;
      const x1 = (cx + r * Math.cos(startDeg * deg2rad)).toFixed(2);
      const y1 = (cy + r * Math.sin(startDeg * deg2rad)).toFixed(2);
      const x2 = (cx + r * Math.cos(endDeg * deg2rad)).toFixed(2);
      const y2 = (cy + r * Math.sin(endDeg * deg2rad)).toFixed(2);
      const st = (weatherHours && weatherHours[h]) || 'none';
      const pal = WEATHER_PALETTE[st] || WEATHER_PALETTE.none;
      const d = `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 0 1 ${x2} ${y2} Z`;
      pathsHtml += `<path d="${d}" fill="${pal.fill}" data-weather-hour="${h}" class="cursor-pointer"><title>${String(h).padStart(2, '0')}:00 (${pal.label})</title></path>`;
    });

    hours.forEach((h, idx) => {
      const rad = (-90 + idx * 30) * deg2rad;
      const cosA = Math.cos(rad), sinA = Math.sin(rad);
      const isCard = idx % 3 === 0;
      const xEdge = (cx + r * cosA).toFixed(2);
      const yEdge = (cy + r * sinA).toFixed(2);
      spokesHtml += `<line x1="${cx}" y1="${cy}" x2="${xEdge}" y2="${yEdge}" stroke="${isCard ? '#0f172a' : '#475569'}" stroke-width="${isCard ? '1.15' : '0.65'}" pointer-events="none" />`;
      if (isCard) {
        const lbl = `${String(h).padStart(2, '0')}:00`;
        let lx = cx, ly = cy, anchor = 'middle';
        if (idx === 0) ly = cy - r - 6;
        else if (idx === 3) { lx = cx + r + 5; ly = cy + 3; anchor = 'start'; }
        else if (idx === 6) ly = cy + r + 12;
        else if (idx === 9) { lx = cx - r - 5; ly = cy + 3; anchor = 'end'; }
        labelsHtml += `<text x="${lx}" y="${ly}" text-anchor="${anchor}" font-size="9.5" font-weight="800" fill="#0f172a" pointer-events="none">${lbl}</text>`;
      } else {
        const lx = (cx + (r + 9.2) * cosA).toFixed(1);
        const ly = (cy + (r + 9.2) * sinA + 2.5).toFixed(1);
        labelsHtml += `<text x="${lx}" y="${ly}" text-anchor="middle" font-size="7.5" font-weight="700" fill="#334155" pointer-events="none">${String(h).padStart(2, '0')}</text>`;
      }
    });

    return `
      <svg viewBox="0 0 148 114" style="width:118px;height:92px;" class="select-none overflow-visible shrink-0">
        ${pathsHtml}${spokesHtml}
        <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#0f172a" stroke-width="1.4" pointer-events="none" />
        <circle cx="${cx}" cy="${cy}" r="1.8" fill="#0f172a" pointer-events="none" />
        ${labelsHtml}
      </svg>
    `;
  }

  function buildFootingLineMessage(customCfg) {
    const cfg = customCfg || loadCfg();
    const s = getStats();
    const t = s.totals;
    const spR = s.spRemoval || { total: 144, removed: 0, today: 0, pct: 0 };
    const dateLabel = formatThaiDateShort(s.reportDate || cfg.date);
    const pitSteps = Array.isArray(s.pit?.steps) ? s.pit.steps : [];
    const doneSteps = pitSteps.filter((st) => st.isDone);

    // Group identical today items (e.g. F1 : C0 B/C/E with same stages & %) while showing exact per-footing %!
    const todayGrouped = new Map();
    (s.todayItems || []).forEach((it) => {
      const baseMark = String(it.mark || '').replace(/\s*\([BCE]\)$/i, '').trim();
      const stageTxt = (it.stages || []).join(', ');
      const pctVal = it.pct ?? 0;
      const gKey = `${baseMark}||${stageTxt}||${pctVal}`;
      if (!todayGrouped.has(gKey)) {
        todayGrouped.set(gKey, { baseMark, stageTxt, pctVal, count: 1 });
      } else {
        todayGrouped.get(gKey).count += 1;
      }
    });

    const todayBullets = Array.from(todayGrouped.values()).map((g) => {
      const donePhrase = `${g.stageTxt}เสร็จแล้ว`;
      const pctPhrase = g.pctVal >= 100
        ? (g.count > 1 ? `จบครบฐานละ 100%` : `จบครบฐานนี้ 100%`)
        : (g.count > 1 ? `ก้าวหน้ารวมฐานละ ${g.pctVal}%` : `ก้าวหน้ารวมฐานนี้ ${g.pctVal}%`);
      if (g.count > 1) {
        return `• ${g.baseMark} (${g.count} ฐาน) : ${donePhrase} · ${pctPhrase}`;
      }
      return `• ${g.baseMark} : ${donePhrase} · ${pctPhrase}`;
    });
    if (spR.today > 0) todayBullets.push(`• รื้อถอนชีตไพล์วันนี้ ${spR.today} แผ่น`);

    const PIT_PLAIN_DESC = {
      STEP1: 'ตัดหัวเข็ม 41 ต้น & เทลีนรองก้นฐานครบ 5 ฐาน',
      STEP2: 'ลงเหล็ก-ตั้งแบบ-เทคอนกรีตฐาน F20A (ลิฟต์ 1) & F1 จำนวน 3 ฐาน',
      STEP3: 'ลงเหล็ก-เทคอนกรีตฐาน F18A ชั้นแรก & พื้นบ่อน้ำดี',
      STEP4: 'เทท็อปฐาน F18A ครบระดับ + ทำตีนบ่อน้ำดี & ถอดค้ำยัน',
      STEP5: 'ตั้งแบบ-เทผนังลิฟต์ CORE 1A & ผนังบันได',
      STEP6: 'ตั้งแบบ-เทผนังลิฟต์ CORE 2A & ผนังบ่อน้ำดี',
    };

    // Summarize project-wide cumulative % clearly labeled "ทั้งโครงการ" so it is never confused with per-footing %!
    const cumBullets = [
      `• ความก้าวหน้ารวมทั้งหมด: ${t.overallPct}% (คิดจากทั้ง 21 ฐาน)`,
    ];
    if (t.leanCnt > 0) cumBullets.push(`• เทลีนทั้งโครงการ: ${t.leanPct}% (เสร็จ ${t.leanCnt} จาก 21 ฐาน · ${t.leanM2}/${t.leanTotalM2} ตร.ม.)`);
    if ((t.pileCutCnt || 0) > 0) cumBullets.push(`• ตัดหัวเข็มทั้งโครงการ: ${t.pileCutPct || 0}% (ตัดแล้ว ${t.pileCutCnt}/${t.pileCutTotal || 93} ต้น)`);
    if ((t.rebarFtgKg || 0) > 0 || (t.rebarFtgCnt || 0) > 0) {
      const doneNote = (t.rebarFtgCnt || 0) > 0 ? `เสร็จครบ ${t.rebarFtgCnt}/21 ฐาน · ` : '';
      cumBullets.push(`• ลงเหล็กฟุตติ้งทั้งโครงการ: ${t.rebarFtgPct}% (${doneNote}${t.rebarFtgTon}/${t.rebarFtgTotalTon} ตัน)`);
    }
    if ((t.rebarPedCnt || 0) > 0) cumBullets.push(`• เหล็กเสาตอม่อทั้งโครงการ: ${t.rebarPedPct}% (เสร็จ ${t.rebarPedCnt}/${t.rebarPedTargetCnt || 17} ฐาน · ${t.rebarPedKg}/${t.rebarPedTotalKg} กก.)`);
    if (t.formCnt > 0) cumBullets.push(`• ตั้งไม้แบบทั้งโครงการ: ${t.formPct}% (เสร็จ ${t.formCnt}/21 ฐาน · ${t.formM2}/${t.formTotalM2} ตร.ม.)`);
    if (t.concCnt > 0 || t.concM3 > 0) cumBullets.push(`• เทคอนกรีตทั้งโครงการ: ${t.concPct}% (เสร็จ ${t.concCnt}/21 ฐาน · ${t.concM3}/${t.concTotalM3} ม³)`);
    if ((t.stripCnt || 0) > 0) cumBullets.push(`• รื้อไม้แบบทั้งโครงการ: ${t.stripPct || 0}% (${t.stripCnt}/21 ฐาน)`);
    if (doneSteps.length > 0) {
      cumBullets.push(`• งานในบ่อชีตไพล์ (ลิฟต์-บันได-บ่อน้ำดี):`);
      doneSteps.forEach((x) => cumBullets.push(`  ✓ ${PIT_PLAIN_DESC[x.id] || x.title}`));
    }
    if (spR.removed > 0) cumBullets.push(`• รื้อถอนชีตไพล์ทั้งโครงการ: ${spR.pct}% (${spR.removed}/${spR.total} แผ่น)`);

    // Per-footing cumulative progress — ONLY footings that already have progress!
    const pfActive = (Array.isArray(s.perFooting) ? s.perFooting : []).filter((pf) => pf.isActive && pf.pct > 0);
    const pfGrouped = new Map();
    pfActive.forEach((pf) => {
      const baseMark = String(pf.mark || '').replace(/\s*\([BCE]\)$/i, '').trim();
      const doneList = [];
      if (pf.leanDone) doneList.push('เทลีน');
      if (pf.pileCutDone) doneList.push('ตัดเข็มครบ');
      else if ((pf.pileCutCount || 0) > 0) doneList.push(`ตัดเข็ม ${pf.pileCutCount}/${pf.pileCutTotal}`);
      if (pf.rebarDone) doneList.push('ลงเหล็กฐาน 100%');
      else if ((pf.rebarPct || 0) > 0) {
        doneList.push(pf.rebarPct === 50 ? 'เหล็กฐาน 50% (ตะแกรงล่าง 100%)' : `เหล็กฐาน ${pf.rebarPct}%`);
      }
      if (pf.hasPedestal && pf.pedDone) doneList.push('เหล็กตอม่อ');
      if (pf.formDone) doneList.push('ไม้แบบ');
      if (pf.concDone) doneList.push('เทคอนกรีต');
      else if (pf.lift1Only) doneList.push('เทชั้น 1');
      if (pf.stripDone) doneList.push('รื้อแบบ');
      const stageTxt = doneList.join(', ');
      const gKey = `${baseMark}||${stageTxt}||${pf.pct}`;
      if (!pfGrouped.has(gKey)) pfGrouped.set(gKey, { baseMark, stageTxt, pct: pf.pct, count: 1 });
      else pfGrouped.get(gKey).count += 1;
    });
    const perFootingBullets = Array.from(pfGrouped.values()).map((g) => {
      const namePart = g.count > 1 ? `${g.baseMark} (${g.count} ฐาน)` : g.baseMark;
      const pctPart = g.pct >= 100
        ? (g.count > 1 ? `ฐานละ 100%` : `100%`)
        : (g.count > 1 ? `ฐานละ ${g.pct}%` : `${g.pct}%`);
      return `• ${namePart} — ${pctPart}${g.stageTxt ? ` (${g.stageTxt})` : ''}`;
    });

    const lines = [
      `📌 ${cfg.projectName} | อัปเดตงานฐานราก`,
      `📅 ${dateLabel} · ความก้าวหน้ารวม ${t.overallPct}%`,
    ];
    if (todayBullets.length > 0) {
      lines.push(
        ``,
        `🔹 งานวันนี้${s.todayItems.length ? ` (${s.todayItems.length} ฐาน)` : ''}`,
        ...todayBullets,
      );
    }
    lines.push(
      ``,
      `📊 ความก้าวหน้ารวมทั้งโครงการ (21 ฐาน)`,
      ...cumBullets,
    );
    if (perFootingBullets.length > 0) {
      lines.push(
        ``,
        `📋 ความก้าวหน้าย่อยรายฐาน (เริ่มแล้ว ${pfActive.length} ฐาน)`,
        ...perFootingBullets,
      );
    }
    lines.push(
      ``,
      `(งานเสาเข็ม 93 ต้น & ชีตไพล์/ขุดดิน -3.80ม. เสร็จ 100% แล้ว)`,
    );
    return lines.join('\n');
  }
  window.buildFootingLineMessage = () => buildFootingLineMessage();

  const photos = Array.from({ length: 6 }, (_, i) => ({
    id: i + 1,
    dataUrl: '',
    caption: `ภาพที่ ${i + 1} : งานฐานราก ค.ส.ล. (ลีน / เหล็กเสริม / ไม้แบบ / เทคอนกรีต)`,
  }));

  let cachedMultiViews = null;
  let reportViewMode = 'status';

  function refreshMultiViews(mode) {
    if (mode) reportViewMode = mode;
    const b = getBridge();
    if (b?.captureMultiViews) cachedMultiViews = b.captureMultiViews(reportViewMode);
    return cachedMultiViews;
  }

  function ensureModalRoot() {
    let root = document.getElementById('ftg-report-studio-modal');
    if (root) return root;
    root = document.createElement('div');
    root.id = 'ftg-report-studio-modal';
    root.className = 'sp-print-root hidden fixed inset-0 z-[80] bg-[#475569] text-[#0F172A] flex flex-col';
    document.body.appendChild(root);
    return root;
  }

  function renderStudio(initialMode) {
    const root = ensureModalRoot();
    const cfg = loadCfg();
    let studioMode = initialMode === 'summary' ? 'summary' : 'daily';
    let showLinePanel = true;
    let activeView = 'all';
    let lastDrawnMode = null;
    let lastDrawnView = null;
    let showResourceModal = false;
    let activeResourceTab = 'mgmt';
    refreshMultiViews(reportViewMode);

    function renderPage1(s) {
      const t = s.totals;
      const thaiDateFull = formatThaiDateFull(cfg.date);
      const sumMgmt = cfg.manpower.mgmt.reduce((a, m) => a + (parseInt(m.count, 10) || 0), 0);
      const sumWorkers = cfg.manpower.workers.reduce((a, w) => a + (parseInt(w.count, 10) || 0), 0);
      const sumMachinery = cfg.manpower.machinery.reduce((a, m) => a + (parseInt(m.count, 10) || 0), 0);
      const permitItems = [
        { key: 'noisy', label: 'งานทำให้เกิดเสียงดัง' },
        { key: 'smelly', label: 'งานที่มีกลิ่น' },
        { key: 'dusty', label: 'งานที่เกี่ยวกับฝุ่น' },
        { key: 'none', label: 'ไม่มีข้อห้าม' },
        { key: 'other', label: 'อื่นๆ' },
      ];

      return `
        <article class="sp-a4-page max-w-[210mm] mx-auto bg-white border border-slate-900 shadow-lg p-4 sm:p-5 text-[#0F172A] flex flex-col justify-between" style="font-family:'Sarabun','Prompt',sans-serif;min-height:284mm;box-sizing:border-box;">
          <div>
            <div class="flex flex-col items-center justify-center mb-1">
              <img src="Logo/png/Sansiri-logo-en-black.png" alt="SANSIRI" style="height:20px;width:auto;display:block;margin-bottom:2px;" onerror="this.style.display='none'" />
              <div class="flex items-center justify-center gap-1 text-xs font-bold text-slate-900">
                <span>โครงการ</span>
                <input type="text" data-cfg="projectName" value="${esc(cfg.projectName)}" class="border-b border-dashed border-slate-400 font-black text-center px-1 text-slate-900 bg-transparent outline-none w-44" />
              </div>
              <div class="w-full max-w-sm mt-0.5 border-2 border-slate-900 rounded-md py-0.5 px-3 text-center bg-white">
                <h1 class="text-sm font-bold text-slate-900 leading-tight">รายงานการทำงานประจำวัน</h1>
              </div>
            </div>

            <div class="border border-slate-900 text-[11px] mb-1 bg-white leading-snug">
              <div class="p-1.5 space-y-0.5">
                <div class="flex justify-between items-center gap-2">
                  <div class="flex items-center gap-1">
                    <span class="font-bold shrink-0">ถึง :</span>
                    <input type="text" data-cfg="toCompany" value="${esc(cfg.toCompany)}" class="border-b border-slate-300 font-bold px-1 text-slate-900 bg-transparent outline-none w-60 text-[11px]" />
                  </div>
                  <div class="flex items-center gap-1">
                    <span class="font-bold">วันที่ทำงาน :</span>
                    <input type="date" data-cfg="date" value="${esc(cfg.date)}" class="no-print border-b border-slate-400 font-bold px-1 text-center bg-transparent outline-none text-[11px]" />
                    <span class="hidden print:inline font-bold border-b border-slate-400 px-1">${esc(thaiDateFull)}</span>
                  </div>
                </div>

                <div class="flex justify-between items-center gap-2">
                  <div class="flex items-center gap-1">
                    <span class="font-bold shrink-0">เรียน :</span>
                    <input type="text" data-cfg="recipient" value="${esc(cfg.recipient)}" class="border-b border-slate-400 font-bold px-1 text-slate-900 bg-transparent outline-none w-64 text-[11px]" />
                  </div>
                  <div class="flex items-center gap-1">
                    <span class="font-bold">เอกสารแนบจำนวน :</span>
                    <input type="number" min="1" data-cfg="attachmentPages" value="${esc(cfg.attachmentPages)}" class="border-b border-slate-400 text-center w-10 font-bold outline-none bg-transparent" />
                    <span>แผ่น</span>
                  </div>
                </div>

                <div class="flex items-center flex-wrap gap-x-3 gap-y-0.5 pt-0.5">
                  <span class="font-bold shrink-0">การระงับการทำงาน :</span>
                  ${permitItems.map((p) => `
                    <label class="inline-flex items-center gap-1 cursor-pointer select-none">
                      <input type="checkbox" data-permit="${p.key}" ${cfg.workPermit === p.key ? 'checked' : ''} class="rounded border-slate-900" />
                      <span>${p.label}</span>
                    </label>
                  `).join('')}
                  <input type="text" data-cfg="workPermitOther" value="${esc(cfg.workPermitOther)}" placeholder="ระบุ..." class="border-b border-slate-300 text-[10.5px] px-1 outline-none w-24 bg-transparent" />
                </div>
              </div>

              <div class="border-t border-slate-900">
                <div class="bg-[#e2e8f0] border-b border-slate-400 py-0.5 px-2 text-center text-xs font-extrabold text-slate-900">
                  เวลาการทำงาน &nbsp;/&nbsp; สภาพอากาศ
                </div>
                <div class="bg-white" style="display:grid;grid-template-columns:120px 120px 168px 120px 112px;align-items:stretch;justify-content:space-between;padding:5px 10px;">
                  <div class="flex flex-col justify-between py-1">
                    <div class="flex items-baseline gap-1 text-[10.5px] whitespace-nowrap">
                      <span class="font-bold">เวลาทำงานปกติ</span>
                      <input type="text" data-cfg="normalHours" value="${esc(cfg.normalHours)}" style="width:24px;" class="border-b border-dotted border-slate-700 text-center font-bold bg-transparent outline-none" />
                      <span class="font-bold">ชั่วโมง</span>
                    </div>
                    <div class="flex items-baseline gap-1 text-[10.5px] whitespace-nowrap">
                      <span class="font-bold">เวลาเริ่มงาน</span>
                      <input type="text" data-cfg="startTime" value="${esc(cfg.startTime)}" style="width:38px;" class="border-b border-dotted border-slate-700 text-center font-bold bg-transparent outline-none" />
                      <span class="font-bold">น.</span>
                    </div>
                  </div>
                  <div class="flex items-center justify-center">${buildWeatherClockSvg('day', cfg.weatherHours)}</div>
                  <div class="flex flex-col justify-between border-l border-slate-200 pl-2 py-1">
                    <div class="flex items-baseline gap-1 text-[10.5px] whitespace-nowrap">
                      <span class="font-bold">นอกเวลาทำงานปกติ</span>
                      <input type="text" data-cfg="overtimeHours" value="${esc(cfg.overtimeHours)}" style="width:24px;" class="border-b border-dotted border-slate-700 text-center font-bold bg-transparent outline-none" />
                      <span class="font-bold">ชั่วโมง</span>
                    </div>
                    <div class="space-y-1">
                      <label class="flex items-center gap-1.5 cursor-pointer text-[10px] font-bold whitespace-nowrap">
                        <input type="checkbox" data-impact="none" ${cfg.weatherImpact !== 'impact' ? 'checked' : ''} class="w-3.5 h-3.5 border-slate-900" />
                        <span>ไม่กระทบกับการทำงาน</span>
                      </label>
                      <label class="flex items-center gap-1.5 cursor-pointer text-[10px] font-bold whitespace-nowrap">
                        <input type="checkbox" data-impact="impact" ${cfg.weatherImpact === 'impact' ? 'checked' : ''} class="w-3.5 h-3.5 border-slate-900" />
                        <span>กระทบกับการทำงาน อธิบายในอุปสรรค</span>
                      </label>
                    </div>
                  </div>
                  <div class="flex items-center justify-center">${buildWeatherClockSvg('night', cfg.weatherHours)}</div>
                  <div class="flex flex-col justify-between border-l border-slate-200 pl-2 py-1">
                    <div>
                      <div class="text-[10.5px] font-extrabold mb-1">สัญลักษณ์</div>
                      <div class="space-y-1">
                        <div class="flex items-center gap-1.5 text-[10px] font-bold leading-none"><span style="width:16px;height:8px;background:#67E8F9;border:1px solid #0284C7;display:inline-block;"></span>ปลอดโปร่ง</div>
                        <div class="flex items-center gap-1.5 text-[10px] font-bold leading-none"><span style="width:16px;height:8px;background:#FDE047;border:1px solid #CA8A04;display:inline-block;"></span>ไม่แจ่มใส</div>
                        <div class="flex items-center gap-1.5 text-[10px] font-bold leading-none"><span style="width:16px;height:8px;background:#FDBA74;border:1px solid #EA580C;display:inline-block;"></span>ฝนตก</div>
                      </div>
                    </div>
                    <div class="flex items-baseline gap-1 text-[10.5px] whitespace-nowrap">
                      <span class="font-bold">เวลาเลิกงาน</span>
                      <input type="text" data-cfg="endTime" value="${esc(cfg.endTime)}" style="width:36px;" class="border-b border-dotted border-slate-700 text-center font-bold bg-transparent outline-none" />
                      <span class="font-bold">น.</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <!-- รายการที่ดำเนินงานวันนี้ -->
            <div class="mb-1">
              <table class="w-full border-collapse border border-slate-900 text-[10.5px]">
                <thead>
                  <tr>
                    <th colspan="7" class="border border-slate-900 bg-slate-100 py-0.5 text-center font-bold text-[11px]">รายการที่ดำเนินงานวันนี้</th>
                  </tr>
                  <tr class="bg-slate-50 text-[10px]">
                    <th class="border border-slate-900 w-8 py-0.5 text-center">ลำดับ</th>
                    <th class="border border-slate-900 text-left px-1.5 py-0.5">รายการ</th>
                    <th class="border border-slate-900 w-24 py-0.5 text-center">สถานที่</th>
                    <th class="border border-slate-900 w-24 py-0.5 text-center">ปริมาณตามแบบ</th>
                    <th class="border border-slate-900 w-24 py-0.5 text-center">ทำไปแล้ว</th>
                    <th class="border border-slate-900 w-14 py-0.5 text-center">% เสร็จ</th>
                    <th class="border border-slate-900 w-20 py-0.5 text-left px-1">หมายเหตุ</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td class="border border-slate-900 text-center font-mono font-bold py-0.5">1</td>
                    <td class="border border-slate-900 px-1.5 py-0.5 font-bold">งานเสาเข็ม (I-0.40 × 21.00 ม.)</td>
                    <td class="border border-slate-900 text-center py-0.5">ทั้งโครงการ</td>
                    <td class="border border-slate-900 text-center font-mono py-0.5">93 ต้น</td>
                    <td class="border border-slate-900 text-center font-mono font-bold py-0.5">93 ต้น</td>
                    <td class="border border-slate-900 text-center font-mono font-black py-0.5 text-emerald-700 bg-emerald-50/70">100%</td>
                    <td class="border border-slate-900 px-1 py-0.5"><input type="text" data-cfg="remarks1" value="${esc(cfg.remarks1)}" class="w-full bg-transparent outline-none text-[10px]" /></td>
                  </tr>
                  <tr>
                    <td class="border border-slate-900 text-center font-mono font-bold py-0.5">2</td>
                    <td class="border border-slate-900 px-1.5 py-0.5 font-bold">งานป้องกันดิน Sheet Pile (JIS FSP-III) &amp; ขุดดิน</td>
                    <td class="border border-slate-900 text-center py-0.5">บ่อฐานราก</td>
                    <td class="border border-slate-900 text-center font-mono py-0.5 text-[9.5px]">144 แผ่น · 586 ม³</td>
                    <td class="border border-slate-900 text-center font-mono font-bold py-0.5 text-[9.5px]">144 แผ่น · -3.80ม.</td>
                    <td class="border border-slate-900 text-center font-mono font-black py-0.5 text-emerald-700 bg-emerald-50/70">100%</td>
                    <td class="border border-slate-900 px-1 py-0.5"><input type="text" data-cfg="remarks2" value="${esc(cfg.remarks2)}" class="w-full bg-transparent outline-none text-[10px]" /></td>
                  </tr>
                  <tr class="bg-slate-50/90">
                    <td class="border border-slate-900 text-center font-mono font-black py-0.5">3</td>
                    <td class="border border-slate-900 px-1.5 py-0.5 font-black">งานฐานราก ค.ส.ล. 21 ฐาน</td>
                    <td class="border border-slate-900 text-center py-0.5">ทั้งโครงการ</td>
                    <td class="border border-slate-900 text-center font-mono py-0.5 text-[9.5px]">${t.concTotalM3} ม³ · ${t.rebarTotalTon}t</td>
                    <td class="border border-slate-900 text-center font-mono font-bold py-0.5 text-[9.5px]">เทแล้ว ${t.concM3} ม³ (${t.concCnt}/21)</td>
                    <td class="border border-slate-900 text-center font-mono font-black py-0.5 ${t.overallPct >= 100 ? 'text-emerald-700 bg-emerald-50/70' : 'text-slate-900'}">${t.overallPct}%</td>
                    <td class="border border-slate-900 px-1 py-0.5 text-[9.5px] text-slate-600">วันนี้ ${s.todayItems.length} ฐาน</td>
                  </tr>
                  <tr>
                    <td class="border border-slate-900 text-center font-mono font-bold py-0.5">3.1</td>
                    <td class="border border-slate-900 px-1.5 pl-3 py-0.5 font-semibold">งานเทลีนรองก้นฐาน</td>
                    <td class="border border-slate-900 text-center py-0.5 text-[9.5px]">นอกบ่อ 16 + ในบ่อ 5</td>
                    <td class="border border-slate-900 text-center font-mono py-0.5 text-[9.5px]">${t.leanTotalM2} ตร.ม.</td>
                    <td class="border border-slate-900 text-center font-mono font-bold py-0.5 text-[9.5px]">${t.leanM2} ตร.ม. (${t.leanCnt} ฐาน)</td>
                    <td class="border border-slate-900 text-center font-mono font-black py-0.5">${t.leanPct}%</td>
                    <td class="border border-slate-900 px-1 py-0.5"><input type="text" data-cfg="remarks31" value="${esc(cfg.remarks31)}" class="w-full bg-transparent outline-none text-[9.5px]" /></td>
                  </tr>
                  <tr>
                    <td class="border border-slate-900 text-center font-mono font-bold py-0.5">3.2</td>
                    <td class="border border-slate-900 px-1.5 pl-3 py-0.5 font-semibold">งานตัดหัวเข็ม &amp; เสียบโดเวล</td>
                    <td class="border border-slate-900 text-center py-0.5 text-[9.5px]">เสาเข็มโครงสร้าง</td>
                    <td class="border border-slate-900 text-center font-mono py-0.5 text-[9.5px]">${t.pileCutTotal || 93} ต้น</td>
                    <td class="border border-slate-900 text-center font-mono font-bold py-0.5 text-[9.5px]">${t.pileCutCnt || 0} ต้น</td>
                    <td class="border border-slate-900 text-center font-mono font-black py-0.5">${t.pileCutPct || 0}%</td>
                    <td class="border border-slate-900 px-1 py-0.5 text-[9.5px] text-slate-600">${(t.pileCutTodayCnt || 0) > 0 ? `วันนี้ ${t.pileCutTodayCnt} ต้น` : ''}</td>
                  </tr>
                  <tr>
                    <td class="border border-slate-900 text-center font-mono font-bold py-0.5">3.3</td>
                    <td class="border border-slate-900 px-1.5 pl-3 py-0.5 font-semibold">งานลงเหล็กฟุตติ้ง</td>
                    <td class="border border-slate-900 text-center py-0.5 text-[9.5px]">Grid 1–10 / A–E</td>
                    <td class="border border-slate-900 text-center font-mono py-0.5 text-[9.5px]">${t.rebarFtgTotalKg ?? 10315.5} กก.</td>
                    <td class="border border-slate-900 text-center font-mono font-bold py-0.5 text-[9.5px]">${t.rebarFtgKg ?? t.rebarKg} กก. (${t.rebarFtgCnt ?? t.rebarCnt} ฐาน)</td>
                    <td class="border border-slate-900 text-center font-mono font-black py-0.5">${t.rebarFtgPct ?? t.rebarPct}%</td>
                    <td class="border border-slate-900 px-1 py-0.5"><input type="text" data-cfg="remarks32" value="${esc(cfg.remarks32)}" class="w-full bg-transparent outline-none text-[9.5px]" /></td>
                  </tr>
                  <tr>
                    <td class="border border-slate-900 text-center font-mono font-bold py-0.5">3.4</td>
                    <td class="border border-slate-900 px-1.5 pl-3 py-0.5 font-semibold">งานเหล็กเสาตอม่อ</td>
                    <td class="border border-slate-900 text-center py-0.5 text-[9.5px]">17 ฐานที่มีเสา/ลิฟต์</td>
                    <td class="border border-slate-900 text-center font-mono py-0.5 text-[9.5px]">${t.rebarPedTotalKg ?? 736.2} กก.</td>
                    <td class="border border-slate-900 text-center font-mono font-bold py-0.5 text-[9.5px]">${t.rebarPedKg ?? 0} กก. (${t.rebarPedCnt ?? 0}/${t.rebarPedTargetCnt ?? 17} ฐาน)</td>
                    <td class="border border-slate-900 text-center font-mono font-black py-0.5">${t.rebarPedPct ?? 0}%</td>
                    <td class="border border-slate-900 px-1 py-0.5"><input type="text" data-cfg="remarks36" value="${esc(cfg.remarks36 || '')}" class="w-full bg-transparent outline-none text-[9.5px]" /></td>
                  </tr>
                  <tr>
                    <td class="border border-slate-900 text-center font-mono font-bold py-0.5">3.5</td>
                    <td class="border border-slate-900 px-1.5 pl-3 py-0.5 font-semibold">งานติดตั้งไม้แบบฟุตติ้ง</td>
                    <td class="border border-slate-900 text-center py-0.5 text-[9.5px]">Grid 1–10 / A–E</td>
                    <td class="border border-slate-900 text-center font-mono py-0.5 text-[9.5px]">${t.formTotalM2} ตร.ม.</td>
                    <td class="border border-slate-900 text-center font-mono font-bold py-0.5 text-[9.5px]">${t.formM2} ตร.ม. (${t.formCnt} ฐาน)</td>
                    <td class="border border-slate-900 text-center font-mono font-black py-0.5">${t.formPct}%</td>
                    <td class="border border-slate-900 px-1 py-0.5"><input type="text" data-cfg="remarks33" value="${esc(cfg.remarks33)}" class="w-full bg-transparent outline-none text-[9.5px]" /></td>
                  </tr>
                  <tr>
                    <td class="border border-slate-900 text-center font-mono font-bold py-0.5">3.6</td>
                    <td class="border border-slate-900 px-1.5 pl-3 py-0.5 font-semibold">งานเทคอนกรีตฟุตติ้ง</td>
                    <td class="border border-slate-900 text-center py-0.5 text-[9.5px]">ทั้งโครงการ 21 ฐาน</td>
                    <td class="border border-slate-900 text-center font-mono py-0.5 text-[9.5px]">${t.concTotalM3} ลบ.ม.</td>
                    <td class="border border-slate-900 text-center font-mono font-bold py-0.5 text-[9.5px]">${t.concM3} ลบ.ม. (${t.concCnt} ฐาน)</td>
                    <td class="border border-slate-900 text-center font-mono font-black py-0.5">${t.concPct}%</td>
                    <td class="border border-slate-900 px-1 py-0.5"><input type="text" data-cfg="remarks34" value="${esc(cfg.remarks34)}" class="w-full bg-transparent outline-none text-[9.5px]" /></td>
                  </tr>
                  <tr>
                    <td class="border border-slate-900 text-center font-mono font-bold py-0.5">3.7</td>
                    <td class="border border-slate-900 px-1.5 pl-3 py-0.5 font-semibold">งานรื้อไม้แบบฟุตติ้ง</td>
                    <td class="border border-slate-900 text-center py-0.5 text-[9.5px]">ทั้งโครงการ 21 ฐาน</td>
                    <td class="border border-slate-900 text-center font-mono py-0.5 text-[9.5px]">${t.stripTotalM2 || t.formTotalM2} ตร.ม.</td>
                    <td class="border border-slate-900 text-center font-mono font-bold py-0.5 text-[9.5px]">${t.stripM2 || 0} ตร.ม. (${t.stripCnt || 0} ฐาน)</td>
                    <td class="border border-slate-900 text-center font-mono font-black py-0.5">${t.stripPct || 0}%</td>
                    <td class="border border-slate-900 px-1 py-0.5"><input type="text" data-cfg="remarks35" value="${esc(cfg.remarks35)}" class="w-full bg-transparent outline-none text-[9.5px]" /></td>
                  </tr>
                  <tr class="bg-cyan-50/50">
                    <td class="border border-slate-900 text-center font-mono font-black py-0.5">4</td>
                    <td class="border border-slate-900 px-1.5 py-0.5 font-bold">งานรื้อถอนชีตไพล์ &amp; ค้ำยัน (144 แผ่น)</td>
                    <td class="border border-slate-900 text-center py-0.5 text-[9.5px]">รอบบ่อฐานราก</td>
                    <td class="border border-slate-900 text-center font-mono py-0.5 text-[9.5px]">${(s.spRemoval?.total || 144)} แผ่น</td>
                    <td class="border border-slate-900 text-center font-mono font-bold py-0.5 text-[9.5px]">ถอนแล้ว ${(s.spRemoval?.removed || 0)} แผ่น</td>
                    <td class="border border-slate-900 text-center font-mono font-black py-0.5 text-cyan-800">${(s.spRemoval?.pct || 0)}%</td>
                    <td class="border border-slate-900 px-1 py-0.5"><input type="text" data-cfg="remarks4" value="${esc(cfg.remarks4 || ((s.spRemoval?.today || 0) > 0 ? `วันนี้ ${s.spRemoval.today} แผ่น` : ''))}" class="w-full bg-transparent outline-none text-[9.5px]" /></td>
                  </tr>
                </tbody>
              </table>
            </div>

            <!-- 3-Column Manpower & Machinery -->
            <div class="grid grid-cols-3 gap-2 border border-slate-900 p-1.5 mb-1 bg-white text-[10px]">
              <div class="border-r border-slate-300 pr-1.5 flex flex-col justify-between">
                <div>
                  <div class="font-bold border-b border-slate-900 pb-0.5 mb-0.5 text-[10.5px]">1. เจ้าหน้าที่บริหาร / โครงการ</div>
                  ${cfg.manpower.mgmt.map((m, idx) => `
                    <div class="flex items-center justify-between py-[1.5px] border-b border-slate-200 leading-tight">
                      <div class="flex items-center gap-0.5 flex-1 mr-1 min-w-0">
                        <span class="text-slate-500">${idx + 1}.</span>
                        <input type="text" data-mp="mgmt:${idx}:label" value="${esc(m.label)}" class="w-full bg-transparent outline-none truncate" />
                      </div>
                      <div class="flex items-center gap-0.5 shrink-0">
                        <input type="number" min="0" data-mp="mgmt:${idx}:count" value="${m.count}" class="w-7 text-right font-mono font-black bg-transparent outline-none" />
                        <span class="text-[9px] text-slate-500">คน</span>
                      </div>
                    </div>
                  `).join('')}
                </div>
                <div class="flex justify-between items-center pt-0.5 mt-0.5 border-t border-slate-900 font-bold">
                  <span>รวม</span><span><span class="font-mono text-xs">${sumMgmt}</span> คน</span>
                </div>
              </div>

              <div class="border-r border-slate-300 pr-1.5 flex flex-col justify-between">
                <div>
                  <div class="font-bold border-b border-slate-900 pb-0.5 mb-0.5 text-[10.5px]">2. ช่าง / ผู้รับเหมา / คนงาน</div>
                  ${cfg.manpower.workers.map((w, idx) => `
                    <div class="flex items-center justify-between py-[1.5px] border-b border-slate-200 leading-tight">
                      <div class="flex items-center gap-0.5 flex-1 mr-1 min-w-0">
                        <span class="text-slate-500">${idx + 1}.</span>
                        <input type="text" data-mp="workers:${idx}:label" value="${esc(w.label)}" class="w-full bg-transparent outline-none truncate" />
                      </div>
                      <div class="flex items-center gap-0.5 shrink-0">
                        <input type="number" min="0" data-mp="workers:${idx}:count" value="${w.count}" class="w-7 text-right font-mono font-black bg-transparent outline-none" />
                        <span class="text-[9px] text-slate-500">คน</span>
                      </div>
                    </div>
                  `).join('')}
                </div>
                <div class="flex justify-between items-center pt-0.5 mt-0.5 border-t border-slate-900 font-bold">
                  <span>รวม</span><span><span class="font-mono text-xs">${sumWorkers}</span> คน</span>
                </div>
              </div>

              <div class="flex flex-col justify-between">
                <div>
                  <div class="font-bold border-b border-slate-900 pb-0.5 mb-0.5 text-[10.5px]">3. เครื่องจักร / ยานพาหนะ</div>
                  ${cfg.manpower.machinery.map((m, idx) => `
                    <div class="flex items-center justify-between py-[1.5px] border-b border-slate-200 leading-tight">
                      <div class="flex items-center gap-0.5 flex-1 mr-1 min-w-0">
                        <span class="text-slate-500">${idx + 1}.</span>
                        <input type="text" data-mp="machinery:${idx}:label" value="${esc(m.label)}" class="w-full bg-transparent outline-none truncate" />
                      </div>
                      <div class="flex items-center gap-0.5 shrink-0">
                        <input type="number" min="0" data-mp="machinery:${idx}:count" value="${m.count}" class="w-7 text-right font-mono font-black bg-transparent outline-none" />
                        <input type="text" data-mp="machinery:${idx}:unit" value="${esc(m.unit || 'คัน')}" class="w-8 text-center text-[9px] text-slate-500 bg-transparent outline-none" />
                      </div>
                    </div>
                  `).join('')}
                </div>
                <div class="flex justify-between items-center pt-0.5 mt-0.5 border-t border-slate-900 font-bold">
                  <span>รวม</span><span><span class="font-mono text-xs">${sumMachinery}</span> รายการ</span>
                </div>
              </div>
            </div>

            <!-- Problems & Materials on-site -->
            <div class="grid grid-cols-2 gap-2 border border-slate-900 p-1.5 mb-1 text-[10px] bg-white">
              <div class="border-r border-slate-300 pr-1.5 flex flex-col justify-between gap-1">
                <div>
                  <span class="font-bold block mb-0.5">ปัญหาและอุปสรรค :</span>
                  <textarea data-cfg="obstacles" rows="2" class="w-full border border-slate-400 bg-white p-1 text-[10px] leading-tight outline-none resize-none">${esc(cfg.obstacles)}</textarea>
                </div>
                <div>
                  <span class="font-bold block mb-0.5">วิธีการแก้ไข :</span>
                  <textarea data-cfg="solutions" rows="2" class="w-full border border-slate-400 bg-white p-1 text-[10px] leading-tight outline-none resize-none">${esc(cfg.solutions)}</textarea>
                </div>
              </div>
              <div class="pl-1">
                <span class="font-bold block mb-0.5">วัสดุ on-site :</span>
                ${cfg.materials.map((mat, idx) => `
                  <div class="flex items-center justify-between py-[1.5px] border-b border-slate-200 text-[9.5px] leading-tight">
                    <div class="flex items-center gap-0.5 flex-1 mr-1 min-w-0">
                      <span class="text-slate-500">${idx + 1}.</span>
                      <input type="text" data-mat="${idx}:label" value="${esc(mat.label)}" class="w-full bg-transparent outline-none truncate" />
                    </div>
                    <div class="flex items-center gap-1 shrink-0">
                      <input type="number" min="0" step="any" data-mat="${idx}:count" value="${mat.count}" class="w-11 text-right font-mono font-black bg-transparent outline-none" />
                      <input type="text" data-mat="${idx}:unit" value="${esc(mat.unit)}" class="w-8 text-center text-[9px] text-slate-500 bg-transparent outline-none" />
                    </div>
                  </div>
                `).join('')}
              </div>
            </div>

            <!-- Dual Signatures -->
            <div class="grid grid-cols-2 border border-slate-900 text-[10px] p-1.5 bg-white leading-snug">
              <div class="border-r border-slate-900 pr-2 space-y-0.5">
                <div class="flex items-center gap-1">
                  <span class="font-bold shrink-0">รายงานโดย :</span>
                  <input type="text" data-cfg="authorCompany" value="${esc(cfg.authorCompany)}" class="bg-transparent outline-none w-56 text-[10px]" />
                </div>
                <div class="flex items-center justify-between gap-1">
                  <div class="flex items-center gap-2 flex-1">
                    <span class="font-bold shrink-0">ลายเซ็น :</span>
                    <div class="inline-flex items-center justify-center min-h-[26px] min-w-[115px] border-b border-slate-400">
                      ${cfg.authorSignatureImg ? `<img src="${cfg.authorSignatureImg}" alt="ลายเซ็น" class="max-h-7 max-w-[120px] object-contain" />` : `<span class="italic font-serif text-slate-700 text-xs px-2">${esc(cfg.author)}</span>`}
                    </div>
                  </div>
                  <div class="no-print flex items-center gap-1 shrink-0">
                    <label class="cursor-pointer text-[9.5px] font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 px-1.5 py-0.5 rounded border border-blue-300">
                      📷 เพิ่มรูป<input type="file" accept="image/*" data-sig="author" class="hidden" />
                    </label>
                    ${cfg.authorSignatureImg ? `<button type="button" data-sig-clear="author" class="text-[10px] text-rose-600 px-1 cursor-pointer">✕</button>` : ''}
                  </div>
                </div>
                <div class="flex items-center gap-1"><span class="font-bold shrink-0">ชื่อ :</span><input type="text" data-cfg="author" value="${esc(cfg.author)}" class="font-bold bg-transparent outline-none w-52" /></div>
                <div class="flex items-center gap-1"><span class="font-bold shrink-0">ตำแหน่ง :</span><input type="text" data-cfg="authorRole" value="${esc(cfg.authorRole)}" class="bg-transparent outline-none w-52" /></div>
                <div><span class="font-bold">วันที่ :</span> ${esc(thaiDateFull)}</div>
              </div>

              <div class="pl-2 space-y-0.5">
                <div class="flex items-center gap-1">
                  <span class="font-bold shrink-0">ทบทวนโดย :</span>
                  <input type="text" data-cfg="reviewerCompany" value="${esc(cfg.reviewerCompany)}" class="bg-transparent outline-none w-56 text-[10px]" />
                </div>
                <div class="flex items-center justify-between gap-1">
                  <div class="flex items-center gap-2 flex-1">
                    <span class="font-bold shrink-0">ลายเซ็น :</span>
                    <div class="inline-flex items-center justify-center min-h-[26px] min-w-[115px] border-b border-slate-400">
                      ${cfg.reviewerSignatureImg ? `<img src="${cfg.reviewerSignatureImg}" alt="ลายเซ็น" class="max-h-7 max-w-[120px] object-contain" />` : `<span class="italic font-serif text-blue-700 text-xs px-2">${esc(cfg.reviewer)}</span>`}
                    </div>
                  </div>
                  <div class="no-print flex items-center gap-1 shrink-0">
                    <label class="cursor-pointer text-[9.5px] font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 px-1.5 py-0.5 rounded border border-blue-300">
                      📷 เพิ่มรูป<input type="file" accept="image/*" data-sig="reviewer" class="hidden" />
                    </label>
                    ${cfg.reviewerSignatureImg ? `<button type="button" data-sig-clear="reviewer" class="text-[10px] text-rose-600 px-1 cursor-pointer">✕</button>` : ''}
                  </div>
                </div>
                <div class="flex items-center gap-1"><span class="font-bold shrink-0">ชื่อ :</span><input type="text" data-cfg="reviewer" value="${esc(cfg.reviewer)}" class="font-bold bg-transparent outline-none w-52" /></div>
                <div class="flex items-center gap-1"><span class="font-bold shrink-0">ตำแหน่ง :</span><input type="text" data-cfg="reviewerRole" value="${esc(cfg.reviewerRole)}" class="bg-transparent outline-none w-52" /></div>
                <div><span class="font-bold">วันที่ :</span> ${esc(thaiDateFull)}</div>
              </div>
            </div>
          </div>
          <div class="mt-1 pt-1 border-t border-slate-300 flex items-center justify-between text-[9.5px] text-slate-500 font-mono shrink-0">
            <span>รายงานการทำงานประจำวัน · งานฐานราก ค.ส.ล. 21 ฐาน · โครงการ ${esc(cfg.projectName)}</span>
            <span>หน้า 1 / 5</span>
          </div>
        </article>
      `;
    }

    function renderPage2(s, isCapture = false) {
      const t = s.totals;
      const spR = s.spRemoval || {
        total: 144, removed: 0, remaining: 144, today: 0, pct: 0,
        sides: {
          N: { label: 'แนวเหนือ Grid A–B', total: 48, removed: 0, today: 0 },
          S: { label: 'แนวใต้ Grid E',     total: 48, removed: 0, today: 0 },
          W: { label: 'แนวตะวันตก Grid 3–4',total: 24, removed: 0, today: 0 },
          E: { label: 'แนวตะวันออก Grid 7', total: 24, removed: 0, today: 0 },
        },
        bracingRemoved: 0, bracingTotal: 10,
      };
      const mv = cachedMultiViews || {};
      const dateShort = formatThaiDateShort(cfg.date);
      const topImg = mv.top?.dataUrl || '';
      const show3d = true;

      const pfList = Array.isArray(s.perFooting) ? s.perFooting : [];
      const activeList = pfList.filter((x) => x.isActive);
      const todayList = pfList.filter((x) => x.workedToday);
      const activeCards = (Array.isArray(mv.activeCards) ? mv.activeCards : []).filter((c) => c.workedToday);
      const pitFtgs = pfList.filter((x) => x.zone === 'pit');
      const pitSteps = (Array.isArray(s.pit?.steps) && s.pit.steps.length >= 6) ? s.pit.steps : [
        { id: 'STEP1', code: 'STEP 1', title: 'เตรียมก้นบ่อ & เทลีน 5 ฐาน',       targetNote: '173 ตร.ม.', pct: 0, isDone: false, items: [] },
        { id: 'STEP2', code: 'STEP 2', title: 'ฐาน F20A : CORE 1A & F1:C0×3',     targetNote: '37.23 ม³',  pct: 0, isDone: false, items: [] },
        { id: 'STEP3', code: 'STEP 3', title: 'F18A ชั้น 1 & พื้นบ่อน้ำดี SW1',    targetNote: '46.09 ม³',  pct: 0, isDone: false, items: [] },
        { id: 'STEP4', code: 'STEP 4', title: 'ท็อป F18A + ตีนบ่อ & ถอดค้ำยัน',   targetNote: '14.17 ม³',  pct: 0, isDone: false, items: [] },
        { id: 'STEP5', code: 'STEP 5', title: 'ผนังลิฟต์ CORE 1A & ผนังบันได',    targetNote: '6.85 ม³',   pct: 0, isDone: false, items: [] },
        { id: 'STEP6', code: 'STEP 6', title: 'ผนังลิฟต์ CORE 2A & ผนังบ่อน้ำดี', targetNote: '16.40 ม³',  pct: 0, isDone: false, items: [] },
      ];

      const stageMini = (done, label, isCyan = false) => done
        ? `<span class="px-1.5 py-[1px] rounded border ${isCyan ? 'bg-[#ECFEFF] border-[#0891B2] text-[#0E7490]' : 'bg-[#ECFDF5] border-[#059669] text-[#065F46]'} font-bold">${label} ✓</span>`
        : `<span class="px-1.5 py-[1px] rounded border border-slate-200 bg-slate-50 text-slate-400">${label}</span>`;

      // Show number ONLY when done — NEVER show gray unworked numbers that could be misread as completed!
      const fmtQtyCell = (done, val, isToday = false) => {
        if (!done || !val) return '';
        return `<span class="font-bold ${isToday ? 'text-[#0066FF]' : 'text-[#059669]'}">✓ ${val}</span>`;
      };

      const fmtRebarCell = (pf) => {
        const pct = typeof pf.rebarPct === 'number' ? pf.rebarPct : (pf.rebarDone ? 100 : 0);
        if (pct <= 0) return '';
        const doneKg = pf.rebarDoneKg ?? +(pf.rebar_ftg_kg * (pct / 100)).toFixed(1);
        const isToday = Boolean(pf.rebarToday);
        if (pct >= 100) {
          return `<span class="font-bold ${isToday ? 'text-[#0066FF]' : 'text-[#059669]'}">✓ ${pf.rebar_ftg_kg}</span>`;
        }
        const barCol = isToday ? '#0066FF' : '#D97706';
        const txtCol = isToday ? 'text-[#0066FF]' : 'text-[#B45309]';
        const subTag = pct === 50 ? 'ตะแกรงล่าง 100%' : (pct < 50 ? `ตะแกรงล่าง` : `ล่าง+บน`);
        return `
          <div class="inline-flex flex-col items-end leading-tight min-w-[66px]">
            <span class="font-bold ${txtCol}">${doneKg} <span class="text-[7.5px]">(${pct}%)</span></span>
            <div class="relative w-full h-[4px] bg-slate-200 rounded-full overflow-hidden my-[1.5px]">
              <div style="width:${pct}%;background:${barCol};height:100%;"></div>
              <div style="position:absolute;left:50%;top:0;bottom:0;width:1px;background:#1D2B45;opacity:0.55;"></div>
            </div>
            <span class="text-[7px] font-sans font-bold text-[#92400E]">${subTag}</span>
          </div>
        `;
      };

      // Build Active Footings Table (ONLY footings that have work started — kept compact on Page 2!)
      const renderActiveTableHtml = () => `
        <table class="w-full border-collapse border border-[#1D2B45] text-[8.6px] leading-snug">
          <thead>
            <tr class="bg-[#1D2B45] text-white">
              <th class="border border-[#1D2B45] px-1.5 py-1 text-left">ฐานที่ทำ (Footing : Col)</th>
              <th class="border border-[#1D2B45] px-1 py-1 text-left">Grid</th>
              <th class="border border-[#1D2B45] px-1 py-1 text-right">1.ลีน (ตร.ม.)</th>
              <th class="border border-[#1D2B45] px-1 py-1 text-right">2.ตัดเข็ม (ต้น)</th>
              <th class="border border-[#1D2B45] px-1 py-1 text-right">3.เหล็กฟุตติ้ง (กก.)</th>
              <th class="border border-[#1D2B45] px-1 py-1 text-right">4.เหล็กตอม่อ (กก.)</th>
              <th class="border border-[#1D2B45] px-1 py-1 text-right">5.ไม้แบบ (ตร.ม.)</th>
              <th class="border border-[#1D2B45] px-1 py-1 text-right">6.คอนกรีต (ม³)</th>
              <th class="border border-[#1D2B45] px-1 py-1 text-center">รื้อแบบ</th>
              <th class="border border-[#1D2B45] px-1.5 py-1 text-right">% ก้าวหน้า</th>
            </tr>
          </thead>
          <tbody>
            ${todayList.map((pf) => {
              const rowBg = pf.pct >= 100 ? 'bg-[#ECFDF5]/80' : (pf.workedToday ? 'bg-[#EFF6FF]' : 'bg-white');
              const pileCell = (pf.pileCutCount || 0) > 0
                ? `<span class="font-bold ${(pf.pileCutTodayCount || 0) > 0 ? 'text-[#0066FF]' : 'text-[#059669]'}">${pf.pileCutDone ? `✓ ${pf.pileCutTotal || pf.pileCutCount}` : `${pf.pileCutCount}/${pf.pileCutTotal}`}</span>`
                : '';
              const concCell = pf.concDone
                ? `<span class="font-bold ${pf.workedToday ? 'text-[#0066FF]' : 'text-[#059669]'}">✓ ${pf.concrete_m3}</span>`
                : (pf.lift1Only
                  ? `<span class="font-bold text-[#D97706]">L1 ${pf.poured_m3}/${pf.concrete_m3}</span>`
                  : '');
              return `
                <tr class="${rowBg}">
                  <td class="border border-[#1D2B45] px-1.5 py-0.5 font-black text-[#1D2B45]">
                    ${esc(pf.mark)}${pf.zone === 'pit' ? ` <span class="text-[7.5px] font-mono text-[#0284C7]">[ในบ่อ]</span>` : ''}
                  </td>
                  <td class="border border-[#1D2B45] px-1 py-0.5 font-mono text-[#3E4B69]">${esc(pf.grid)}</td>
                  <td class="border border-[#1D2B45] px-1 py-0.5 text-right font-mono">${fmtQtyCell(pf.leanDone, pf.lean_m2, pf.workedToday)}</td>
                  <td class="border border-[#1D2B45] px-1 py-0.5 text-right font-mono">${pileCell}</td>
                  <td class="border border-[#1D2B45] px-1 py-0.5 text-right font-mono">${fmtRebarCell(pf)}</td>
                  <td class="border border-[#1D2B45] px-1 py-0.5 text-right font-mono">${pf.hasPedestal ? fmtQtyCell(pf.pedDone, pf.rebar_ped_kg, pf.workedToday) : ''}</td>
                  <td class="border border-[#1D2B45] px-1 py-0.5 text-right font-mono">${fmtQtyCell(pf.formDone, pf.formwork_m2, pf.workedToday)}</td>
                  <td class="border border-[#1D2B45] px-1 py-0.5 text-right font-mono">${concCell}</td>
                  <td class="border border-[#1D2B45] px-1 py-0.5 text-center font-mono">${pf.stripDone ? '<span class="font-bold text-[#0891B2]">✓ รื้อ</span>' : ''}</td>
                  <td class="border border-[#1D2B45] px-1.5 py-0.5 text-right font-mono font-black ${pf.pct >= 100 ? 'text-[#059669]' : 'text-[#0066FF]'}">${pf.pct}%</td>
                </tr>
              `;
            }).join('')}
            <tr class="bg-[#FEF3C7] font-black text-[#1D2B45]">
              <td colspan="2" class="border border-[#1D2B45] px-1.5 py-1 text-right">รวมสะสมทั้งโครงการ (21 ฐาน)</td>
              <td class="border border-[#1D2B45] px-1 py-1 text-right font-mono">${t.leanM2}/${t.leanTotalM2} <span class="text-[#059669]">(${t.leanPct}%)</span></td>
              <td class="border border-[#1D2B45] px-1 py-1 text-right font-mono">${t.pileCutCnt || 0}/${t.pileCutTotal || 93} <span class="text-[#059669]">(${t.pileCutPct || 0}%)</span></td>
              <td class="border border-[#1D2B45] px-1 py-1 text-right font-mono">${t.rebarFtgKg}/${t.rebarFtgTotalKg} <span class="text-[#059669]">(${t.rebarFtgPct}%)</span></td>
              <td class="border border-[#1D2B45] px-1 py-1 text-right font-mono">${t.rebarPedKg}/${t.rebarPedTotalKg} <span class="text-[#059669]">(${t.rebarPedPct}%)</span></td>
              <td class="border border-[#1D2B45] px-1 py-1 text-right font-mono">${t.formM2}/${t.formTotalM2} <span class="text-[#059669]">(${t.formPct}%)</span></td>
              <td class="border border-[#1D2B45] px-1 py-1 text-right font-mono">${t.concM3}/${t.concTotalM3} <span class="text-[#059669]">(${t.concPct}%)</span></td>
              <td class="border border-[#1D2B45] px-1 py-1 text-center font-mono text-[#0891B2]">${t.stripCnt}/21</td>
              <td class="border border-[#1D2B45] px-1.5 py-1 text-right font-mono text-[#059669]">รวม ${t.overallPct}%</td>
            </tr>
          </tbody>
        </table>
      `;

      const render3dCard = (c, imgH = 'height:112px;') => {
        const badgeBg = c.pct >= 100
          ? 'bg-[#10B981] text-white'
          : (c.workedToday ? 'bg-[#0066FF] text-white' : 'bg-[#F59E0B] text-white');
        return `
          <div class="border-[1.5px] border-[#1D2B45] bg-white flex flex-col overflow-hidden">
            <div class="bg-[#FAF5EE] border-b border-[#1D2B45] px-2 py-1 flex items-center justify-between gap-1">
              <div class="min-w-0 truncate leading-tight">
                <span class="font-display text-[10.5px] font-black text-[#1D2B45]">${esc(c.mark)}</span>
                <span class="font-mono text-[8px] text-[#3E4B69] ml-1">Grid ${esc(c.grid)}</span>
              </div>
              <span class="px-1.5 py-0.5 rounded font-mono text-[8.5px] font-black shrink-0 ${badgeBg}">ฐานนี้ ${c.pct}%</span>
            </div>
            <div class="relative bg-white flex items-center justify-center overflow-hidden border-b border-slate-200" style="${imgH}">
              <img src="${c.dataUrl}" alt="${esc(c.mark)}" class="w-full h-full object-contain block bg-white" />
              ${c.workedToday ? `<span class="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-[#0066FF] text-white font-mono text-[7.5px] font-bold">ทำวันนี้</span>` : ''}
            </div>
            <div class="px-2 py-1 bg-white space-y-0.5 text-[7.8px] leading-tight">
              <div class="flex flex-wrap gap-0.5">
                ${stageMini(c.leanDone, 'ลีน')}
                ${stageMini(c.pileCutDone, c.pileCutTotal > 0 && c.pileCutCount > 0 && !c.pileCutDone ? `ตัดเข็ม ${c.pileCutCount}/${c.pileCutTotal}` : 'ตัดเข็ม')}
                ${(() => {
                  const rPct = typeof c.rebarPct === 'number' ? c.rebarPct : (c.rebarDone ? 100 : 0);
                  if (rPct >= 100) return stageMini(true, 'เหล็กฐาน');
                  if (rPct > 0) {
                    const bCls = c.rebarToday ? 'bg-[#EFF6FF] border-[#0066FF] text-[#0052CC]' : 'bg-[#FEF3C7] border-[#D97706] text-[#92400E]';
                    return `<span class="px-1.5 py-[1px] rounded border ${bCls} font-bold">เหล็กฐาน ${rPct}%${rPct === 50 ? ' ล่าง' : ''}</span>`;
                  }
                  return stageMini(false, 'เหล็กฐาน');
                })()}
                ${c.hasPedestal ? stageMini(c.pedDone, 'ตอม่อ') : ''}
                ${stageMini(c.formDone, 'ไม้แบบ')}
                ${stageMini(c.concDone, c.lift1Only && !c.concDone ? 'ชั้น 1' : 'เทคอนกรีต')}
                ${c.stripDone ? stageMini(true, 'รื้อแบบ', true) : ''}
              </div>
              <div class="font-mono text-[7.6px] text-[#3E4B69] flex items-center justify-between pt-0.5">
                <span class="truncate">เหล็ก ${((c.rebarDoneKg ?? (c.rebarDone ? c.rebar_ftg_kg : 0)) + (c.hasPedestal && c.pedDone ? c.rebar_ped_kg : 0)).toFixed(0)}/${(c.rebar_ftg_kg + c.rebar_ped_kg).toFixed(0)} กก. · คอนกรีต ${c.poured_m3}/${c.concrete_m3} ม³</span>
                <span class="font-bold text-[#C2410C] shrink-0">นน. ${c.projectWeightPct}%</span>
              </div>
            </div>
          </div>
        `;
      };

      // Section 2: Footings worked TODAY ONLY (yesterday's work is already in Top Plan & Page 2 21-footing table!)
      let section2BodyHtml = '';
      if (todayList.length === 0) {
        section2BodyHtml = `
          <div class="border-[1.5px] border-dashed border-[#1D2B45]/50 bg-[#FAF5EE]/60 px-3 py-2 flex items-center justify-between text-[9.5px] text-[#3E4B69]">
            <span class="font-bold text-[#1D2B45]">วันนี้ยังไม่มีการอัปเดตงานฐานรากใหม่</span>
            <span>ดูผลงานสะสมครบทั้ง 21 ฐานได้ในตารางสรุปหน้าถัดไป</span>
          </div>
        `;
      } else if (show3d && activeCards.length === 1 && todayList.length === 1) {
        section2BodyHtml = `
          <div class="grid grid-cols-12 gap-2.5 items-stretch">
            <div class="col-span-4">${render3dCard(activeCards[0], 'height:118px;')}</div>
            <div class="col-span-8 flex flex-col justify-between">${renderActiveTableHtml()}</div>
          </div>
        `;
      } else {
        const cardsToShow = activeCards.slice(0, 4);
        const colsCls = cardsToShow.length === 1 ? 'grid-cols-1 max-w-[260px]' : (cardsToShow.length === 2 ? 'grid-cols-2' : (cardsToShow.length === 3 ? 'grid-cols-3' : 'grid-cols-4'));
        const imgH = cardsToShow.length >= 4 ? 'height:92px;' : 'height:106px;';
        section2BodyHtml = `
          <div class="space-y-1.5">
            ${show3d && cardsToShow.length > 0 ? `<div class="grid ${colsCls} gap-2">${cardsToShow.map((c) => render3dCard(c, imgH)).join('')}</div>` : ''}
            ${renderActiveTableHtml()}
          </div>
        `;
      }

      return `
        <article class="sp-a4-page max-w-[210mm] mx-auto bg-white border border-slate-900 shadow-lg px-4 py-3.5 sm:px-5 sm:py-4 text-[#1D2B45] flex flex-col justify-between" style="min-height:284mm;box-sizing:border-box;">
          <div class="space-y-2.5">
            <!-- Page Header -->
            <div class="flex items-start justify-between gap-3 border-b-2 border-[#1D2B45] pb-1.5">
              <div class="min-w-0">
                <img src="Logo/png/Sansiri-logo-en-black.png" alt="Sansiri" style="height:17px;width:auto;display:block;margin-bottom:2px;" onerror="this.style.display='none'" />
                <h2 class="font-display text-[14.5px] font-black text-[#1D2B45] leading-snug">รายงานความก้าวหน้างานฐานราก ค.ส.ล. 21 ฐาน &amp; งานฐานรากในบ่อ Sheet Pile</h2>
                <p class="text-[10px] text-[#3E4B69] font-semibold">โครงการ ${esc(cfg.projectName)} (สุขุมวิท 63 · เอกมัย 12) · วันที่ ${esc(dateShort)}</p>
              </div>
              <div class="text-right shrink-0 whitespace-nowrap">
                ${isCapture ? '' : `<div class="text-[11px] font-mono font-black text-[#1D2B45]">PROGRESS REPORT · หน้า 2 / 5</div>`}
                <div class="text-[10.5px] font-mono text-[#059669] font-extrabold">รวมทั้งโครงการ ${t.overallPct}% · เทแล้ว ${t.concM3}/${t.concTotalM3} ม³ (${t.concCnt}/21 ฐาน)</div>
              </div>
            </div>

            <!-- ============================================================
                 1. ภาพแปลนรวม TOP VIEW & ภาพ 3D งานวันนี้
                 ============================================================ -->
            <div>
              <div class="flex items-center justify-between flex-wrap gap-1 border-b border-[#1D2B45] pb-0.5 mb-1">
                <h3 class="font-display text-[11px] font-black text-[#1D2B45]">1. ผังแปลนรวม TOP VIEW &amp; ภาพ 3D งานวันนี้ (ฐานราก 21 ฐาน · ชีตไพล์ 144 แผ่น)</h3>
                <div class="flex items-center gap-2.5 text-[9px] font-bold text-[#1D2B45] flex-wrap">
                  <span class="inline-flex items-center gap-1"><span class="inline-block w-2.5 h-2.5 bg-white border border-[#1D2B45]"></span>ขาวใส = รอทำ</span>
                  <span class="inline-flex items-center gap-1"><span class="inline-block w-2.5 h-2.5 bg-[#0066FF] border border-[#1D2B45]"></span>สีฟ้า = ทำวันนี้</span>
                  <span class="inline-flex items-center gap-1"><span class="inline-block w-2.5 h-2.5 bg-[#10B981] border border-[#1D2B45]"></span>สีเขียว = เสร็จสะสม</span>
                  <span class="inline-flex items-center gap-1"><span class="inline-block w-2.5 h-2.5 bg-[#06B6D4] border border-[#1D2B45]"></span>ฟ้ารื้อ = รื้อแบบ/ถอน SP วันนี้</span>
                </div>
              </div>

              <div class="space-y-1.5">
                <figure class="border-2 border-[#1D2B45] bg-white m-0 overflow-hidden">
                  <div class="bg-[#FAF5EE] border-b border-[#1D2B45] px-3 py-1 flex items-center justify-between">
                    <span class="font-display text-[12px] font-black text-[#1D2B45]">ผังแปลนรวม TOP VIEW (F1–F20A)</span>
                    <span class="font-mono text-[9.5px] font-bold text-[#3E4B69]">21 ฐาน · SP 144 แผ่น</span>
                  </div>
                  ${topImg ? `<img src="${topImg}" alt="Top Plan Footing and Sheet Pile" class="w-full h-auto block bg-white" />` : `<div class="p-10 text-center text-xs text-slate-500">กำลังโหลดแปลน Top View...</div>`}
                </figure>
                <figure class="border-2 border-[#1D2B45] bg-white m-0 overflow-hidden">
                  <div class="bg-[#FFF4EB] border-b-2 border-[#1D2B45] px-3 py-1.5 flex items-center justify-between">
                    <span class="font-display text-[14.5px] font-black text-[#1D2B45] tracking-tight">Progress วันนี้</span>
                  </div>
                  ${mv.active3dOverview?.dataUrl ? `<img src="${mv.active3dOverview.dataUrl}" alt="Progress วันนี้ 3D" class="w-full h-auto block bg-white" />` : `<div class="p-8 text-center text-xs text-slate-500">กำลังโหลดภาพ Progress วันนี้...</div>`}
                </figure>
              </div>

              <!-- Compact Project BOQ Summary Strip directly under Top Plan & 3D -->
              <div class="mt-1 border-2 border-[#1D2B45] bg-[#FAF5EE] px-2.5 py-1 flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[8.6px] font-mono">
                <span class="font-display font-black text-[#1D2B45]">สรุปปริมาณรวม 21 ฐาน:</span>
                <span>1.ลีน <b>${t.leanM2}/${t.leanTotalM2}</b>ตร.ม. (<b class="text-[#059669]">${t.leanPct}%</b>)</span>
                <span>2.ตัดเข็ม <b>${t.pileCutCnt || 0}/${t.pileCutTotal || 93}</b>ต้น (<b class="text-[#059669]">${t.pileCutPct || 0}%</b>)</span>
                <span>3.เหล็กฐาน <b>${t.rebarFtgTon}/${t.rebarFtgTotalTon}</b>ตัน (<b class="text-[#059669]">${t.rebarFtgPct}%</b>)</span>
                <span>4.ตอม่อ <b>${t.rebarPedKg}/${t.rebarPedTotalKg}</b>กก. (<b class="text-[#059669]">${t.rebarPedPct}%</b>)</span>
                <span>5.ไม้แบบ <b>${t.formM2}/${t.formTotalM2}</b>ตร.ม. (<b class="text-[#059669]">${t.formPct}%</b>)</span>
                <span>6.คอนกรีต <b>${t.concM3}/${t.concTotalM3}</b>ม³ (<b class="text-[#059669]">${t.concPct}%</b>)</span>
                <span>รื้อชีตไพล์ <b class="text-[#0891B2]">${spR.removed}/144</b></span>
              </div>
            </div>

            <!-- ============================================================
                 2. รายงานฐานรากที่ดำเนินงานวันนี้ (ซ่อนทั้งบล็อกถ้าวันนี้ยังไม่มีอัปเดต)
                 ============================================================ -->
            ${todayList.length > 0 ? `
            <div>
              <div class="flex items-center justify-between border-b border-[#1D2B45] pb-0.5 mb-1">
                <h3 class="font-display text-[11px] font-black text-[#1D2B45]">
                  2. รายงานฐานรากที่ดำเนินงานวันนี้ (${todayList.length} ฐาน · สะสมเริ่มแล้ว ${activeList.length}/21 ฐาน)
                </h3>
                <span class="text-[8.5px] font-semibold text-[#3E4B69]">แสดงเฉพาะฐานที่มีผลงานวันนี้ (ตารางสะสมครบทั้ง 21 ฐานอยู่หน้าถัดไป)</span>
              </div>
              ${section2BodyHtml}
            </div>
            ` : ''}
          </div>

          ${isCapture ? '' : `
          <div class="mt-1 pt-1 border-t border-slate-300 flex items-center justify-between text-[9px] text-slate-500 font-mono">
            <span>รายงานความก้าวหน้า: 1.แปลนรวม &amp; Progress วันนี้ · 2.ฐานรากที่ดำเนินงาน · ${esc(cfg.projectName)}</span>
            <span>หน้า 2 / 5</span>
          </div>
          `}
        </article>
      `;
    }

    // =========================================================================
    // DEDICATED PAGE 3 / 5: COMPLETE 21-FOOTING SUMMARY TABLE (BLANK WHEN 0 PROGRESS!)
    // =========================================================================
    function renderPage2B_All21(s, isCapture = false) {
      const t = s.totals;
      const pfList = Array.isArray(s.perFooting) ? s.perFooting : [];
      const activeCnt = pfList.filter((x) => x.isActive).length;
      const dateShort = formatThaiDateShort(cfg.date);

      // Show number ONLY when that stage has progress; otherwise keep cell completely blank!
      const fmtDoneOnly = (done, val, isToday = false) => {
        if (!done || !val) return '';
        return `<span class="font-bold ${isToday ? 'text-[#0066FF]' : 'text-[#059669]'}">${val}</span>`;
      };

      return `
        <article class="sp-a4-page max-w-[210mm] mx-auto bg-white border border-slate-900 shadow-lg px-4 py-4 sm:px-5 sm:py-5 text-[#1D2B45] flex flex-col justify-between" style="min-height:284mm;box-sizing:border-box;">
          <div class="space-y-3">
            <!-- Header -->
            <div class="flex items-start justify-between gap-3 border-b-2 border-[#1D2B45] pb-2">
              <div class="min-w-0">
                <img src="Logo/png/Sansiri-logo-en-black.png" alt="Sansiri" style="height:17px;width:auto;display:block;margin-bottom:2px;" onerror="this.style.display='none'" />
                <h2 class="font-display text-[15px] font-black text-[#1D2B45] leading-snug">ตารางสรุปปริมาณงานและความก้าวหน้าฐานราก ค.ส.ล. ครบทั้ง 21 ฐาน</h2>
                <p class="text-[10.5px] text-[#3E4B69] font-semibold">โครงการ ${esc(cfg.projectName)} (สุขุมวิท 63 · เอกมัย 12) · วันที่ ${esc(dateShort)} · แสดงเฉพาะปริมาณที่ดำเนินการแล้ว</p>
              </div>
              <div class="text-right shrink-0 whitespace-nowrap">
                ${isCapture ? '' : `<div class="text-[11px] font-mono font-black text-[#1D2B45]">SUMMARY TABLE · หน้า 3 / 5</div>`}
                <div class="text-[10.5px] font-mono text-[#059669] font-extrabold">เริ่มแล้ว ${activeCnt}/21 ฐาน · รวมทั้งโครงการ ${t.overallPct}%</div>
              </div>
            </div>

            <!-- Legend -->
            <div class="flex items-center justify-between text-[9.5px] font-bold text-[#3E4B69]">
              <span>ตารางปริมาณงานที่ดำเนินการแล้วแยกรายฐาน (ช่องว่าง = ยังไม่เริ่มดำเนินการ)</span>
              <div class="flex items-center gap-3">
                <span class="text-[#0066FF]">■ ตัวเลขสีน้ำเงิน = ทำวันนี้</span>
                <span class="text-[#059669]">■ ตัวเลขสีเขียว = เสร็จสะสม</span>
              </div>
            </div>

            <!-- Complete 21-Row Summary Table (Blank when no progress!) -->
            <table class="w-full border-collapse border-[1.5px] border-[#1D2B45] text-[10px] leading-snug">
              <thead>
                <tr class="bg-[#1D2B45] text-white">
                  <th class="border border-[#1D2B45] px-1.5 py-1.5 text-center w-7">#</th>
                  <th class="border border-[#1D2B45] px-2 py-1.5 text-left">ฐานราก (Footing : Col)</th>
                  <th class="border border-[#1D2B45] px-1.5 py-1.5 text-left">Grid</th>
                  <th class="border border-[#1D2B45] px-1.5 py-1.5 text-right">1.ลีน (ตร.ม.)</th>
                  <th class="border border-[#1D2B45] px-1.5 py-1.5 text-right">2.ตัดเข็ม (ต้น)</th>
                  <th class="border border-[#1D2B45] px-1.5 py-1.5 text-right">3.เหล็กฟุตติ้ง (กก.)</th>
                  <th class="border border-[#1D2B45] px-1.5 py-1.5 text-right">4.เหล็กตอม่อ (กก.)</th>
                  <th class="border border-[#1D2B45] px-1.5 py-1.5 text-right">5.ไม้แบบ (ตร.ม.)</th>
                  <th class="border border-[#1D2B45] px-1.5 py-1.5 text-right">6.คอนกรีต (ม³)</th>
                  <th class="border border-[#1D2B45] px-1.5 py-1.5 text-center">รื้อแบบ</th>
                  <th class="border border-[#1D2B45] px-2 py-1.5 text-right">% ฐานนี้</th>
                </tr>
              </thead>
              <tbody>
                ${pfList.map((pf, idx) => {
                  const rowBg = pf.pct >= 100
                    ? 'bg-[#ECFDF5]/85'
                    : (pf.workedToday ? 'bg-[#EFF6FF]' : (pf.pct > 0 ? 'bg-[#F8FAFC]' : 'bg-white'));
                  const pileCell = (pf.pileCutCount || 0) > 0
                    ? `<span class="font-bold ${(pf.pileCutTodayCount || 0) > 0 ? 'text-[#0066FF]' : 'text-[#059669]'}">${pf.pileCutDone ? `${pf.pileCutTotal || pf.pileCutCount}` : `${pf.pileCutCount}/${pf.pileCutTotal}`}</span>`
                    : '';
                  const concCell = pf.concDone
                    ? `<span class="font-bold ${pf.workedToday ? 'text-[#0066FF]' : 'text-[#059669]'}">${pf.concrete_m3}</span>`
                    : (pf.lift1Only ? `<span class="font-bold text-[#D97706]">${pf.poured_m3} (L1)</span>` : '');
                  const pctCell = pf.pct > 0
                    ? `<span class="font-black ${pf.pct >= 100 ? 'text-[#059669]' : 'text-[#0066FF]'}">${pf.pct}%</span>`
                    : '';
                  return `
                    <tr class="${rowBg}">
                      <td class="border border-[#1D2B45] px-1.5 py-1 text-center font-mono text-[#475569]">${idx + 1}</td>
                      <td class="border border-[#1D2B45] px-2 py-1 font-bold text-[#1D2B45]">
                        ${esc(pf.mark)}${pf.zone === 'pit' ? ` <span class="text-[8.5px] font-mono text-[#0284C7]">[ในบ่อ]</span>` : ''}
                      </td>
                      <td class="border border-[#1D2B45] px-1.5 py-1 font-mono text-[#3E4B69]">${esc(pf.grid)}</td>
                      <td class="border border-[#1D2B45] px-1.5 py-1 text-right font-mono">${fmtDoneOnly(pf.leanDone, pf.lean_m2, pf.workedToday)}</td>
                      <td class="border border-[#1D2B45] px-1.5 py-1 text-right font-mono">${pileCell}</td>
                      <td class="border border-[#1D2B45] px-1.5 py-1 text-right font-mono">${(() => {
                        const pct = typeof pf.rebarPct === 'number' ? pf.rebarPct : (pf.rebarDone ? 100 : 0);
                        if (pct <= 0) return '';
                        const doneKg = pf.rebarDoneKg ?? +(pf.rebar_ftg_kg * (pct / 100)).toFixed(1);
                        const isToday = Boolean(pf.rebarToday);
                        if (pct >= 100) return `<span class="font-bold ${isToday ? 'text-[#0066FF]' : 'text-[#059669]'}">${pf.rebar_ftg_kg}</span>`;
                        const barCol = isToday ? '#0066FF' : '#D97706';
                        const txtCol = isToday ? 'text-[#0066FF]' : 'text-[#B45309]';
                        const subTag = pct === 50 ? 'ตะแกรงล่าง 100%' : (pct < 50 ? 'ตะแกรงล่าง' : 'ล่าง+บน');
                        return `<div class="inline-flex flex-col items-end leading-tight min-w-[70px]"><span class="font-bold ${txtCol}">${doneKg} <span class="text-[8px]">(${pct}%)</span></span><div class="relative w-full h-[4px] bg-slate-200 rounded-full overflow-hidden my-[1.5px]"><div style="width:${pct}%;background:${barCol};height:100%;"></div><div style="position:absolute;left:50%;top:0;bottom:0;width:1px;background:#1D2B45;opacity:0.55;"></div></div><span class="text-[7.5px] font-sans font-bold text-[#92400E]">${subTag}</span></div>`;
                      })()}</td>
                      <td class="border border-[#1D2B45] px-1.5 py-1 text-right font-mono">${pf.hasPedestal ? fmtDoneOnly(pf.pedDone, pf.rebar_ped_kg, pf.workedToday) : ''}</td>
                      <td class="border border-[#1D2B45] px-1.5 py-1 text-right font-mono">${fmtDoneOnly(pf.formDone, pf.formwork_m2, pf.workedToday)}</td>
                      <td class="border border-[#1D2B45] px-1.5 py-1 text-right font-mono">${concCell}</td>
                      <td class="border border-[#1D2B45] px-1.5 py-1 text-center font-mono">${pf.stripDone ? '<span class="font-bold text-[#0891B2]">✓</span>' : ''}</td>
                      <td class="border border-[#1D2B45] px-2 py-1 text-right font-mono">${pctCell}</td>
                    </tr>
                  `;
                }).join('')}
                <tr class="bg-[#FEF3C7] font-black text-[#1D2B45]">
                  <td colspan="3" class="border border-[#1D2B45] px-2 py-1.5 text-right">รวมสะสมทั้งโครงการ (21 ฐาน)</td>
                  <td class="border border-[#1D2B45] px-1.5 py-1.5 text-right font-mono">${t.leanM2}/${t.leanTotalM2} <span class="text-[#059669]">(${t.leanPct}%)</span></td>
                  <td class="border border-[#1D2B45] px-1.5 py-1.5 text-right font-mono">${t.pileCutCnt || 0}/${t.pileCutTotal || 93} <span class="text-[#059669]">(${t.pileCutPct || 0}%)</span></td>
                  <td class="border border-[#1D2B45] px-1.5 py-1.5 text-right font-mono">${t.rebarFtgKg}/${t.rebarFtgTotalKg} <span class="text-[#059669]">(${t.rebarFtgPct}%)</span></td>
                  <td class="border border-[#1D2B45] px-1.5 py-1.5 text-right font-mono">${t.rebarPedKg}/${t.rebarPedTotalKg} <span class="text-[#059669]">(${t.rebarPedPct}%)</span></td>
                  <td class="border border-[#1D2B45] px-1.5 py-1.5 text-right font-mono">${t.formM2}/${t.formTotalM2} <span class="text-[#059669]">(${t.formPct}%)</span></td>
                  <td class="border border-[#1D2B45] px-1.5 py-1.5 text-right font-mono">${t.concM3}/${t.concTotalM3} <span class="text-[#059669]">(${t.concPct}%)</span></td>
                  <td class="border border-[#1D2B45] px-1.5 py-1.5 text-center font-mono text-[#0891B2]">${t.stripCnt}/21</td>
                  <td class="border border-[#1D2B45] px-2 py-1.5 text-right font-mono text-[#059669]">รวม ${t.overallPct}%</td>
                </tr>
              </tbody>
            </table>
          </div>

          ${isCapture ? '' : `
          <div class="mt-2 pt-1.5 border-t border-slate-300 flex items-center justify-between text-[9.5px] text-slate-500 font-mono">
            <span>ตารางสรุปปริมาณงานฐานราก ค.ส.ล. ครบทั้ง 21 ฐาน · โครงการ ${esc(cfg.projectName)}</span>
            <span>หน้า 3 / 5</span>
          </div>
          `}
        </article>
      `;
    }

    function renderPage3() {
      const dateFull = formatThaiDateFull(cfg.date);
      return `
        <article class="sp-a4-page max-w-[210mm] mx-auto bg-white border border-slate-900 shadow-lg p-5 sm:p-6 text-[#0F172A] flex flex-col" style="font-family:'Sarabun','Prompt',sans-serif;min-height:284mm;box-sizing:border-box;">
          <div class="flex items-start justify-between border-b-2 border-slate-900 pb-2 shrink-0">
            <div>
              <img src="Logo/png/Sansiri-logo-en-black.png" alt="SANSIRI" style="height:18px;width:auto;display:block;margin-bottom:4px;" onerror="this.style.display='none'" />
              <h2 class="font-display text-sm font-black text-slate-900">รายงานภาพถ่ายความก้าวหน้างานฐานราก (ลีน · เหล็ก · ไม้แบบ · คอนกรีต)</h2>
              <p class="text-[11.5px] text-slate-700 font-semibold">โครงการ ${esc(cfg.projectName)} · ประจำวันที่ ${esc(dateFull)}</p>
            </div>
            <div class="text-right shrink-0">
              <div class="text-[11px] font-mono font-black text-slate-900">SITE PHOTO SHEET</div>
              <div class="text-[10px] text-slate-500 font-mono">หน้า 4 / 5</div>
            </div>
          </div>

          <div class="mt-2.5 flex-1 grid grid-cols-2 grid-rows-3 gap-2.5" style="min-height:0;">
            ${photos.map((slot) => `
              <div class="border border-slate-900 bg-white flex flex-col overflow-hidden" style="min-height:255px;">
                <div class="relative flex-1 bg-[#F8FAFC] flex items-center justify-center overflow-hidden border-b border-slate-300" style="min-height:205px;">
                  ${slot.dataUrl ? `
                    <img src="${slot.dataUrl}" alt="${esc(slot.caption)}" class="w-full h-full object-cover block" />
                    <button id="ftg-photo-del-${slot.id}" type="button" class="no-print absolute top-1.5 right-1.5 bg-white/95 border border-slate-900 rounded px-1.5 py-0.5 text-[10px] font-bold text-rose-600 cursor-pointer">ลบ</button>
                  ` : `
                    <label class="no-print cursor-pointer flex flex-col items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-[#F26B2A] p-4 text-center">
                      <span class="text-lg">📷</span>
                      <span>คลิกอัปโหลดภาพถ่ายงานฐานรากที่ ${slot.id}</span>
                      <input id="ftg-photo-file-${slot.id}" type="file" accept="image/*" multiple class="hidden" />
                    </label>
                  `}
                </div>
                <div class="px-2 py-1.5 bg-[#FAF8F5] shrink-0 flex items-center justify-center" style="min-height:34px;">
                  <textarea id="ftg-photo-cap-${slot.id}" rows="1" class="w-full text-center text-[11.5px] leading-snug font-bold text-slate-900 bg-transparent focus:outline-none resize-none overflow-hidden">${esc(slot.caption)}</textarea>
                </div>
              </div>
            `).join('')}
          </div>

          <div class="mt-2.5 pt-1.5 border-t border-slate-300 flex items-center justify-between text-[10px] text-slate-500 font-mono shrink-0">
            <span>ภาพถ่ายประกอบรายงานประจำวัน · งานฐานราก ค.ส.ล. · โครงการ ${esc(cfg.projectName)}</span>
            <span>หน้า 4 / 5</span>
          </div>
        </article>
      `;
    }

    function renderConzolTableHtml() {
      const tbl = cfg.conzolTable && Array.isArray(cfg.conzolTable.columns)
        ? cfg.conzolTable
        : { columns: ['ลำดับ', 'ID', 'รายการ', 'STATUS', 'หมายเหตุ'], rows: [] };
      const cols = tbl.columns;
      const rows = Array.isArray(tbl.rows) ? tbl.rows : [];
      const colCount = cols.length;
      const dataItemCount = rows.filter((r) => r && !r.isGroup).length;

      const thCells = cols.map((colName, cIdx) => {
        const nameStr = String(colName || '');
        const widthStyle = cIdx === 0 ? 'width:52px;' : (/status|สถานะ/i.test(nameStr) ? 'width:68px;' : '');
        return `<th class="border border-slate-500 bg-[#1f4e78] text-white font-bold text-[11px] px-1.5 py-1.5 text-center align-middle" style="${widthStyle}">${esc(nameStr)}</th>`;
      }).join('');

      const bodyRowsHtml = rows.map((row, rIdx) => {
        if (row && row.isGroup) {
          return `
            <tr class="bg-[#d9d9d9]">
              <td colspan="${colCount}" class="border border-slate-400 px-2 py-1 text-left font-bold text-[11px] text-slate-900">
                <div class="flex items-center justify-between gap-2">
                  <input type="text" data-cz-group="${rIdx}" value="${esc(row.label || '')}" class="flex-1 bg-transparent font-bold text-[11px] text-slate-900 outline-none" />
                  <button type="button" data-cz-del="${rIdx}" class="no-print text-rose-600 font-black text-xs px-1 cursor-pointer">×</button>
                </div>
              </td>
              <td class="no-print border border-slate-300 bg-[#d9d9d9]"></td>
            </tr>
          `;
        }
        const cells = Array.isArray(row?.cells) ? row.cells : [];
        const tds = cols.map((colName, cIdx) => {
          const val = cells[cIdx] !== undefined ? String(cells[cIdx]) : '';
          const isStatusCol = /status|สถานะ/i.test(String(colName || ''));
          const isCenterCol = cIdx === 0 || isStatusCol;
          const st = isStatusCol ? getConzolStatusStyle(val) : { bg: '#FFFFFF', color: '#1E293B', bold: false };
          return `
            <td class="border border-slate-300 px-1.5 py-1 text-[10.5px] align-middle ${isCenterCol ? 'text-center' : 'text-left'}" style="background-color:${st.bg};color:${st.color};font-weight:${st.bold ? 700 : 400};">
              <textarea rows="1" data-cz-cell="${rIdx}:${cIdx}" ${isStatusCol ? 'data-cz-status-cell="1"' : ''} style="color:${st.color};font-weight:${st.bold ? 700 : 400};min-height:18px;" class="w-full bg-transparent ${isCenterCol ? 'text-center' : 'text-left'} text-[10.5px] leading-snug outline-none resize-none overflow-hidden py-0">${esc(val)}</textarea>
            </td>
          `;
        }).join('');
        return `
          <tr>
            ${tds}
            <td class="no-print border border-slate-200 bg-slate-50 px-1 text-center align-middle" style="width:24px;">
              <button type="button" data-cz-del="${rIdx}" class="text-rose-500 font-black text-xs cursor-pointer">×</button>
            </td>
          </tr>
        `;
      }).join('');

      return `
        <div class="w-full overflow-auto bg-white">
          <table class="w-full border-collapse table-auto">
            <thead><tr>${thCells}<th class="no-print border border-slate-400 bg-slate-700 text-white text-[10px] px-1 py-1 text-center" style="width:24px;">ลบ</th></tr></thead>
            <tbody>
              ${bodyRowsHtml}
              <tr class="bg-slate-50 border-t-2 border-slate-700 font-bold text-[11px] text-slate-900">
                <td colspan="${Math.max(1, colCount - 2)}" class="border border-slate-300 px-3 py-1.5 text-right">รวมรายการทั้งหมด</td>
                <td class="border border-slate-300 px-2 py-1.5 text-center font-mono">${dataItemCount}</td>
                <td class="border border-slate-300 px-2 py-1.5 text-left">รายการ</td>
                <td class="no-print border border-slate-200 bg-slate-50"></td>
              </tr>
            </tbody>
          </table>
          <div class="mt-2 pt-1.5 px-1 border-t border-slate-200 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-slate-700">
            <span class="font-bold text-slate-900">หมายเหตุสถานะ (STATUS) :</span>
            <span><b class="px-1.5 py-0.5 rounded" style="background:#DCFCE7;color:#166534;">AP</b> = Approved</span>
            <span><b class="px-1.5 py-0.5 rounded" style="background:#FEF3C7;color:#B45309;">APN</b> = Approved as Noted</span>
            <span><b class="px-1.5 py-0.5 rounded" style="background:#FEE2E2;color:#B91C1C;">NP / NA</b> = Not Approved</span>
          </div>
        </div>
      `;
    }

    function renderPage4() {
      const dateFull = formatThaiDateFull(cfg.date);
      const mode = cfg.conzolMode === 'image' ? 'image' : 'table';
      const imgUrl = cfg.conzolImageUrl || '';
      const rot = Boolean(cfg.conzolRotate90);
      const bodyHtml = mode === 'table'
        ? renderConzolTableHtml()
        : (imgUrl ? `
            <div class="w-full h-full min-h-[205mm] flex items-center justify-center overflow-hidden p-2 relative bg-white group">
              <div class="no-print absolute top-2 right-2 z-20 flex items-center gap-1.5 bg-white/95 border border-slate-900 rounded-lg px-2 py-1 shadow-md">
                <label class="px-2 py-0.5 rounded bg-[#0066FF] hover:bg-[#0052CC] text-white font-bold text-[11px] cursor-pointer whitespace-nowrap">
                  📤 เปลี่ยนรูป
                  <input id="ftg-conzol-file" type="file" accept="image/*" class="hidden" />
                </label>
                <button id="ftg-conzol-rotate-inline" type="button" class="px-2 py-0.5 rounded border border-slate-900 bg-white hover:bg-slate-100 text-slate-900 font-bold text-[11px] cursor-pointer whitespace-nowrap">🔄 หมุน 90°</button>
                <button id="ftg-conzol-del-inline" type="button" class="px-2 py-0.5 rounded border border-rose-600 bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-[11px] cursor-pointer whitespace-nowrap">🗑️ ลบรูป</button>
              </div>
              <img src="${imgUrl}" alt="Consult" style="${rot ? 'max-width:210mm;max-height:170mm;transform:rotate(90deg);' : 'max-width:100%;max-height:205mm;'}object-fit:contain;" />
            </div>
          ` : `
            <label class="no-print w-full h-full min-h-[200mm] border-2 border-dashed border-slate-300 rounded flex flex-col items-center justify-center bg-slate-50 hover:bg-slate-100 cursor-pointer p-6 text-center">
              <span class="text-2xl mb-2">📄</span>
              <div class="text-sm font-black text-slate-800">+ คลิกเพื่อเพิ่มภาพเอกสาร Consult ประจำวัน</div>
              <div class="text-xs text-slate-500 mt-1">รองรับ JPG / PNG หรือกดปุ่ม "📋 วางรูป" ด้านบนเพื่อวางภาพที่แคปไว้ได้ทันที</div>
              <input id="ftg-conzol-file" type="file" accept="image/*" class="hidden" />
            </label>
          `);

      return `
        <article class="sp-a4-page max-w-[210mm] mx-auto bg-white border border-slate-900 shadow-lg p-5 sm:p-6 text-[#0F172A] flex flex-col" style="font-family:'Sarabun','Prompt',sans-serif;min-height:284mm;box-sizing:border-box;">
          <div class="border border-slate-800 p-4 flex-1 flex flex-col justify-between">
            <div class="flex flex-col items-center justify-center mb-2 shrink-0">
              <img src="Logo/png/Sansiri-logo-en-black.png" alt="SANSIRI" style="height:20px;width:auto;display:block;margin-bottom:4px;" onerror="this.style.display='none'" />
              <div class="text-xs font-bold text-slate-900">โครงการ ${esc(cfg.projectName)}</div>
              <div class="text-[11px] text-slate-700">ประจำวันที่ ${esc(dateFull)}</div>
              <input type="text" data-cfg="conzolTitle" value="${esc(cfg.conzolTitle)}" class="mt-1 w-full max-w-[520px] text-center text-[13px] font-black text-slate-900 border-b border-dashed border-slate-300 outline-none py-0.5 bg-transparent" />
            </div>
            <div class="flex-1 min-h-0 w-full bg-white flex flex-col overflow-hidden">${bodyHtml}</div>
            <div class="mt-2 pt-1 border-t border-slate-200 flex items-center justify-between text-[10px] text-slate-500 font-mono shrink-0">
              <span>${esc(cfg.conzolTitle)}</span>
              <span>หน้า 5 / 5 (เอกสารอนุมัติ Conzol)</span>
            </div>
          </div>
        </article>
      `;
    }

    const TRANSPARENT_PX = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

    // Bulletproof DOM-to-Canvas capture (eliminates Google Fonts CORS + 404 image crashes in local & Vercel!)
    async function captureElementToCanvas(el, pixelRatio = 2) {
      if (!el) throw new Error('Target element not found');
      if (!window.htmlToImage) throw new Error('htmlToImage library not loaded');
      const filterNode = (node) => {
        if (node?.classList?.contains('no-print')) return false;
        if (node?.tagName === 'IMG' && node.complete && node.naturalWidth === 0) return false;
        return true;
      };
      const baseOpts = {
        backgroundColor: '#FFFFFF',
        pixelRatio,
        cacheBust: false,
        skipFonts: true,
        fontEmbedCSS: '',
        imagePlaceholder: TRANSPARENT_PX,
        filter: filterNode,
      };
      try {
        return await window.htmlToImage.toCanvas(el, baseOpts);
      } catch (err1) {
        const dataUrl = await window.htmlToImage.toPng(el, baseOpts);
        return await new Promise((resolve, reject) => {
          const img = new Image();
          img.onload = () => {
            const c = document.createElement('canvas');
            c.width = img.naturalWidth || img.width || 1200;
            c.height = img.naturalHeight || img.height || 1600;
            const ctx = c.getContext('2d');
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, c.width, c.height);
            ctx.drawImage(img, 0, 0);
            resolve(c);
          };
          img.onerror = () => reject(err1);
          img.src = dataUrl;
        });
      }
    }

    async function exportExactPDF(kind) {
      const JsPDFClass = (window.jspdf && window.jspdf.jsPDF) ? window.jspdf.jsPDF : window.jsPDF;
      if (typeof JsPDFClass !== 'function') {
        window.print();
        return;
      }
      if (kind !== 'summary' && activeView !== 'all') {
        activeView = 'all';
        draw();
      }
      getBridge()?.showToast?.('⏳ กำลังสร้างไฟล์ PDF มาตรฐานแสนสิริ...');
      const pages = kind === 'summary'
        ? [root.querySelector('#ftg-summary-capture-card'), root.querySelector('#ftg-summary-table21-card')].filter(Boolean)
        : Array.from(root.querySelectorAll('.sp-a4-page'));
      if (!pages.length) return;

      const pdf = new JsPDFClass({ orientation: 'portrait', unit: 'mm', format: 'a4' });

      try {
        for (let i = 0; i < pages.length; i++) {
          const sheet = pages[i];
          if (i > 0) pdf.addPage('a4', 'portrait');
          const prevZoom = sheet.style.zoom;
          const prevW = sheet.style.width;
          sheet.style.zoom = '1';
          sheet.style.width = '794px';

          const swapped = [];
          sheet.querySelectorAll('input:not([type="checkbox"]):not([type="radio"]):not([type="file"]), textarea').forEach((inp) => {
            const cs = window.getComputedStyle(inp);
            const mirror = document.createElement(inp.tagName === 'TEXTAREA' ? 'div' : 'span');
            mirror.className = (inp.className || '').replace(/\bno-print\b/g, '').trim();
            mirror.style.cssText = inp.style.cssText;
            mirror.style.fontFamily = cs.fontFamily;
            mirror.style.fontSize = cs.fontSize;
            mirror.style.fontWeight = cs.fontWeight;
            mirror.style.color = cs.color;
            mirror.style.textAlign = cs.textAlign;
            mirror.style.whiteSpace = inp.tagName === 'TEXTAREA' ? 'pre-wrap' : 'nowrap';
            mirror.textContent = inp.type === 'date' && inp.value ? formatThaiDateFull(inp.value) : (inp.value || '');
            if (inp.parentNode) {
              inp.parentNode.insertBefore(mirror, inp);
              inp.style.display = 'none';
              swapped.push({ inp, mirror });
            }
          });

          await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
          let canvas = null;
          try {
            canvas = await captureElementToCanvas(sheet, 2.2);
          } finally {
            swapped.forEach(({ inp, mirror }) => {
              inp.style.display = '';
              mirror.remove();
            });
            sheet.style.zoom = prevZoom;
            sheet.style.width = prevW;
          }

          const margin = 3, maxW = 204, maxH = 291;
          const aspect = canvas.width / Math.max(1, canvas.height);
          let drawW = maxW, drawH = drawW / aspect;
          if (drawH > maxH) { drawH = maxH; drawW = drawH * aspect; }
          pdf.addImage(canvas.toDataURL('image/jpeg', 0.94), 'JPEG', (210 - drawW) / 2, margin, drawW, drawH, undefined, 'FAST');
        }

        const fname = kind === 'summary'
          ? `Footing_Summary_PYNN_EKKAMAI12_${cfg.date}.pdf`
          : `Daily Report Footing PYNN EKKAMAI 12 ${cfg.date}.pdf`;
        pdf.save(fname);
        getBridge()?.showToast?.(`✅ ดาวน์โหลด ${fname} เรียบร้อยแล้ว`);
      } catch (err) {
        console.error('PDF export failed:', err);
        getBridge()?.showToast?.('⚠️ สร้างไฟล์ PDF ไม่สำเร็จ กรุณาลองอีกครั้ง');
      }
    }

    function draw() {
      const keepScroll = lastDrawnMode === studioMode && lastDrawnView === activeView;
      const prevScrollTop = keepScroll ? (root.querySelector('.sp-print-scroll')?.scrollTop || 0) : 0;
      const prevToolbarScrollLeft = keepScroll ? (root.querySelector('#ftg-rep-subtoolbar')?.scrollLeft || 0) : 0;
      lastDrawnMode = studioMode;
      lastDrawnView = activeView;
      const s = getStats();
      const dateFull = formatThaiDateFull(s.reportDate || cfg.date);

      if (studioMode === 'summary') {
        const lineText = buildFootingLineMessage(cfg);
        const summaryCardBodyHtml = renderPage2(s, true)
          .replace(/<article class="sp-a4-page[^>]*>/, '<div class="px-4 py-3.5 sm:px-5 sm:py-4 text-[#1D2B45]">')
          .replace(/<\/article>\s*$/, '</div>');
        const table21CardBodyHtml = renderPage2B_All21(s, true)
          .replace(/<article class="sp-a4-page[^>]*>/, '<div class="px-4 py-4 sm:px-5 sm:py-5 text-[#1D2B45]">')
          .replace(/<\/article>\s*$/, '</div>');

        const icoDoc = `<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>`;
        const icoCopy = `<svg class="w-[19px] h-[19px] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>`;
        const icoImg = `<svg class="w-[19px] h-[19px] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="3" rx="2" ry="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/></svg>`;
        const icoDl = `<svg class="w-[19px] h-[19px] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>`;
        const icoCopySm = `<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>`;
        const icoImgSm = `<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="3" rx="2" ry="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/></svg>`;
        const icoDlSm = `<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>`;
        const icoChev = `<svg class="w-3.5 h-3.5 shrink-0 opacity-70" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>`;
        const icoClose = `<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>`;
        const icoMsg = `<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/></svg>`;
        const icoGrid = `<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="3" rx="2"/><path d="M3 9h18"/><path d="M9 21V9"/></svg>`;

        root.innerHTML = `
          <!-- Full-Height Luxury Apple / Swiss Ribbon Shell (Identical proportions to footing.html) -->
          <div class="no-print ribbon-shell shrink-0">
            <!-- Top Strip: Title + Document Mode Switcher + Close -->
            <div class="ribbon-tab-strip">
              <div class="flex items-center gap-2.5 min-w-0">
                <div class="w-7 h-7 rounded-lg bg-[#1D1D1F] text-white flex items-center justify-center shrink-0">
                  ${icoDoc}
                </div>
                <span class="font-display text-[13.5px] font-bold tracking-[-0.02em] text-[#1D1D1F] truncate">รายงานแคปส่ง LINE</span>
                <span class="hidden md:inline-flex items-center px-2.5 py-0.5 rounded-full bg-white border border-[#1D1D1F]/25 text-[11px] font-medium text-[#6E6E73] whitespace-nowrap">
                  ${esc(cfg.projectName)} · ${esc(dateFull)}
                </span>
                <span class="inline-flex items-center px-2.5 py-0.5 rounded-full bg-white border border-[#1D1D1F] text-[11px] font-mono font-bold text-[#1D1D1F] whitespace-nowrap">
                  รวม ${s.totals.overallPct}%
                </span>
              </div>

              <div class="flex items-center gap-2 shrink-0">
                <div class="hidden sm:inline-flex items-center bg-black/[0.04] p-0.5 rounded-full border border-[#1D1D1F]/25">
                  <span class="px-3 py-1 rounded-full bg-[#1D1D1F] text-white font-display text-xs font-semibold">แคปส่ง LINE (2 หน้า)</span>
                  <button id="ftg-switch-daily" type="button" class="px-3 py-1 rounded-full text-[#6E6E73] hover:text-[#1D1D1F] font-display text-xs font-medium cursor-pointer transition-colors">
                    Daily Report (5 หน้า)
                  </button>
                </div>
                <button id="ftg-rep-close" type="button" aria-label="ปิดหน้ารายงาน" title="ปิดหน้ารายงาน" class="w-8 h-8 rounded-full hover:bg-black/[0.06] text-[#1D1D1F] flex items-center justify-center cursor-pointer transition-colors">
                  ${icoClose}
                </button>
              </div>
            </div>

            <!-- Full-Height Ribbon Body with Balanced Groups -->
            <div class="ribbon-body sp-toolbar-scroll">
              <!-- Group 1: รูปแบบสีภาพ -->
              <div class="ribbon-group">
                <div class="ribbon-group-controls">
                  <div class="flex flex-col gap-1 bg-[#F5F5F7] p-1 rounded-xl border border-[#1D1D1F]/20 min-w-[152px]">
                    <button id="ftg-rep-status" type="button" class="sp-mode-pill-btn ${reportViewMode === 'status' ? 'is-active' : 'is-inactive'} w-full">
                      <span class="size-2.5 rounded-full bg-[#0071E3] shrink-0"></span>
                      <span>ขาวใส · สถานะงาน</span>
                    </button>
                    <button id="ftg-rep-skp" type="button" class="sp-mode-pill-btn ${reportViewMode === 'sketchup' ? 'is-active' : 'is-inactive'} w-full">
                      <span class="size-2.5 rounded-full bg-[#D97706] shrink-0"></span>
                      <span>สีวัสดุจริง 3D</span>
                    </button>
                  </div>
                </div>
                <div class="ribbon-group-label">รูปแบบสีภาพ</div>
              </div>

              <!-- Group 2: แชร์ & ส่งออกภาพ -->
              <div class="ribbon-group">
                <div class="ribbon-group-controls">
                  <button id="ftg-copy-menu-btn" type="button" class="ribbon-btn-lg min-w-[96px]" title="คัดลอกภาพลงคลิปบอร์ดเพื่อวางส่ง LINE">
                    <span class="text-[#4F46E5]">${icoCopy}</span>
                    <span class="inline-flex items-center gap-0.5">ก๊อปปี้ภาพ ${icoChev}</span>
                  </button>
                  <button id="ftg-png-menu-btn" type="button" class="ribbon-btn-lg min-w-[96px]" title="บันทึกเป็นไฟล์ภาพ PNG คุณภาพสูง">
                    <span class="text-[#059669]">${icoImg}</span>
                    <span class="inline-flex items-center gap-0.5">ส่งออก PNG ${icoChev}</span>
                  </button>
                </div>
                <div class="ribbon-group-label">ส่งออกภาพ LINE</div>
              </div>

              <!-- Group 3: ส่งออกเอกสาร (Right-anchored) -->
              <div class="ribbon-group ribbon-group-end">
                <div class="ribbon-group-controls">
                  <button id="ftg-sum-dl-pdf" type="button" class="ribbon-btn-lg is-primary min-w-[126px]" title="ดาวน์โหลดไฟล์ PDF ครบ 2 หน้า">
                    ${icoDl}
                    <span>ดาวน์โหลด PDF</span>
                  </button>
                </div>
                <div class="ribbon-group-label">เอกสาร 2 หน้า</div>
              </div>
            </div>
          </div>

          <!-- Floating Dropdowns (Outside .ribbon-body so never clipped!) -->
          <div id="ftg-copy-dropdown" class="no-print hidden fixed w-64 bg-white border border-[#1D1D1F] rounded-2xl shadow-[0_14px_34px_-10px_rgba(0,0,0,0.18)] p-1.5 z-[95] space-y-0.5">
            <div class="text-[10.5px] font-display font-semibold text-[#6E6E73] px-2.5 py-1 border-b border-[#1D1D1F]/15">คัดลอกลงคลิปบอร์ด (Ctrl+V ใน LINE)</div>
            <button type="button" data-copy-page="p1" class="w-full text-left px-2.5 py-2 rounded-xl hover:bg-[#F5F5F7] flex items-center gap-2.5 font-display text-xs font-medium text-[#1D1D1F] cursor-pointer transition-colors">
              <span class="w-7 h-7 rounded-lg bg-[#EFF6FF] text-[#0071E3] border border-[#BFDBFE] flex items-center justify-center shrink-0">${icoImgSm}</span>
              <div class="min-w-0">
                <div class="font-semibold text-[#1D1D1F] truncate">หน้า 1 · แปลน + Progress วันนี้</div>
                <div class="text-[10.5px] text-[#6E6E73] truncate">ผัง Top View + 3D + สรุปฐานทำวันนี้</div>
              </div>
            </button>
            <button type="button" data-copy-page="p2" class="w-full text-left px-2.5 py-2 rounded-xl hover:bg-[#F5F5F7] flex items-center gap-2.5 font-display text-xs font-medium text-[#1D1D1F] cursor-pointer transition-colors">
              <span class="w-7 h-7 rounded-lg bg-[#ECFDF5] text-[#059669] border border-[#A7F3D0] flex items-center justify-center shrink-0">${icoGrid}</span>
              <div class="min-w-0">
                <div class="font-semibold text-[#1D1D1F] truncate">หน้า 2 · ตารางสรุป 21 ฐาน</div>
                <div class="text-[10.5px] text-[#6E6E73] truncate">สถานะครบทุกฐาน F1–F20A</div>
              </div>
            </button>
          </div>

          <div id="ftg-png-dropdown" class="no-print hidden fixed w-64 bg-white border border-[#1D1D1F] rounded-2xl shadow-[0_14px_34px_-10px_rgba(0,0,0,0.18)] p-1.5 z-[95] space-y-0.5">
            <div class="text-[10.5px] font-display font-semibold text-[#6E6E73] px-2.5 py-1 border-b border-[#1D1D1F]/15">บันทึกเป็นไฟล์ภาพคุณภาพสูง</div>
            <button type="button" data-png-page="p1" class="w-full text-left px-2.5 py-2 rounded-xl hover:bg-[#F5F5F7] flex items-center gap-2.5 font-display text-xs font-medium text-[#1D1D1F] cursor-pointer transition-colors">
              <span class="w-7 h-7 rounded-lg bg-[#EFF6FF] text-[#0071E3] border border-[#BFDBFE] flex items-center justify-center shrink-0">${icoImgSm}</span>
              <span class="truncate">โหลด PNG หน้า 1 (แปลน + 3D)</span>
            </button>
            <button type="button" data-png-page="p2" class="w-full text-left px-2.5 py-2 rounded-xl hover:bg-[#F5F5F7] flex items-center gap-2.5 font-display text-xs font-medium text-[#1D1D1F] cursor-pointer transition-colors">
              <span class="w-7 h-7 rounded-lg bg-[#EEF2FF] text-[#4F46E5] border border-[#C7D2FE] flex items-center justify-center shrink-0">${icoGrid}</span>
              <span class="truncate">โหลด PNG หน้า 2 (ตาราง 21 ฐาน)</span>
            </button>
            <div class="border-t border-[#1D1D1F]/15 my-1"></div>
            <button type="button" data-png-page="both" class="w-full text-left px-2.5 py-2 rounded-xl hover:bg-[#ECFDF5] flex items-center gap-2.5 font-display text-xs font-semibold text-[#059669] cursor-pointer transition-colors">
              <span class="w-7 h-7 rounded-lg bg-[#059669] text-white flex items-center justify-center shrink-0">${icoDlSm}</span>
              <span class="truncate">โหลด PNG ครบทั้ง 2 หน้า</span>
            </button>
          </div>

          <div class="flex-1 overflow-y-auto p-4 sm:p-6 bg-[#F5F5F7]">
            <div class="max-w-[1440px] mx-auto grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
              <div class="xl:col-span-8 space-y-5">
                <div id="ftg-summary-capture-card" class="bg-white border border-[#1D1D1F] shadow-[0_2px_12px_rgba(0,0,0,0.06)]">
                  ${summaryCardBodyHtml}
                </div>
                <div id="ftg-summary-table21-card" class="bg-white border border-[#1D1D1F] shadow-[0_2px_12px_rgba(0,0,0,0.06)]">
                  ${table21CardBodyHtml}
                </div>
              </div>
              <aside class="no-print xl:col-span-4 bg-white border border-[#1D1D1F] rounded-2xl shadow-[0_1px_2px_rgba(0,0,0,0.04)] overflow-hidden sticky top-2">
                <div class="px-4 py-3 bg-[#FAFAFC] border-b border-[#1D1D1F] flex items-center justify-between gap-2">
                  <div class="flex items-center gap-2.5 min-w-0">
                    <span class="w-8 h-8 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] text-[#059669] flex items-center justify-center shrink-0">
                      ${icoMsg}
                    </span>
                    <div class="min-w-0">
                      <div class="font-display text-[13px] font-semibold text-[#1D1D1F] truncate">ข้อความรายงานส่ง LINE</div>
                      <div class="text-[11px] text-[#6E6E73] truncate">สรุปตามปริมาณจริง + รายชื่อฐานราก</div>
                    </div>
                  </div>
                  <button id="ftg-copy-line-txt" type="button" class="h-8 px-3.5 rounded-full bg-[#059669] hover:bg-[#047857] text-white font-display text-xs font-semibold shadow-sm cursor-pointer inline-flex items-center gap-1.5 shrink-0 transition-colors">
                    ${icoCopySm}
                    <span>คัดลอก</span>
                  </button>
                </div>
                <div class="p-3.5">
                  <textarea id="ftg-line-ta" rows="32" class="w-full min-h-[560px] border border-[#1D1D1F]/25 focus:border-[#1D1D1F] rounded-xl p-3.5 font-sans text-[13px] leading-relaxed text-[#1D1D1F] bg-[#FAFAFC] outline-none resize-y transition-colors">${esc(lineText)}</textarea>
                </div>
              </aside>
            </div>
          </div>
        `;

        root.querySelector('#ftg-rep-close').onclick = () => root.classList.add('hidden');
        root.querySelector('#ftg-switch-daily').onclick = () => { studioMode = 'daily'; draw(); };
        root.querySelector('#ftg-rep-status').onclick = () => { refreshMultiViews('status'); draw(); };
        root.querySelector('#ftg-rep-skp').onclick = () => { refreshMultiViews('sketchup'); draw(); };
        root.querySelector('#ftg-sum-dl-pdf').onclick = () => exportExactPDF('summary');
        root.querySelector('#ftg-copy-line-txt').onclick = async () => {
          const txt = root.querySelector('#ftg-line-ta')?.value || lineText;
          await navigator.clipboard.writeText(txt);
          getBridge()?.showToast?.('📋 คัดลอกข้อความรายงานส่ง LINE แล้ว');
        };

        const renderCardBlobById = async (selector) => {
          const card = root.querySelector(selector);
          const canvas = await captureElementToCanvas(card, 2);
          return new Promise((resolve, reject) => {
            canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob failed'))), 'image/png', 1.0);
          });
        };

        const triggerDownloadBlob = (blob, filename) => {
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = filename;
          a.style.display = 'none';
          document.body.appendChild(a);
          a.click();
          setTimeout(() => {
            a.remove();
            URL.revokeObjectURL(url);
          }, 1500);
        };

        const copyDrop = root.querySelector('#ftg-copy-dropdown');
        const pngDrop  = root.querySelector('#ftg-png-dropdown');
        const positionFixedDrop = (btnEl, dropEl) => {
          if (!btnEl || !dropEl) return;
          const r = btnEl.getBoundingClientRect();
          const dropW = 256;
          const left = Math.max(8, Math.min(r.left, window.innerWidth - dropW - 8));
          dropEl.style.top = `${Math.round(r.bottom + 8)}px`;
          dropEl.style.left = `${Math.round(left)}px`;
        };
        const copyMenuBtn = root.querySelector('#ftg-copy-menu-btn');
        const pngMenuBtn  = root.querySelector('#ftg-png-menu-btn');
        copyMenuBtn.onclick = (e) => {
          e.stopPropagation();
          pngDrop?.classList.add('hidden');
          if (copyDrop) {
            positionFixedDrop(copyMenuBtn, copyDrop);
            copyDrop.classList.toggle('hidden');
          }
        };
        pngMenuBtn.onclick = (e) => {
          e.stopPropagation();
          copyDrop?.classList.add('hidden');
          if (pngDrop) {
            positionFixedDrop(pngMenuBtn, pngDrop);
            pngDrop.classList.toggle('hidden');
          }
        };
        root.addEventListener('click', () => {
          copyDrop?.classList.add('hidden');
          pngDrop?.classList.add('hidden');
        });

        root.querySelectorAll('[data-copy-page]').forEach((btn) => {
          btn.onclick = async (e) => {
            e.stopPropagation();
            copyDrop?.classList.add('hidden');
            const isP2 = btn.dataset.copyPage === 'p2';
            const sel = isP2 ? '#ftg-summary-table21-card' : '#ftg-summary-capture-card';
            const fname = isP2 ? `PYNN12_Footing_Table21_${cfg.date}.png` : `PYNN12_Footing_Progress_${cfg.date}.png`;
            getBridge()?.showToast?.(`⏳ กำลังก๊อปปี้ภาพ${isP2 ? 'หน้า 2 (ตาราง 21 ฐาน)' : 'หน้า 1'}...`);
            try {
              const blob = await renderCardBlobById(sel);
              try {
                await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
                getBridge()?.showToast?.(`✅ ก๊อปปี้ภาพ${isP2 ? 'หน้า 2' : 'หน้า 1'} ลงคลิปบอร์ดแล้ว! กด Ctrl+V ลง LINE ได้เลย`);
              } catch (_) {
                triggerDownloadBlob(blob, fname);
                getBridge()?.showToast?.('✅ บันทึกภาพ PNG ให้แทนแล้ว (เบราว์เซอร์จำกัดคลิปบอร์ด)');
              }
            } catch (err) {
              console.error('Copy PNG failed:', err);
              getBridge()?.showToast?.('⚠️ สร้างภาพไม่สำเร็จ กรุณาลองกดอีกครั้ง');
            }
          };
        });

        root.querySelectorAll('[data-png-page]').forEach((btn) => {
          btn.onclick = async (e) => {
            e.stopPropagation();
            pngDrop?.classList.add('hidden');
            const mode = btn.dataset.pngPage;
            getBridge()?.showToast?.('⏳ กำลังสร้างไฟล์ภาพ PNG...');
            try {
              if (mode === 'p1' || mode === 'both') {
                const b1 = await renderCardBlobById('#ftg-summary-capture-card');
                triggerDownloadBlob(b1, `PYNN12_Footing_Progress_P1_${cfg.date}.png`);
              }
              if (mode === 'p2' || mode === 'both') {
                if (mode === 'both') await new Promise((r) => setTimeout(r, 350));
                const b2 = await renderCardBlobById('#ftg-summary-table21-card');
                triggerDownloadBlob(b2, `PYNN12_Footing_Table21_P2_${cfg.date}.png`);
              }
              getBridge()?.showToast?.(mode === 'both' ? '✅ ดาวน์โหลดภาพ PNG ครบทั้ง 2 หน้าแล้ว' : '✅ ดาวน์โหลดภาพ PNG เรียบร้อยแล้ว');
            } catch (err) {
              console.error('Download PNG failed:', err);
              getBridge()?.showToast?.('⚠️ ดาวน์โหลดภาพ PNG ไม่สำเร็จ กรุณาลองอีกครั้ง');
            }
          };
        });
        return;
      }

      // DAILY 5-PAGE MODE — Full-Height Apple / Swiss Ribbon (Matches footing.html!)
      const tabBtn = (id, label) => `
        <button data-ftg-view="${id}" type="button" class="ribbon-tab-btn ${activeView === id ? 'is-active' : ''}">${label}</button>
      `;

      const icoDoc2 = `<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"/><polyline points="14 2 14 8 20 8"/></svg>`;
      const icoRefresh = `<svg class="w-[19px] h-[19px] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg>`;
      const icoUsers = `<svg class="w-[19px] h-[19px] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>`;
      const icoPhotoAdd = `<svg class="w-[19px] h-[19px] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="3" rx="2" ry="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/></svg>`;
      const icoCam3d = `<svg class="w-[19px] h-[19px] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/></svg>`;
      const icoTrash = `<svg class="w-[18px] h-[18px] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg>`;
      const icoCopy2 = `<svg class="w-[19px] h-[19px] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>`;
      const icoDl2 = `<svg class="w-[19px] h-[19px] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>`;
      const icoPrint = `<svg class="w-[19px] h-[19px] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect width="12" height="8" x="6" y="14"/></svg>`;
      const icoClose2 = `<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>`;

      const pagesHtml =
        activeView === 'p1' ? renderPage1(s)
        : activeView === 'p2' ? renderPage2(s)
        : activeView === 'p2b' ? renderPage2B_All21(s)
        : activeView === 'p3' ? renderPage3()
        : activeView === 'p4' ? renderPage4()
        : `${renderPage1(s)}<div class="h-5 no-print"></div>${renderPage2(s)}<div class="h-5 no-print"></div>${renderPage2B_All21(s)}<div class="h-5 no-print"></div>${renderPage3()}<div class="h-5 no-print"></div>${renderPage4()}`;

      root.innerHTML = `
        <!-- Full-Height Luxury Apple / Swiss Ribbon Shell (Identical proportions to footing.html!) -->
        <div class="no-print ribbon-shell shrink-0">
          <!-- Top Strip: Title + Ribbon Page Tabs + Mode Switcher + Close -->
          <div class="ribbon-tab-strip">
            <div class="flex items-center gap-2 min-w-0 h-full overflow-x-auto sp-toolbar-scroll">
              <div class="flex items-center gap-2 pr-3 border-r border-[#1D1D1F]/25 shrink-0">
                <div class="w-7 h-7 rounded-lg bg-[#1D1D1F] text-white flex items-center justify-center shrink-0">
                  ${icoDoc2}
                </div>
                <span class="hidden md:inline font-display text-[13px] font-bold tracking-[-0.02em] text-[#1D1D1F] whitespace-nowrap">Daily Report (5 หน้า)</span>
              </div>

              <div class="flex items-end gap-1 h-full pt-2 shrink-0">
                ${tabBtn('all', 'ทั้งหมด (5 หน้า)')}
                ${tabBtn('p1', '1. ประจำวัน')}
                ${tabBtn('p2', '2. แปลน+3D')}
                ${tabBtn('p2b', '3. ตาราง 21 ฐาน')}
                ${tabBtn('p3', '4. ภาพถ่าย')}
                ${tabBtn('p4', '5. Consult')}
              </div>
            </div>

            <div class="flex items-center gap-2 shrink-0">
              <div class="hidden sm:inline-flex items-center bg-black/[0.04] p-0.5 rounded-full border border-[#1D1D1F]/25">
                <button id="ftg-rep-summary-mode" type="button" class="px-3 py-1 rounded-full text-[#6E6E73] hover:text-[#1D1D1F] font-display text-xs font-medium cursor-pointer whitespace-nowrap transition-colors">
                  แคปส่ง LINE (2 หน้า)
                </button>
                <span class="px-3 py-1 rounded-full bg-[#1D1D1F] text-white font-display text-xs font-semibold whitespace-nowrap">Daily Report (5 หน้า)</span>
              </div>
              <button id="ftg-rep-close" type="button" aria-label="ปิดหน้ารายงาน" title="ปิดหน้ารายงาน" class="w-8 h-8 rounded-full hover:bg-black/[0.06] text-[#1D1D1F] flex items-center justify-center cursor-pointer shrink-0 transition-colors">
                ${icoClose2}
              </button>
            </div>
          </div>

          <!-- Full-Height Unified Ribbon Body (All Page 1/4/5 & Export Tools in Balanced Groups — Zero Cramped 3rd Row!) -->
          <div id="ftg-rep-subtoolbar" class="ribbon-body sp-toolbar-scroll">
            <!-- Group 1: การแสดงผล & 3D -->
            <div class="ribbon-group">
              <div class="ribbon-group-controls">
                <div class="flex flex-col gap-1 bg-[#F5F5F7] p-1 rounded-xl border border-[#1D1D1F]/20 min-w-[136px]">
                  <button id="ftg-rep-status" type="button" class="sp-mode-pill-btn ${reportViewMode === 'status' ? 'is-active' : 'is-inactive'} w-full">
                    <span class="size-2.5 rounded-full bg-[#0071E3] shrink-0"></span>
                    <span>ขาวใส · สถานะ</span>
                  </button>
                  <button id="ftg-rep-skp" type="button" class="sp-mode-pill-btn ${reportViewMode === 'sketchup' ? 'is-active' : 'is-inactive'} w-full">
                    <span class="size-2.5 rounded-full bg-[#D97706] shrink-0"></span>
                    <span>สี SketchUp</span>
                  </button>
                </div>
                <button id="ftg-rep-recapture" type="button" class="ribbon-btn-lg min-w-[82px]" title="อัปเดตภาพ 3D ล่าสุดลงรายงาน">
                  <span class="text-[#0071E3]">${icoRefresh}</span>
                  <span>อัปเดต 3D</span>
                </button>
              </div>
              <div class="ribbon-group-label">การแสดงผล 3D</div>
            </div>

            <!-- Group 2: หน้า 1 · ข้อมูลหน้างาน -->
            <div class="ribbon-group">
              <div class="ribbon-group-controls">
                <button id="ftg-p1-manage-res" type="button" class="ribbon-btn-lg min-w-[92px]" title="จัดการจำนวนคน / เครื่องจักร / วัสดุ on-site หน้า 1">
                  <span class="text-[#D97706]">${icoUsers}</span>
                  <span>คน / เครื่องจักร</span>
                </button>
              </div>
              <div class="ribbon-group-label">หน้า 1 · หน้างาน</div>
            </div>

            <!-- Group 3: หน้า 4 · ภาพถ่าย -->
            <div class="ribbon-group">
              <div class="ribbon-group-controls">
                <label class="ribbon-btn-lg min-w-[82px]" title="เพิ่มรูปถ่ายหน้างานลงหน้า 4">
                  <span class="text-[#4F46E5]">${icoPhotoAdd}</span>
                  <span>เพิ่มรูปถ่าย</span>
                  <input id="ftg-photo-bulk" type="file" accept="image/*" multiple class="hidden" />
                </label>
                <button id="ftg-cap-3d-p1" type="button" class="ribbon-btn-lg min-w-[82px]" title="ดึงภาพ 3D ปัจจุบันใส่ช่องที่ 1 หน้า 4">
                  <span class="text-[#0071E3]">${icoCam3d}</span>
                  <span>ดึงภาพ 3D</span>
                </button>
                ${photos.some((p) => p.dataUrl) ? `
                  <button id="ftg-photo-clear-all" type="button" class="ribbon-btn-lg min-w-[70px] hover:border-rose-400" title="ล้างรูปถ่ายทั้งหมดหน้า 4">
                    <span class="text-[#DC2626]">${icoTrash}</span>
                    <span class="text-[#DC2626]">ล้างรูป</span>
                  </button>
                ` : ''}
              </div>
              <div class="ribbon-group-label">หน้า 4 · ภาพถ่าย</div>
            </div>

            <!-- Group 4: หน้า 5 · Consult / Conzol -->
            <div class="ribbon-group">
              <div class="ribbon-group-controls">
                <div class="flex flex-col gap-1 bg-[#F5F5F7] p-1 rounded-xl border border-[#1D1D1F]/20 min-w-[118px]">
                  <button id="ftg-cz-mode-table" type="button" class="sp-mode-pill-btn ${cfg.conzolMode !== 'image' ? 'is-active' : 'is-inactive'} w-full">
                    <span>ตาราง Conzol</span>
                  </button>
                  <button id="ftg-cz-mode-image" type="button" class="sp-mode-pill-btn ${cfg.conzolMode === 'image' ? 'is-active' : 'is-inactive'} w-full">
                    <span>รูปภาพ</span>
                  </button>
                </div>

                ${cfg.conzolMode === 'image' ? `
                  <div class="grid grid-cols-2 gap-1 bg-[#F5F5F7] p-1 rounded-xl border border-[#1D1D1F]/20">
                    <label class="ribbon-btn-sm bg-white border border-[#1D1D1F]/25 hover:border-[#1D1D1F] justify-center">
                      <span class="w-2 h-2 rounded-full bg-[#0071E3] shrink-0"></span>
                      <span>${cfg.conzolImageUrl ? 'เปลี่ยนรูป' : 'อัปโหลดรูป'}</span>
                      <input id="ftg-conzol-file-top" type="file" accept="image/*" class="hidden" />
                    </label>
                    <button id="ftg-conzol-paste-img" type="button" class="ribbon-btn-sm bg-white border border-[#1D1D1F]/25 hover:border-[#1D1D1F] justify-center">
                      <span class="w-2 h-2 rounded-full bg-[#059669] shrink-0"></span>
                      <span>วางรูป</span>
                    </button>
                    <button id="ftg-conzol-rotate-top" type="button" class="ribbon-btn-sm bg-white border border-[#1D1D1F]/25 hover:border-[#1D1D1F] justify-center">
                      <span>หมุน 90°</span>
                    </button>
                    ${cfg.conzolImageUrl ? `
                      <button id="ftg-conzol-del-top" type="button" class="ribbon-btn-sm bg-white border border-rose-300 text-[#DC2626] hover:bg-rose-50 justify-center">
                        <span>ลบรูป</span>
                      </button>
                    ` : '<span></span>'}
                  </div>
                ` : `
                  <div class="grid grid-cols-2 gap-1 bg-[#F5F5F7] p-1 rounded-xl border border-[#1D1D1F]/20">
                    <button id="ftg-cz-add-row" type="button" class="ribbon-btn-sm bg-white border border-[#1D1D1F]/25 hover:border-[#1D1D1F] justify-center">+ เพิ่มแถว</button>
                    <button id="ftg-cz-add-group" type="button" class="ribbon-btn-sm bg-white border border-[#1D1D1F]/25 hover:border-[#1D1D1F] justify-center">+ เพิ่มหมวด</button>
                    <button id="ftg-cz-paste-excel" type="button" class="ribbon-btn-sm bg-white border border-[#1D1D1F]/25 hover:border-[#1D1D1F] justify-center">
                      <span class="w-2 h-2 rounded-full bg-[#059669] shrink-0"></span>
                      <span>วาง Excel</span>
                    </button>
                    <button id="ftg-cz-sync-supabase" type="button" class="ribbon-btn-sm bg-white border border-[#1D1D1F]/25 hover:border-[#1D1D1F] justify-center">
                      <span class="w-2 h-2 rounded-full bg-[#0071E3] shrink-0"></span>
                      <span>ซิงค์ Cloud</span>
                    </button>
                  </div>
                `}
              </div>
              <div class="ribbon-group-label">หน้า 5 · Consult</div>
            </div>

            <!-- Group 5: พิมพ์ & ส่งออก (Right-anchored) -->
            <div class="ribbon-group ribbon-group-end">
              <div class="ribbon-group-controls">
                <button id="ftg-rep-copy-line" type="button" class="ribbon-btn-lg min-w-[82px]" title="คัดลอกข้อความรายงานส่ง LINE">
                  <span class="text-[#059669]">${icoCopy2}</span>
                  <span>ข้อความ LINE</span>
                </button>
                <button id="ftg-rep-print" type="button" class="ribbon-btn-lg min-w-[68px]" title="สั่งพิมพ์เอกสาร 5 หน้า">
                  <span class="text-[#1D1D1F]">${icoPrint}</span>
                  <span>พิมพ์</span>
                </button>
                <button id="ftg-rep-dl-pdf" type="button" class="ribbon-btn-lg is-primary min-w-[108px]" title="ดาวน์โหลดไฟล์ PDF ครบ 5 หน้า">
                  ${icoDl2}
                  <span>โหลด PDF</span>
                </button>
              </div>
              <div class="ribbon-group-label">ส่งออกรายงาน</div>
            </div>
          </div>
        </div>

        <!-- Page 1 Resource Manager Modal -->
        <div id="ftg-p1-resource-modal" class="no-print ${showResourceModal ? '' : 'hidden'} fixed inset-0 z-[95] bg-slate-900/60 flex items-center justify-center p-3 sm:p-4">
          <div class="bg-white border-2 border-slate-900 rounded-xl shadow-2xl max-w-2xl w-full max-h-[88vh] flex flex-col overflow-hidden">
            <div class="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2 bg-slate-50 shrink-0">
              <div>
                <div class="font-display text-sm font-black text-slate-900">👥 จัดการรายการหน้า 1 — เจ้าหน้าที่ / ช่าง / เครื่องจักร / วัสดุ on-site</div>
                <div class="text-[11px] text-slate-600">เพิ่ม ลบ หรือแก้ไขจำนวนได้ทันที (ไม่แสดงปุ่มรกบนหน้ากระดาษรายงาน)</div>
              </div>
              <button id="ftg-p1-res-close" type="button" class="w-7 h-7 rounded border border-slate-900 bg-white font-black text-xs cursor-pointer hover:bg-rose-50 shrink-0">✕</button>
            </div>
            <div class="px-4 pt-2.5 pb-2 border-b border-slate-200 flex items-center gap-1.5 overflow-x-auto flex-nowrap bg-white shrink-0">
              ${[
                { id: 'mgmt', label: '1. เจ้าหน้าที่บริหาร', count: cfg.manpower.mgmt.length },
                { id: 'workers', label: '2. ช่าง / คนงาน', count: cfg.manpower.workers.length },
                { id: 'machinery', label: '3. เครื่องจักร / รถ', count: cfg.manpower.machinery.length },
                { id: 'materials', label: '4. วัสดุ on-site', count: cfg.materials.length },
              ].map((t) => `
                <button type="button" data-ftg-res-tab="${t.id}" class="px-2.5 py-1 rounded-lg text-[11px] font-extrabold border cursor-pointer whitespace-nowrap ${
                  activeResourceTab === t.id ? 'bg-slate-900 text-white border-slate-900' : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100'
                }">${t.label} <span class="font-mono opacity-80">(${t.count})</span></button>
              `).join('')}
            </div>
            <div id="ftg-p1-res-list" class="flex-1 overflow-y-auto p-3 sm:p-4 space-y-2 bg-white"></div>
            <div class="px-4 py-2.5 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-2 shrink-0">
              <button id="ftg-p1-res-add" type="button" class="px-3 py-1.5 rounded-lg border-2 border-slate-900 bg-emerald-50 hover:bg-emerald-100 text-emerald-950 text-xs font-extrabold cursor-pointer">+ เพิ่มรายการใหม่</button>
              <button id="ftg-p1-res-done" type="button" class="px-4 py-1.5 rounded-lg border-2 border-slate-900 bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold cursor-pointer">✓ เสร็จสิ้น</button>
            </div>
          </div>
        </div>

        <!-- Excel Paste Modal (2 Categories: MATERIAL & SHOP DRAWING) -->
        <div id="ftg-cz-excel-modal" class="no-print hidden fixed inset-0 z-[95] bg-slate-900/60 flex items-center justify-center p-3 sm:p-4">
          <div class="bg-white border-2 border-slate-900 rounded-xl shadow-2xl max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden">
            <div class="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2 bg-slate-50 shrink-0">
              <div>
                <div class="font-display text-sm font-black text-slate-900">📊 วางข้อมูลตาราง Conzol จาก Excel (แยก 2 หมวด)</div>
                <div class="text-[11px] text-slate-600">รองรับคอลัมน์ <span class="font-mono font-bold">ลำดับ | ID | รายการ | STATUS | หมายเหตุ</span> (หรือก๊อป 4 คอลัมน์ไม่รวมลำดับก็ได้)</div>
              </div>
              <button id="ftg-cz-excel-close" type="button" class="w-7 h-7 rounded border border-slate-900 bg-white font-black text-xs cursor-pointer hover:bg-rose-50 shrink-0">✕</button>
            </div>
            <div class="flex-1 overflow-y-auto p-4 space-y-3 bg-white">
              <div class="border-2 border-slate-300 focus-within:border-slate-900 rounded-xl overflow-hidden bg-slate-50/50">
                <div class="px-3 py-1.5 bg-[#1f4e78] text-white flex items-center justify-between text-xs font-extrabold">
                  <span>📦 หมวดที่ 1 : MATERIAL</span>
                  <button id="ftg-cz-excel-clear" type="button" class="text-[10.5px] underline cursor-pointer">ล้างช่อง</button>
                </div>
                <textarea id="ftg-cz-excel-mat" rows="5" placeholder="วางข้อมูลหมวด MATERIAL จาก Excel ที่นี่ (กด Ctrl+V)..." class="w-full p-2.5 font-mono text-xs bg-white outline-none resize-y block"></textarea>
              </div>
              <div class="border-2 border-slate-300 focus-within:border-slate-900 rounded-xl overflow-hidden bg-slate-50/50">
                <div class="px-3 py-1.5 bg-[#334155] text-white flex items-center justify-between text-xs font-extrabold">
                  <span>📐 หมวดที่ 2 : SHOP DRAWING</span>
                </div>
                <textarea id="ftg-cz-excel-shop" rows="5" placeholder="วางข้อมูลหมวด SHOP DRAWING จาก Excel ที่นี่ (กด Ctrl+V)..." class="w-full p-2.5 font-mono text-xs bg-white outline-none resize-y block"></textarea>
              </div>
            </div>
            <div class="px-4 py-2.5 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 shrink-0">
              <span class="text-[11px] text-slate-500">วางแค่หมวดเดียวหรือวางพร้อมกันทั้ง 2 หมวดก็ได้</span>
              <div class="flex items-center gap-2">
                <button id="ftg-cz-excel-append" type="button" class="px-3 py-1.5 rounded-lg border-2 border-slate-900 bg-amber-50 hover:bg-amber-100 text-xs font-bold cursor-pointer">+ เพิ่มเข้าหมวดเดิม</button>
                <button id="ftg-cz-excel-replace" type="button" class="px-3.5 py-1.5 rounded-lg border-2 border-slate-900 bg-[#1f4e78] text-white hover:bg-slate-800 text-xs font-bold cursor-pointer">แทนที่ตารางทั้งหมด</button>
              </div>
            </div>
          </div>
        </div>

        <div class="sp-print-scroll flex-1 overflow-y-auto p-4 sm:p-6 bg-[#475569]">
          ${pagesHtml}
        </div>
      `;

      root.querySelector('#ftg-rep-close').onclick = () => root.classList.add('hidden');
      root.querySelector('#ftg-rep-dl-pdf').onclick = () => exportExactPDF('daily');
      root.querySelector('#ftg-rep-print').onclick = () => window.print();
      root.querySelector('#ftg-rep-summary-mode').onclick = () => { studioMode = 'summary'; draw(); };
      root.querySelector('#ftg-rep-status').onclick = () => { refreshMultiViews('status'); draw(); };
      root.querySelector('#ftg-rep-skp').onclick = () => { refreshMultiViews('sketchup'); draw(); };
      root.querySelector('#ftg-rep-recapture').onclick = () => { refreshMultiViews(reportViewMode); draw(); getBridge()?.showToast?.('🔄 อัปเดตภาพ 3D ล่าสุดแล้ว'); };
      root.querySelector('#ftg-rep-copy-line').onclick = async () => {
        await navigator.clipboard.writeText(buildFootingLineMessage(cfg));
        getBridge()?.showToast?.('📋 คัดลอกข้อความรายงานส่ง LINE แล้ว');
      };
      root.querySelectorAll('[data-ftg-view]').forEach((b) => { b.onclick = () => { activeView = b.dataset.ftgView; draw(); }; });

      // Resource Manager Modal Logic
      const renderResourceModalList = () => {
        const listEl = root.querySelector('#ftg-p1-res-list');
        if (!listEl) return;
        const arr = activeResourceTab === 'materials' ? cfg.materials : cfg.manpower[activeResourceTab];
        const hasUnit = activeResourceTab === 'machinery' || activeResourceTab === 'materials';
        const defUnit = activeResourceTab === 'materials' ? 'ม³' : 'คัน';
        listEl.innerHTML = arr.map((it, i) => `
          <div class="flex items-center gap-2 p-2 rounded-lg border border-slate-300 bg-slate-50">
            <span class="font-mono text-xs font-bold text-slate-500 w-6">${i + 1}.</span>
            <input type="text" data-rm-lbl="${i}" value="${esc(it.label || '')}" placeholder="ชื่อรายการ..." class="flex-1 px-2 py-1 rounded border border-slate-300 bg-white text-xs font-semibold outline-none" />
            <input type="number" step="${activeResourceTab === 'materials' ? '0.1' : '1'}" min="0" data-rm-cnt="${i}" value="${it.count ?? 0}" class="w-16 px-2 py-1 rounded border border-slate-300 bg-white text-right font-mono text-xs font-bold outline-none" />
            ${hasUnit ? `<input type="text" data-rm-unit="${i}" value="${esc(it.unit || defUnit)}" class="w-14 px-1.5 py-1 rounded border border-slate-300 bg-white text-center text-xs outline-none" />` : `<span class="text-xs text-slate-500 w-8">คน</span>`}
            <button type="button" data-rm-del="${i}" class="px-2 py-1 rounded border border-rose-300 bg-rose-50 text-rose-600 text-xs font-black cursor-pointer">ลบ</button>
          </div>
        `).join('');
        listEl.querySelectorAll('[data-rm-lbl]').forEach((inp) => {
          inp.oninput = (e) => { arr[parseInt(inp.dataset.rmLbl, 10)].label = e.target.value; saveCfg(cfg); };
        });
        listEl.querySelectorAll('[data-rm-cnt]').forEach((inp) => {
          inp.oninput = (e) => {
            arr[parseInt(inp.dataset.rmCnt, 10)].count = activeResourceTab === 'materials' ? (parseFloat(e.target.value) || 0) : (parseInt(e.target.value, 10) || 0);
            saveCfg(cfg);
          };
        });
        listEl.querySelectorAll('[data-rm-unit]').forEach((inp) => {
          inp.oninput = (e) => { arr[parseInt(inp.dataset.rmUnit, 10)].unit = e.target.value; saveCfg(cfg); };
        });
        listEl.querySelectorAll('[data-rm-del]').forEach((btn) => {
          btn.onclick = () => { arr.splice(parseInt(btn.dataset.rmDel, 10), 1); saveCfg(cfg); renderResourceModalList(); };
        });
      };
      if (showResourceModal) renderResourceModalList();
      root.querySelector('#ftg-p1-manage-res').onclick = () => { showResourceModal = true; draw(); };
      root.querySelector('#ftg-p1-res-close').onclick = () => { showResourceModal = false; draw(); };
      root.querySelector('#ftg-p1-res-done').onclick = () => { showResourceModal = false; draw(); };
      root.querySelectorAll('[data-ftg-res-tab]').forEach((b) => {
        b.onclick = () => { activeResourceTab = b.dataset.ftgResTab; draw(); };
      });
      root.querySelector('#ftg-p1-res-add').onclick = () => {
        const arr = activeResourceTab === 'materials' ? cfg.materials : cfg.manpower[activeResourceTab];
        if (activeResourceTab === 'machinery') arr.push({ label: 'เครื่องจักรใหม่', count: 1, unit: 'คัน' });
        else if (activeResourceTab === 'materials') arr.push({ label: 'วัสดุใหม่', count: 1, unit: 'ชุด' });
        else arr.push({ label: 'รายการใหม่', count: 1 });
        saveCfg(cfg);
        renderResourceModalList();
      };

      root.querySelectorAll('[data-cfg]').forEach((el) => {
        const k = el.dataset.cfg;
        el.oninput = (e) => {
          cfg[k] = e.target.value;
          saveCfg(cfg, k === 'conzolTitle' ? { conzol: true } : {});
        };
        if (k === 'date') {
          el.onchange = (e) => {
            cfg.date = e.target.value || todayIso();
            const mainInp = document.getElementById('inp-ftg-report-date');
            if (mainInp && mainInp.value !== cfg.date) {
              mainInp.value = cfg.date;
              mainInp.dispatchEvent(new Event('change'));
            }
            saveCfg(cfg);
            refreshMultiViews(reportViewMode);
            draw();
          };
        }
      });
      root.querySelectorAll('[data-permit]').forEach((cb) => { cb.onchange = () => { cfg.workPermit = cb.dataset.permit; saveCfg(cfg); draw(); }; });
      root.querySelectorAll('[data-impact]').forEach((cb) => { cb.onchange = () => { cfg.weatherImpact = cb.dataset.impact; saveCfg(cfg); draw(); }; });
      root.querySelectorAll('[data-weather-hour]').forEach((sl) => {
        sl.onclick = () => {
          const h = parseInt(sl.dataset.weatherHour, 10);
          const cur = cfg.weatherHours[h] || 'none';
          cfg.weatherHours[h] = WEATHER_CYCLE[(WEATHER_CYCLE.indexOf(cur) + 1) % WEATHER_CYCLE.length];
          saveCfg(cfg);
          draw();
        };
      });
      root.querySelectorAll('[data-mp]').forEach((el) => {
        const [grp, idxStr, field] = el.dataset.mp.split(':');
        const idx = parseInt(idxStr, 10);
        el.oninput = (e) => {
          cfg.manpower[grp][idx][field] = field === 'count' ? (parseInt(e.target.value, 10) || 0) : e.target.value;
          saveCfg(cfg);
        };
        if (field === 'count') el.onchange = () => draw();
      });
      root.querySelectorAll('[data-mat]').forEach((el) => {
        const [idxStr, field] = el.dataset.mat.split(':');
        const idx = parseInt(idxStr, 10);
        el.oninput = (e) => {
          cfg.materials[idx][field] = field === 'count' ? (parseFloat(e.target.value) || 0) : e.target.value;
          saveCfg(cfg);
        };
      });
      root.querySelectorAll('[data-sig]').forEach((inp) => {
        inp.onchange = (e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          const r = new FileReader();
          r.onload = () => {
            if (inp.dataset.sig === 'author') cfg.authorSignatureImg = r.result;
            else cfg.reviewerSignatureImg = r.result;
            saveCfg(cfg);
            draw();
          };
          r.readAsDataURL(file);
        };
      });
      root.querySelectorAll('[data-sig-clear]').forEach((b) => {
        b.onclick = () => {
          if (b.dataset.sigClear === 'author') cfg.authorSignatureImg = '';
          else cfg.reviewerSignatureImg = '';
          saveCfg(cfg);
          draw();
        };
      });

      // Photos
      const loadPhotos = (files, startIdx = 0) => {
        const arr = Array.from(files || []).filter((f) => f.type.startsWith('image/'));
        let rem = Math.min(arr.length, photos.length - startIdx);
        arr.slice(0, rem).forEach((f, i) => {
          const r = new FileReader();
          r.onload = () => {
            photos[startIdx + i].dataUrl = r.result;
            if (--rem <= 0) draw();
          };
          r.readAsDataURL(f);
        });
      };
      const bulk = root.querySelector('#ftg-photo-bulk');
      if (bulk) bulk.onchange = (e) => loadPhotos(e.target.files, 0);
      const cap1 = root.querySelector('#ftg-cap-3d-p1');
      if (cap1) {
        cap1.onclick = () => {
          const url = getBridge()?.capture3DSnapshot?.();
          if (url) { photos[0].dataUrl = url; draw(); getBridge()?.showToast?.('📸 ดึงภาพโมเดล 3D ใส่ช่องที่ 1 แล้ว'); }
        };
      }
      const clearAllPh = root.querySelector('#ftg-photo-clear-all');
      if (clearAllPh) clearAllPh.onclick = () => { photos.forEach((p) => { p.dataUrl = ''; }); draw(); };
      photos.forEach((slot, idx) => {
        const fi = root.querySelector(`#ftg-photo-file-${slot.id}`);
        if (fi) fi.onchange = (e) => loadPhotos(e.target.files, idx);
        const dl = root.querySelector(`#ftg-photo-del-${slot.id}`);
        if (dl) dl.onclick = () => { slot.dataUrl = ''; draw(); };
        const cp = root.querySelector(`#ftg-photo-cap-${slot.id}`);
        if (cp) cp.oninput = (e) => { slot.caption = e.target.value; };
      });

      // Conzol Mode, Image, Groups & Excel Paste
      root.querySelector('#ftg-cz-mode-table').onclick = () => { cfg.conzolMode = 'table'; saveCfg(cfg, { conzol: true }); draw(); };
      root.querySelector('#ftg-cz-mode-image').onclick = () => { cfg.conzolMode = 'image'; saveCfg(cfg, { conzol: true }); draw(); };
      const applyConzolFile = (f) => {
        if (!f) return;
        const r = new FileReader();
        r.onload = () => {
          cfg.conzolImageUrl = r.result;
          cfg.conzolMode = 'image';
          saveCfg(cfg, { conzol: true, immediate: true, showToast: true, toastMsg: '🖼️ อัปเดตรูปเอกสาร Consult และซิงค์แล้ว' });
          draw();
        };
        r.readAsDataURL(f);
      };
      const czFile = root.querySelector('#ftg-conzol-file');
      if (czFile) czFile.onchange = (e) => applyConzolFile(e.target.files?.[0]);
      const czFileTop = root.querySelector('#ftg-conzol-file-top');
      if (czFileTop) czFileTop.onchange = (e) => applyConzolFile(e.target.files?.[0]);
      const czPasteImg = root.querySelector('#ftg-conzol-paste-img');
      if (czPasteImg) {
        czPasteImg.onclick = async () => {
          try {
            const items = await navigator.clipboard.read();
            for (const item of items) {
              const imgType = item.types.find((tp) => tp.startsWith('image/'));
              if (imgType) {
                const blob = await item.getType(imgType);
                applyConzolFile(blob);
                return;
              }
            }
            getBridge()?.showToast?.('⚠️ ไม่พบรูปภาพในคลิปบอร์ด — แคปภาพแล้วลองกดวางใหม่ครับ');
          } catch (_) {
            getBridge()?.showToast?.('⚠️ เบราว์เซอร์ไม่อนุญาตอ่านคลิปบอร์ด — กดปุ่ม "📤 เปลี่ยนรูป" แทนได้เลยครับ');
          }
        };
      }
      const doRotateConzol = () => { cfg.conzolRotate90 = !cfg.conzolRotate90; saveCfg(cfg, { conzol: true, immediate: true }); draw(); };
      const doDeleteConzol = () => { cfg.conzolImageUrl = ''; saveCfg(cfg, { conzol: true, immediate: true, showToast: true, toastMsg: '🗑️ ลบรูปเอกสาร Consult แล้ว' }); draw(); };
      const czRot = root.querySelector('#ftg-conzol-rotate-top');
      if (czRot) czRot.onclick = doRotateConzol;
      const czRotIn = root.querySelector('#ftg-conzol-rotate-inline');
      if (czRotIn) czRotIn.onclick = doRotateConzol;
      const czDelTop = root.querySelector('#ftg-conzol-del-top');
      if (czDelTop) czDelTop.onclick = doDeleteConzol;
      const czDelIn = root.querySelector('#ftg-conzol-del-inline');
      if (czDelIn) czDelIn.onclick = doDeleteConzol;

      root.querySelector('#ftg-cz-add-row').onclick = () => {
        const rows = cfg.conzolTable.rows;
        const n = rows.filter((r) => r && !r.isGroup).length + 1;
        rows.push({ isGroup: false, cells: [String(n), '', '', 'AP', ''] });
        saveCfg(cfg, { conzol: true, immediate: true });
        draw();
      };
      root.querySelector('#ftg-cz-add-group').onclick = () => {
        cfg.conzolTable.rows.push({ isGroup: true, label: 'หมวดใหม่' });
        saveCfg(cfg, { conzol: true, immediate: true });
        draw();
      };
      root.querySelector('#ftg-cz-sync-supabase').onclick = () => {
        saveCfg(cfg, { conzol: true, immediate: true, showToast: true });
      };

      // Excel Paste Modal
      const exModal = root.querySelector('#ftg-cz-excel-modal');
      const parseExcelBlock = (raw, startNum) => {
        const lines = String(raw || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
        let n = startNum;
        return lines.map((line) => {
          const cols = line.split('\t').map((c) => c.trim());
          if (cols.length >= 4 && /^\d+$/.test(cols[0])) {
            return { isGroup: false, cells: [String(n++), cols[1] || '', cols[2] || '', cols[3] || 'AP', cols.slice(4).join(' ')] };
          }
          return { isGroup: false, cells: [String(n++), cols[0] || '', cols[1] || '', cols[2] || 'AP', cols.slice(3).join(' ')] };
        });
      };
      root.querySelector('#ftg-cz-paste-excel').onclick = () => exModal?.classList.remove('hidden');
      root.querySelector('#ftg-cz-excel-close').onclick = () => exModal?.classList.add('hidden');
      root.querySelector('#ftg-cz-excel-clear').onclick = () => {
        const m = root.querySelector('#ftg-cz-excel-mat');
        const sh = root.querySelector('#ftg-cz-excel-shop');
        if (m) m.value = '';
        if (sh) sh.value = '';
      };
      const applyExcelPaste = (replaceAll) => {
        const matTxt = root.querySelector('#ftg-cz-excel-mat')?.value || '';
        const shopTxt = root.querySelector('#ftg-cz-excel-shop')?.value || '';
        let nextRows = replaceAll ? [] : [...(cfg.conzolTable.rows || [])];
        let counter = nextRows.filter((r) => r && !r.isGroup).length + 1;
        if (matTxt.trim()) {
          if (replaceAll || !nextRows.some((r) => r?.isGroup && /material/i.test(r.label))) {
            nextRows.push({ isGroup: true, label: 'Material' });
          }
          const parsed = parseExcelBlock(matTxt, counter);
          counter += parsed.length;
          nextRows.push(...parsed);
        }
        if (shopTxt.trim()) {
          if (replaceAll || !nextRows.some((r) => r?.isGroup && /shop/i.test(r.label))) {
            nextRows.push({ isGroup: true, label: 'Shop Drawing' });
          }
          const parsed = parseExcelBlock(shopTxt, counter);
          nextRows.push(...parsed);
        }
        if (nextRows.length) {
          cfg.conzolTable.rows = nextRows;
          cfg.conzolMode = 'table';
          saveCfg(cfg, { conzol: true, immediate: true, showToast: true, toastMsg: '📊 นำเข้าข้อมูล Conzol จาก Excel และซิงค์แล้ว' });
          exModal?.classList.add('hidden');
          draw();
        }
      };
      root.querySelector('#ftg-cz-excel-append').onclick = () => applyExcelPaste(false);
      root.querySelector('#ftg-cz-excel-replace').onclick = () => applyExcelPaste(true);

      root.querySelectorAll('[data-cz-group]').forEach((inp) => {
        inp.oninput = (e) => { cfg.conzolTable.rows[parseInt(inp.dataset.czGroup, 10)].label = e.target.value; saveCfg(cfg, { conzol: true }); };
      });
      root.querySelectorAll('[data-cz-cell]').forEach((ta) => {
        ta.oninput = (e) => {
          const [rIdx, cIdx] = ta.dataset.czCell.split(':').map(Number);
          if (cfg.conzolTable.rows[rIdx]?.cells) cfg.conzolTable.rows[rIdx].cells[cIdx] = e.target.value;
          saveCfg(cfg, { conzol: true });
        };
      });
      root.querySelectorAll('[data-cz-del]').forEach((btn) => {
        btn.onclick = () => {
          cfg.conzolTable.rows.splice(parseInt(btn.dataset.czDel, 10), 1);
          saveCfg(cfg, { conzol: true, immediate: true });
          draw();
        };
      });
      updateCloudSyncBadge();

      // Preserve vertical & sub-toolbar scroll position across re-renders in the same view
      const scroller = root.querySelector('.sp-print-scroll');
      if (scroller && prevScrollTop > 0) {
        scroller.scrollTop = prevScrollTop;
        requestAnimationFrame(() => {
          if (scroller) scroller.scrollTop = prevScrollTop;
        });
      }
      const subToolbar = root.querySelector('#ftg-rep-subtoolbar');
      if (subToolbar && prevToolbarScrollLeft > 0) {
        subToolbar.scrollLeft = prevToolbarScrollLeft;
      }
    }

    root.classList.remove('hidden');
    draw();
    pullSharedCfgFromSupabase(cfg, () => {
      if (!root.classList.contains('hidden')) draw();
    });
  }

  window.openFootingReportStudio = function (mode) {
    renderStudio(mode || 'daily');
  };
})();
