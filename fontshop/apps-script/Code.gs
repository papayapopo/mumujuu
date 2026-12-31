/**
 * Mumujuu Studio · ร้านฟอนต์ (ลูกค้าซื้อและดาวน์โหลดเอง)
 * Google Sheet + Apps Script เป็นหลังร้าน  หน้าร้านอยู่บน GitHub Pages (โฟลเดอร์ fontshop/)
 *
 * แท็บในชีต (สร้างให้อัตโนมัติ):
 *   ตั้งค่า    ชื่อร้าน เบอร์พร้อมเพย์ ลิงก์ LINE OA ลิงก์หน้าร้าน ฯลฯ
 *   ฟอนต์     ฟอนต์ที่ขาย ราคา ชื่อไฟล์ zip บน Google Drive
 *   ไลเซนส์   แบบไลเซนส์และตัวคูณราคา
 *   ออเดอร์   ออเดอร์ที่เข้ามา + สถานะ
 *
 * ขั้นตอนลูกค้า: เลือกฟอนต์ + ไลเซนส์ → สแกน QR พร้อมเพย์ → แนบสลิป
 *   - ถ้าตั้งค่า SlipOK ไว้ ระบบเช็คสลิปให้ ผ่านแล้วเปิดปุ่มดาวน์โหลดทันที
 *   - ถ้ายังไม่ตั้ง ออเดอร์เป็น "รอตรวจสลิป" MILL เปลี่ยนสถานะเป็น "ชำระแล้ว" ในชีต
 *     ลูกค้าจะได้ลิงก์ทางอีเมล และกดดาวน์โหลดที่หน้าเว็บได้เลย
 *
 * รหัสลับ (LINE token, SlipOK key) เก็บใน Script Properties ไม่อยู่ในชีต
 */

const TAB = { settings: 'ตั้งค่า', fonts: 'ฟอนต์', licenses: 'ไลเซนส์', orders: 'ออเดอร์' };
const TZ = 'Asia/Bangkok';
// ใช้ได้ทั้งแบบผูกกับชีตและแบบโปรเจกต์แยก
const SHEET_ID = '1uZs_Pp6EmJy6MFk0cF0rp3S2tgutHfcD2Wn3zhnNSkk';
function ss_() { return SpreadsheetApp.getActive() || SpreadsheetApp.openById(SHEET_ID); }

const SETTING_ROWS = [
  ['shopName',     'ชื่อร้าน',                         'Mumujuu Studio'],
  ['open',         'เปิดขาย',                          'เปิด'],
  ['promptpay',    'เบอร์พร้อมเพย์ (หรือเลขบัตร 13 หลัก)', ''],
  ['payName',      'ชื่อบัญชีที่ลูกค้าจะเห็น',          ''],
  ['lineUrl',      'ลิงก์ LINE Official',               ''],
  ['igUrl',        'ลิงก์ Instagram',                   'https://www.instagram.com/mmumujuu/'],
  ['siteUrl',      'ลิงก์หน้าร้าน (GitHub Pages)',       'https://papayapopo.github.io/mumujuu/fontshop/'],
  ['maxDownloads', 'โหลดได้กี่ครั้งต่อออเดอร์',           '10'],
  ['linkDays',     'ลิงก์ใช้ได้กี่วัน',                  '30'],
  ['sendEmail',    'ส่งอีเมลลิงก์ให้ลูกค้า',             'เปิด'],
  ['notice',       'ข้อความประกาศบนหน้าร้าน',            '']
];

const FONT_HEAD = ['รหัส (ห้ามเว้นวรรค)', 'ชื่อไทย', 'ชื่ออังกฤษ', 'คำอธิบาย', 'ราคา ใช้เอง (บาท)',
                   'ราคาโปร (เว้นว่าง = ไม่มี)', 'ชื่อไฟล์ zip ใน Drive', 'รูป (ชื่อไฟล์ในโฟลเดอร์ img คั่นด้วย ,)', 'เปิดขาย'];
const LIC_HEAD = ['รหัส', 'ชื่อไลเซนส์', 'ตัวคูณราคา', 'เหมาะกับ', 'ซื้อบนเว็บได้'];
const ORDER_HEAD = ['เวลาสั่ง', 'เลขออเดอร์', 'ชื่อลูกค้า', 'อีเมล', 'LINE / เบอร์', 'ฟอนต์', 'ไลเซนส์',
                    'ยอด (บาท)', 'สลิป', 'สถานะ', 'ผลเช็คสลิป', 'โหลดไปแล้ว (ครั้ง)', 'ส่งอีเมลแล้ว',
                    'ใบเสร็จ/ชื่อบนไลเซนส์', 'รหัสลับ (ไม่ต้องแก้)', 'รหัสดาวน์โหลด (ไม่ต้องแก้)', 'ลายนิ้วมือสลิป (ไม่ต้องแก้)'];
const C = { time: 1, no: 2, name: 3, email: 4, contact: 5, font: 6, lic: 7, amount: 8, slip: 9, status: 10,
            check: 11, count: 12, mailed: 13, billTo: 14, key: 15, token: 16, hash: 17 };
const STATUS = { wait: 'รอตรวจสลิป', paid: 'ชำระแล้ว', cancel: 'ยกเลิก' };

/* ---------- API สำหรับหน้าร้าน ----------
   GET  ?api=config
   POST {"action":"createOrder","args":[order]}
        {"action":"checkOrder","args":[orderNo, key]}
        {"action":"download","args":[token]}
   ส่งเป็นข้อความธรรมดา (text/plain) เพื่อไม่ต้องขอสิทธิ์ CORS */

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
function api_(name, args) {
  try {
    if (name === 'config') return json_({ ok: true, data: publicConfig_() });
    if (name === 'createOrder') return json_({ ok: true, data: createOrder(args[0] || {}) });
    if (name === 'checkOrder') return json_({ ok: true, data: checkOrder(args[0], args[1]) });
    if (name === 'download') return json_({ ok: true, data: download(args[0]) });
    return json_({ ok: false, error: 'ไม่รู้จักคำสั่งนี้' });
  } catch (err) {
    return json_({ ok: false, error: err && err.message ? err.message : String(err) });
  }
}
function doGet(e) {
  ensureSheets_();
  const p = (e && e.parameter) || {};
  if (p.api) {
    let args = [];
    try { args = JSON.parse(p.args || '[]'); } catch (err) {}
    return api_(String(p.api), Array.isArray(args) ? args : []);
  }
  // เปิดลิงก์ /exec ตรงๆ → ส่งไปหน้าร้าน
  const url = getSettings_().siteUrl;
  return HtmlService.createHtmlOutput('<meta http-equiv="refresh" content="0;url=' + url + '"><a href="' + url + '">ไปหน้าร้าน</a>');
}
function doPost(e) {
  let body = {};
  try { body = JSON.parse(e.postData.contents); } catch (err) { return json_({ ok: false, error: 'ข้อมูลไม่ถูกต้อง' }); }
  return api_(String(body.action || ''), Array.isArray(body.args) ? body.args : []);
}

/* ---------- อ่านชีต ---------- */

function getSettings_() {
  const sv = ss_().getSheetByName(TAB.settings).getDataRange().getValues();
  const s = {};
  SETTING_ROWS.forEach(([key, label, def]) => {
    const row = sv.find(r => String(r[0]).trim() === label);
    s[key] = row ? String(row[1]).trim() : def;
  });
  s.open = s.open !== 'ปิด';
  s.sendEmail = s.sendEmail !== 'ปิด';
  s.maxDownloads = Math.max(1, parseInt(s.maxDownloads, 10) || 10);
  s.linkDays = Math.max(1, parseInt(s.linkDays, 10) || 30);
  return s;
}
function getFonts_() {
  const v = ss_().getSheetByName(TAB.fonts).getDataRange().getValues().slice(1);
  return v.filter(r => String(r[0]).trim()).map(r => ({
    id: String(r[0]).trim(), th: String(r[1]).trim(), en: String(r[2]).trim(), desc: String(r[3] || '').trim(),
    price: Number(r[4]) || 0, promo: Number(r[5]) || 0, file: String(r[6] || '').trim(),
    images: String(r[7] || '').split(',').map(x => x.trim()).filter(Boolean), onSale: r[8] === true
  }));
}
function getLicenses_() {
  const v = ss_().getSheetByName(TAB.licenses).getDataRange().getValues().slice(1);
  return v.filter(r => String(r[0]).trim()).map(r => ({
    id: String(r[0]).trim(), name: String(r[1]).trim(), mult: Number(r[2]) || 0,
    who: String(r[3] || '').trim(), online: r[4] === true
  }));
}
function unitPrice_(f) { return f.promo > 0 && f.promo < f.price ? f.promo : f.price; }

function publicConfig_() {
  const s = getSettings_();
  return {
    shopName: s.shopName, open: s.open, promptpay: s.promptpay, payName: s.payName,
    lineUrl: s.lineUrl, igUrl: s.igUrl, notice: s.notice, maxDownloads: s.maxDownloads, linkDays: s.linkDays,
    fonts: getFonts_().filter(f => f.onSale).map(f => ({
      id: f.id, th: f.th, en: f.en, desc: f.desc, price: f.price, promo: f.promo, images: f.images
    })),
    licenses: getLicenses_().map(l => ({ id: l.id, name: l.name, mult: l.mult, who: l.who, online: l.online }))
  };
}

/* ---------- สั่งซื้อ ---------- */

function createOrder(o) {
  const s = getSettings_();
  if (!s.open) throw new Error('ร้านปิดรับออเดอร์ชั่วคราว ติดต่อทาง LINE ได้เลยค่ะ');
  if (!s.promptpay) throw new Error('ร้านยังไม่ได้ใส่เบอร์พร้อมเพย์');
  const font = getFonts_().find(f => f.id === String(o.font || '') && f.onSale);
  if (!font) throw new Error('ไม่พบฟอนต์นี้ หรือปิดขายอยู่');
  const lic = getLicenses_().find(l => l.id === String(o.license || ''));
  if (!lic || !lic.online || !lic.mult) throw new Error('ไลเซนส์นี้ต้องขอใบเสนอราคาทาง LINE ค่ะ');
  const name = String(o.name || '').trim().slice(0, 80);
  const email = String(o.email || '').trim().slice(0, 120);
  const contact = String(o.contact || '').trim().slice(0, 80);
  const billTo = String(o.billTo || '').trim().slice(0, 120);
  if (!name) throw new Error('กรุณาใส่ชื่อ');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('อีเมลไม่ถูกต้อง');
  if (!o.slip) throw new Error('กรุณาแนบสลิป');
  if (String(o.slip).length > 6e6) throw new Error('รูปสลิปใหญ่เกินไป');

  const amount = Math.round(unitPrice_(font) * lic.mult);
  const blob = slipBlob_(o.slip);
  const hash = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, blob.getBytes()));

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = ss_().getSheetByName(TAB.orders);
    const last = sh.getLastRow();
    if (last > 1) {
      const hashes = sh.getRange(2, C.hash, last - 1, 1).getValues().map(r => r[0]);
      const st = sh.getRange(2, C.status, last - 1, 1).getValues().map(r => r[0]);
      if (hashes.some((h, i) => h === hash && st[i] !== STATUS.cancel))
        throw new Error('สลิปนี้เคยใช้แล้ว ถ้าคิดว่าผิดพลาด ทักทาง LINE ได้เลยค่ะ');
    }
    const orderNo = nextOrderNo_(sh);
    const key = Utilities.getUuid().replace(/-/g, '');
    blob.setName(orderNo + '.jpg');
    const slipUrl = slipFolder_().createFile(blob).getUrl();

    const check = verifySlip_(blob, amount);
    const paid = check.ok;
    const token = paid ? newToken_() : '';
    const row = [new Date(), orderNo, safe_(name), safe_(email), safe_(contact), font.th, lic.name, amount,
                 slipUrl, paid ? STATUS.paid : STATUS.wait, check.note, 0, '', safe_(billTo), key, token, hash];
    sh.appendRow(row);
    const r = sh.getLastRow();
    SpreadsheetApp.flush();

    pushLine_((paid ? '✅ ขายได้ (เช็คสลิปผ่าน)' : '🧾 ออเดอร์ใหม่ รอตรวจสลิป') + '\n' + orderNo + ' · ' + font.th +
              ' · ' + lic.name + '\n฿' + amount + ' · ' + name + (contact ? ' · ' + contact : '') +
              (paid ? '' : '\nเปิดชีต → เปลี่ยนสถานะเป็น "ชำระแล้ว" เมื่อเงินเข้า'));
    if (paid) mailLink_(sh, r);
    return { orderNo, key, status: paid ? STATUS.paid : STATUS.wait, token, amount, font: font.th, license: lic.name };
  } finally {
    lock.releaseLock();
  }
}

function checkOrder(orderNo, key) {
  const r = findRow_(C.no, String(orderNo || ''));
  if (!r || r.v[C.key - 1] !== String(key || '')) throw new Error('ไม่พบออเดอร์นี้');
  const status = r.v[C.status - 1];
  return {
    orderNo: r.v[C.no - 1], status, font: r.v[C.font - 1], license: r.v[C.lic - 1], amount: r.v[C.amount - 1],
    token: status === STATUS.paid ? ensureToken_(r) : ''
  };
}

function download(token) {
  token = String(token || '');
  if (token.length < 20) throw new Error('ลิงก์ไม่ถูกต้อง');
  const r = findRow_(C.token, token);
  if (!r || r.v[C.status - 1] !== STATUS.paid) throw new Error('ลิงก์นี้ใช้ไม่ได้แล้ว ติดต่อทาง LINE ได้เลยค่ะ');
  const s = getSettings_();
  const count = Number(r.v[C.count - 1]) || 0;
  if (count >= s.maxDownloads) throw new Error('ลิงก์นี้โหลดครบ ' + s.maxDownloads + ' ครั้งแล้ว ทักทาง LINE เพื่อขอลิงก์ใหม่ได้ค่ะ');
  const days = (Date.now() - new Date(r.v[C.time - 1]).getTime()) / 864e5;
  if (days > s.linkDays) throw new Error('ลิงก์หมดอายุแล้ว (' + s.linkDays + ' วัน) ทักทาง LINE เพื่อขอลิงก์ใหม่ได้ค่ะ');
  const font = getFonts_().find(f => f.th === r.v[C.font - 1]);
  if (!font || !font.file) throw new Error('ร้านยังไม่ได้ใส่ไฟล์ของฟอนต์นี้ ทักทาง LINE ได้เลยค่ะ');
  const file = driveFile_(font.file);
  r.sh.getRange(r.row, C.count).setValue(count + 1);
  return { name: file.getName(), mime: 'application/zip', b64: Utilities.base64Encode(file.getBlob().getBytes()),
           left: s.maxDownloads - count - 1 };
}

/* ---------- MILL กดอนุมัติในชีต ----------
   ตัวจับการแก้ไข (ติดตั้งจากเมนู 🔤 ร้านฟอนต์ → ตั้งค่าครั้งแรก)
   เปลี่ยนคอลัมน์สถานะเป็น "ชำระแล้ว" → สร้างรหัสดาวน์โหลด + ส่งอีเมลให้ลูกค้า */
function onOrderEdit(e) {
  const sh = e.range.getSheet();
  if (sh.getName() !== TAB.orders || e.range.getColumn() > C.status || e.range.getLastColumn() < C.status) return;
  for (let r = e.range.getRow(); r <= e.range.getLastRow(); r++) {
    if (r < 2) continue;
    if (sh.getRange(r, C.status).getValue() !== STATUS.paid) continue;
    if (!sh.getRange(r, C.token).getValue()) sh.getRange(r, C.token).setValue(newToken_());
    if (!sh.getRange(r, C.check).getValue()) sh.getRange(r, C.check).setValue('MILL อนุมัติเอง');
    if (!sh.getRange(r, C.mailed).getValue()) mailLink_(sh, r);
  }
}

function mailLink_(sh, r) {
  const s = getSettings_();
  if (!s.sendEmail) return;
  const v = sh.getRange(r, 1, 1, ORDER_HEAD.length).getValues()[0];
  const email = String(v[C.email - 1]).replace(/^'/, '');
  if (!email) return;
  const link = s.siteUrl.replace(/\/?$/, '/') + '?dl=' + v[C.token - 1];
  const body =
    'สวัสดีค่ะ คุณ' + String(v[C.name - 1]).replace(/^'/, '') + '\n\n' +
    'ขอบคุณที่อุดหนุนฟอนต์ ' + v[C.font - 1] + ' (' + v[C.lic - 1] + ') นะคะ\n' +
    'เลขออเดอร์ ' + v[C.no - 1] + ' · ยอด ' + v[C.amount - 1] + ' บาท\n\n' +
    'กดลิงก์นี้เพื่อดาวน์โหลด (โหลดได้ ' + s.maxDownloads + ' ครั้ง ภายใน ' + s.linkDays + ' วัน)\n' + link + '\n\n' +
    'ในไฟล์ zip มีวิธีติดตั้ง (How-to-install.pdf) และไลเซนส์ (License.pdf) อยู่ด้วยค่ะ\n' +
    (s.lineUrl ? 'มีปัญหาอะไรทัก LINE Official ได้เลยค่ะ: ' + s.lineUrl + '\n' : '') +
    '\n' + s.shopName;
  try {
    MailApp.sendEmail({ to: email, subject: 'ลิงก์ดาวน์โหลดฟอนต์ ' + v[C.font - 1] + ' · ' + s.shopName, body, name: s.shopName });
    sh.getRange(r, C.mailed).setValue(Utilities.formatDate(new Date(), TZ, 'd/M/yy HH:mm'));
  } catch (err) {
    sh.getRange(r, C.mailed).setValue('ส่งไม่สำเร็จ: ' + err.message);
  }
}

/* ---------- เช็คสลิปอัตโนมัติด้วย SlipOK (ถ้าตั้งค่าไว้) ----------
   ไม่ผ่าน / ไม่ได้ตั้งค่า → ออเดอร์รอ MILL ตรวจเอง ไม่ปฏิเสธลูกค้า */
function verifySlip_(blob, amount) {
  const p = PropertiesService.getScriptProperties();
  const key = p.getProperty('SLIPOK_KEY'), branch = p.getProperty('SLIPOK_BRANCH');
  if (!key || !branch) return { ok: false, note: 'รอ MILL ตรวจ' };
  try {
    const res = UrlFetchApp.fetch('https://api.slipok.com/api/line/apikey/' + encodeURIComponent(branch), {
      method: 'post', muteHttpExceptions: true, headers: { 'x-authorization': key },
      payload: { files: blob, amount: String(amount), log: 'true' }
    });
    const j = JSON.parse(res.getContentText() || '{}');
    const got = j && j.data ? Number(j.data.amount) : NaN;
    if (j.success && got === amount) return { ok: true, note: 'SlipOK ผ่าน · ' + (j.data.transRef || '') };
    return { ok: false, note: 'SlipOK ไม่ผ่าน: ' + (j.message || ('ยอด ' + got)) + (j.code ? ' (' + j.code + ')' : '') };
  } catch (err) {
    return { ok: false, note: 'SlipOK ติดต่อไม่ได้: ' + err.message };
  }
}

/* ---------- ตัวช่วย ---------- */

function slipBlob_(dataUrl) {
  const m = String(dataUrl).match(/^data:(image\/[a-z+]+);base64,(.+)$/);
  if (!m) throw new Error('ไฟล์สลิปต้องเป็นรูปภาพ');
  return Utilities.newBlob(Utilities.base64Decode(m[2]), m[1], 'slip.jpg');
}
function slipFolder_() {
  const props = PropertiesService.getScriptProperties();
  try { return DriveApp.getFolderById(props.getProperty('FONT_SLIP_FOLDER')); }
  catch (e) {
    const folder = DriveApp.createFolder('Mumujuu ร้านฟอนต์ · สลิปลูกค้า');
    props.setProperty('FONT_SLIP_FOLDER', folder.getId());
    return folder;
  }
}
function driveFile_(name) {
  const props = PropertiesService.getScriptProperties();
  const cacheKey = 'FILE_' + name;
  const id = props.getProperty(cacheKey);
  if (id) { try { const f = DriveApp.getFileById(id); if (!f.isTrashed() && f.getName() === name) return f; } catch (e) {} }
  const it = DriveApp.getFilesByName(name);
  let best = null;
  while (it.hasNext()) { const f = it.next(); if (!f.isTrashed() && (!best || f.getLastUpdated() > best.getLastUpdated())) best = f; }
  if (!best) throw new Error('ร้านยังไม่ได้อัปโหลดไฟล์ ' + name + ' ทักทาง LINE ได้เลยค่ะ');
  props.setProperty(cacheKey, best.getId());
  return best;
}
function nextOrderNo_(sh) {
  const d = Utilities.formatDate(new Date(), TZ, 'yyMMdd');
  const last = sh.getLastRow();
  let n = 0;
  if (last > 1) sh.getRange(2, C.no, last - 1, 1).getValues().forEach(r => {
    const m = String(r[0]).match(/^F(\d{6})-(\d+)$/);
    if (m && m[1] === d) n = Math.max(n, +m[2]);
  });
  return 'F' + d + '-' + String(n + 1).padStart(2, '0');
}
function newToken_() { return Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '').slice(0, 8); }
function findRow_(col, value) {
  if (!value) return null;
  const sh = ss_().getSheetByName(TAB.orders);
  const last = sh.getLastRow();
  if (last < 2) return null;
  const vals = sh.getRange(2, 1, last - 1, ORDER_HEAD.length).getValues();
  for (let i = vals.length - 1; i >= 0; i--) if (String(vals[i][col - 1]) === value) return { sh, row: i + 2, v: vals[i] };
  return null;
}
function ensureToken_(r) {
  let t = r.v[C.token - 1];
  if (!t) { t = newToken_(); r.sh.getRange(r.row, C.token).setValue(t); }
  return t;
}
// กันไม่ให้ข้อความของลูกค้ากลายเป็นสูตรในชีต
function safe_(v) { const s = String(v); return /^[=+\-@]/.test(s) ? "'" + s : s; }

/* ---------- LINE (แจ้ง MILL เมื่อมีออเดอร์) ---------- */

function pushLine_(text) {
  const props = PropertiesService.getScriptProperties();
  const token = props.getProperty('LINE_TOKEN');
  const ids = String(props.getProperty('LINE_TO') || '').split(',').map(s => s.trim()).filter(Boolean);
  if (!token || !ids.length) return 'ยังไม่ได้ตั้งค่า LINE';
  const fails = [];
  ids.forEach(to => {
    try {
      const res = UrlFetchApp.fetch('https://api.line.me/v2/bot/message/push', {
        method: 'post', contentType: 'application/json', muteHttpExceptions: true,
        headers: { Authorization: 'Bearer ' + token },
        payload: JSON.stringify({ to, messages: [{ type: 'text', text: text.slice(0, 4900) }] })
      });
      if (res.getResponseCode() !== 200) fails.push(res.getResponseCode());
    } catch (e) { fails.push(e.message); }
  });
  return fails.length ? 'ส่งไม่สำเร็จ: ' + fails.join(' | ') : 'ส่งแล้ว';
}

/* ---------- เมนู 🔤 ร้านฟอนต์ ในชีต ---------- */

function onOpen() {
  ensureSheets_();
  SpreadsheetApp.getUi().createMenu('🔤 ร้านฟอนต์')
    .addItem('1) ตั้งค่าครั้งแรก (กดครั้งเดียว)', 'setupOnce')
    .addItem('2) ใส่ LINE token', 'setLineToken')
    .addItem('3) ใส่ LINE user ID ของฉัน', 'setLineUserId')
    .addItem('4) ทดสอบส่ง LINE', 'testLine')
    .addSeparator()
    .addItem('ใส่ SlipOK (เช็คสลิปอัตโนมัติ)', 'setSlipOk')
    .addItem('ปิด SlipOK', 'clearSlipOk')
    .addItem('เช็คว่าเจอไฟล์ zip ครบไหม', 'checkFiles')
    .addItem('ส่งอีเมลลิงก์ซ้ำ (แถวที่เลือก)', 'resendSelected')
    .addItem('ดูลิงก์ API (/exec)', 'showApiLink')
    .addToUi();
}

function setupOnce() {
  ensureSheets_();
  const ss = ss_();
  ScriptApp.getProjectTriggers().forEach(t => { if (t.getHandlerFunction() === 'onOrderEdit') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('onOrderEdit').forSpreadsheet(ss).onEdit().create();
  slipFolder_();
  MailApp.getRemainingDailyQuota();   // ขอสิทธิ์ส่งอีเมลไว้ตั้งแต่ตอนนี้
  try { SpreadsheetApp.getUi().alert('ตั้งค่าเรียบร้อย ✅\nต่อไป: Deploy → New deployment → Web app (Execute as: Me, Who has access: Anyone)'); } catch (e) { console.log('ตั้งค่าเรียบร้อย ✅'); }
}

function prompt_(title, msg, prop) {
  const ui = SpreadsheetApp.getUi();
  const r = ui.prompt(title, msg, ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK || !r.getResponseText().trim()) return false;
  PropertiesService.getScriptProperties().setProperty(prop, r.getResponseText().trim());
  return true;
}
function setLineToken() {
  if (prompt_('ใส่ LINE token', 'วาง Channel access token (long-lived) จาก LINE Developers Console\nใช้ตัวเดียวกับร้านมัทฉะได้ รหัสเก็บในที่ปลอดภัย ไม่แสดงในชีต', 'LINE_TOKEN'))
    SpreadsheetApp.getUi().alert('บันทึกแล้ว ✅');
}
function setLineUserId() {
  if (prompt_('ใส่ LINE user ID', 'คัดลอก "Your user ID" จาก LINE Developers Console → Basic settings (ขึ้นต้นด้วย U)', 'LINE_TO'))
    SpreadsheetApp.getUi().alert('บันทึกแล้ว ✅');
}
function testLine() {
  SpreadsheetApp.getUi().alert('ผลการส่ง: ' + pushLine_('🔤 ทดสอบจากร้านฟอนต์ ถ้าเห็นข้อความนี้ ออเดอร์จะเด้งเข้ามาได้แล้วค่ะ ✨'));
}
function setSlipOk() {
  if (!prompt_('SlipOK ขั้นที่ 1/2', 'วาง API key จากหน้า SlipOK', 'SLIPOK_KEY')) return;
  if (prompt_('SlipOK ขั้นที่ 2/2', 'ใส่ Branch ID (ตัวเลขสาขาใน SlipOK)', 'SLIPOK_BRANCH'))
    SpreadsheetApp.getUi().alert('เปิดเช็คสลิปอัตโนมัติแล้ว ✅\nสลิปที่ผ่านจะเปิดปุ่มดาวน์โหลดให้ลูกค้าทันที');
}
function clearSlipOk() {
  const p = PropertiesService.getScriptProperties();
  p.deleteProperty('SLIPOK_KEY'); p.deleteProperty('SLIPOK_BRANCH');
  SpreadsheetApp.getUi().alert('ปิด SlipOK แล้ว ออเดอร์ใหม่จะรอ MILL ตรวจเอง');
}
function checkFiles() {
  const lines = getFonts_().map(f => {
    if (!f.file) return '⚠️ ' + f.th + ': ยังไม่ได้ใส่ชื่อไฟล์';
    try { const x = driveFile_(f.file); return '✅ ' + f.th + ': ' + x.getName() + ' (' + Math.round(x.getSize() / 1024) + ' KB)'; }
    catch (e) { return '❌ ' + f.th + ': ไม่เจอ ' + f.file + ' ใน Drive'; }
  });
  SpreadsheetApp.getUi().alert(lines.join('\n') || 'ยังไม่มีฟอนต์ในแท็บฟอนต์');
}
function resendSelected() {
  const sh = SpreadsheetApp.getActiveSheet();
  if (sh.getName() !== TAB.orders) return SpreadsheetApp.getUi().alert('ไปที่แท็บ "ออเดอร์" แล้วเลือกแถวก่อนนะคะ');
  const r = sh.getActiveRange().getRow();
  if (r < 2 || sh.getRange(r, C.status).getValue() !== STATUS.paid) return SpreadsheetApp.getUi().alert('แถวนี้ยังไม่ได้เป็น "ชำระแล้ว"');
  if (!sh.getRange(r, C.token).getValue()) sh.getRange(r, C.token).setValue(newToken_());
  sh.getRange(r, C.mailed).setValue('');
  mailLink_(sh, r);
  SpreadsheetApp.getUi().alert('ผล: ' + (sh.getRange(r, C.mailed).getValue() || 'ปิดการส่งอีเมลอยู่'));
}
function showApiLink() {
  const url = ScriptApp.getService().getUrl();
  SpreadsheetApp.getUi().alert(url ? 'คัดลอกลิงก์นี้ไปใส่ในหน้าร้าน (config.js):\n' + url : 'ยังไม่ได้ Deploy เป็น Web app');
}

/* ---------- สร้างแท็บเริ่มต้น ---------- */

function ensureSheets_() {
  const ss = ss_();
  let sh;
  if (!ss.getSheetByName(TAB.settings)) {
    sh = ss.insertSheet(TAB.settings, 0);
    sh.getRange(1, 1, 1, 2).setValues([['หัวข้อ', 'ค่า']]).setFontWeight('bold');
    sh.getRange(2, 2, SETTING_ROWS.length, 1).setNumberFormat('@');
    sh.getRange(2, 1, SETTING_ROWS.length, 2).setValues(SETTING_ROWS.map(r => [r[1], r[2]]));
    const onoff = SpreadsheetApp.newDataValidation().requireValueInList(['เปิด', 'ปิด']).build();
    [1, 9].forEach(i => sh.getRange(2 + i, 2).setDataValidation(onoff));
    sh.getRange(2, 2).setDataValidation(onoff);
    sh.setColumnWidth(1, 240); sh.setColumnWidth(2, 380); sh.setFrozenRows(1);
  } else {
    sh = ss.getSheetByName(TAB.settings);
    const have = sh.getRange(1, 1, Math.max(1, sh.getLastRow()), 1).getValues().map(r => String(r[0]).trim());
    SETTING_ROWS.forEach(([key, label, def]) => { if (have.indexOf(label) < 0) sh.appendRow([label, def]); });
  }
  if (!ss.getSheetByName(TAB.fonts)) {
    sh = ss.insertSheet(TAB.fonts);
    const rows = [FONT_HEAD,
      ['thualantao', 'ถั่วลันเตา', 'Thua Lantao', 'ฟอนต์ลายมือไทย กลม ๆ ใส ๆ น่ารัก เส้นบางอ่านง่าย มี 2 น้ำหนัก (Regular + Bold) ไทย + English ครบ',
       199, '', 'ThuaLantao-v1.0.zip', 'lantao-1.jpg,lantao-2.jpg,lantao-3.jpg,lantao-4.jpg,lantao-5.jpg,lantao-6.jpg', true]];
    sh.getRange(1, 1, rows.length, FONT_HEAD.length).setValues(rows);
    sh.getRange(1, 1, 1, FONT_HEAD.length).setFontWeight('bold').setWrap(true);
    sh.getRange('I2:I50').insertCheckboxes();
    sh.getRange('I2').setValue(true);
    sh.setColumnWidth(4, 320); sh.setColumnWidth(7, 200); sh.setColumnWidth(8, 260); sh.setFrozenRows(1);
  }
  if (!ss.getSheetByName(TAB.licenses)) {
    sh = ss.insertSheet(TAB.licenses);
    const rows = [LIC_HEAD,
      ['personal', 'ใช้เอง', 1, '1 คน ใช้ได้ทั้งงานส่วนตัวและงานขาย ลงได้ทุกเครื่องของตัวเอง', true],
      ['shop', 'ร้านค้า', 3, 'ร้านหรือทีม 2 คนขึ้นไป ที่ยังไม่จดเป็นบริษัท ลงได้ทุกเครื่องของร้าน', true],
      ['company', 'บริษัท', 5, 'นิติบุคคลที่จดทะเบียนแล้ว', true],
      ['webfont', 'เพิ่ม: ใช้บนเว็บไซต์ (webfont)', 5, 'ขอใบเสนอราคาทาง LINE', false],
      ['app', 'เพิ่ม: แอป / เกม', 15, 'ขอใบเสนอราคาทาง LINE', false],
      ['template', 'เพิ่ม: เทมเพลตที่ลูกค้าแก้ไขได้', 10, 'ขอใบเสนอราคาทาง LINE', false]];
    sh.getRange(1, 1, rows.length, LIC_HEAD.length).setValues(rows);
    sh.getRange(1, 1, 1, LIC_HEAD.length).setFontWeight('bold');
    sh.getRange('E2:E30').insertCheckboxes();
    sh.getRange(2, 5, rows.length - 1, 1).setValues(rows.slice(1).map(r => [r[4]]));
    sh.setColumnWidth(2, 220); sh.setColumnWidth(4, 380); sh.setFrozenRows(1);
  }
  if (!ss.getSheetByName(TAB.orders)) {
    sh = ss.insertSheet(TAB.orders);
    sh.getRange(1, 1, 1, ORDER_HEAD.length).setValues([ORDER_HEAD]).setFontWeight('bold');
    sh.getRange('A2:A').setNumberFormat('d/M/yy HH:mm');
    sh.getRange(2, C.status, 999, 1).setDataValidation(
      SpreadsheetApp.newDataValidation().requireValueInList([STATUS.wait, STATUS.paid, STATUS.cancel]).build());
    sh.hideColumns(C.key, 3);
    sh.setFrozenRows(1); sh.setColumnWidth(C.check, 220);
  }
  const blank = ss.getSheetByName('Sheet1') || ss.getSheetByName('ชีต1');
  if (blank && ss.getSheets().length > 1 && blank.getLastRow() === 0) ss.deleteSheet(blank);
}
