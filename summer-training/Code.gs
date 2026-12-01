/**
 * Summer Training - grade entry for examiners
 * Examiner page : <web app URL>               (e-mail + one-time code)
 * Admin page    : <web app URL>?page=admin    (password = Script Property ADMIN_PASSWORD)
 */
const DEFAULTS = {
  title: 'Summer training grade list (Fall 26-27)',
  open: true,            // false = examiners can look but not save
  maxTotal: 100,         // Total (Mark 1 + Mark 2) may not exceed this
  announcement: ''
};
const DB_NAME = 'Summer Training Database';
const OTP_MINUTES = 10;
const SESSION_HOURS = 6;
const C = { EXAMINER: 1, EXAMINER_EMAIL: 2, NO: 3, FIRST: 4, LAST: 5, EMAIL: 6, EMAIL2: 7,
            MARK1: 8, MARK2: 9, TOTAL: 10, GRADE: 11, SIM: 12, APPL: 13, ACCL: 14, REPORT: 15,
            LOGBOOK: 16, NOTES: 17, UPDATED: 18, UPDATED_BY: 19 };
const NCOLS = 19;
const STUDENT_HEADERS = ['Examiner', 'Examiner Email', 'St.No.', 'First Name', 'Surname', 'E-mail', 'Second E-mail',
  'Mark 1', 'Mark 2', 'Total (Mark 1 + Mark 2)', 'Grade (S/U)', 'Similarity (%)', 'Application L.', 'Acceptance L.',
  'Report', 'Logbook', 'Notes', 'Last Updated', 'Updated By'];

/* ===================== web entry ===================== */
function doGet(e) {
  const admin = e && e.parameter && e.parameter.page === 'admin';
  const s = getSettings_();
  const t = HtmlService.createTemplateFromFile(admin ? 'Admin' : 'Index');
  t.info = JSON.stringify({ title: s.title, open: s.open, announcement: s.announcement,
                            maxTotal: s.maxTotal, otpMinutes: OTP_MINUTES }).replace(/</g, '\\u003c');
  return t.evaluate().setTitle(admin ? 'Admin - ' + s.title : s.title)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/* ===================== settings & storage ===================== */
function getSettings_() {
  let s = {};
  try { s = JSON.parse(PropertiesService.getScriptProperties().getProperty('SETTINGS') || '{}'); } catch (e) {}
  const o = Object.assign({}, DEFAULTS, s);
  o.maxTotal = Number(o.maxTotal) > 0 ? Number(o.maxTotal) : 100;
  return o;
}
let _ss = null;
function db_() {
  if (_ss) return _ss;
  const p = PropertiesService.getScriptProperties();
  let ss, id = p.getProperty('DB_ID');
  if (id) { try { ss = SpreadsheetApp.openById(id); } catch (e) {} }
  if (!ss) { ss = SpreadsheetApp.create(DB_NAME); p.setProperty('DB_ID', ss.getId()); ss.getSheets()[0].setName('Students'); }
  initSheet_(ss, 'Students', STUDENT_HEADERS);
  initSheet_(ss, 'Audit', ['Time', 'Who', 'Action', 'Student', 'Details']);
  return (_ss = ss);
}
function initSheet_(ss, name, headers) {
  const sh = ss.getSheetByName(name) || ss.insertSheet(name);
  if (sh.getLastRow() > 0) return sh;
  sh.appendRow(headers);
  sh.setFrozenRows(1);
  sh.getRange(1, 1, 1, headers.length).setFontWeight('bold').setBackground('#e8eefc');
  if (name === 'Students') sh.getRange('A:G').setNumberFormat('@');   // numbers/e-mails stay text
  return sh;
}
function sheet_(n) { return db_().getSheetByName(n); }
/** Run once from the editor: authorizes everything and creates the database Sheet. */
function setup() {
  Logger.log('Database: ' + db_().getUrl());
  Logger.log('Admin password set: ' + !!PropertiesService.getScriptProperties().getProperty('ADMIN_PASSWORD'));
  Logger.log('E-mails you can still send today: ' + MailApp.getRemainingDailyQuota());
}

/* ===================== helpers ===================== */
function norm_(v) { return String(v == null ? '' : v).trim(); }
function normNo_(v) { return norm_(v).toUpperCase(); }
function normEmail_(v) { return norm_(v).toLowerCase(); }
function validEmail_(e) { return e.length <= 254 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e); }
function validNo_(n) { return /^[A-Z0-9]{4,20}$/.test(n); }
function safe_(v) { v = norm_(v); return /^[=+\-@]/.test(v) ? "'" + v : v; }   // formula-injection guard
function fmt_(d) { return Utilities.formatDate(new Date(d), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm'); }
function hash_(s) { return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s)); }
function audit_(who, action, student, details) {
  try { sheet_('Audit').appendRow([new Date(), who, action, student || '', safe_(details || '')]); } catch (e) {}
}
function rowToStudent_(r, row) {
  const s = { row: row, examiner: norm_(r[0]), exEmail: normEmail_(r[1]), no: normNo_(r[2]), first: norm_(r[3]), last: norm_(r[4]),
    email: norm_(r[5]), email2: norm_(r[6]), mark1: r[7], mark2: r[8], total: r[9], grade: norm_(r[10]), sim: r[11],
    appL: norm_(r[12]), accL: norm_(r[13]), report: norm_(r[14]), logbook: norm_(r[15]), notes: norm_(r[16]),
    updated: r[17] ? fmt_(r[17]) : '', updatedBy: norm_(r[18]) };
  s.complete = s.mark1 !== '' && s.mark2 !== '' && !!s.grade && s.sim !== '' && !!s.appL && !!s.accL && !!s.report && !!s.logbook;
  return s;
}
function allStudents_() {
  const sh = sheet_('Students'), n = sh.getLastRow();
  if (n < 2) return [];
  return sh.getRange(2, 1, n - 1, NCOLS).getValues().map((r, i) => rowToStudent_(r, i + 2));
}
function pub_(s) {   // what leaves the server for an examiner (no row numbers / examiner e-mail)
  const o = Object.assign({}, s); delete o.row; delete o.exEmail; return o;
}

/* ===================== examiner: one-time code ===================== */
function otpDigits_() {
  const n = parseInt(Utilities.getUuid().replace(/-/g, '').slice(0, 12), 16);
  return ('000000' + (n % 1000000)).slice(-6);
}

/** Always answers the same way, whether or not the e-mail is on the list (no e-mail guessing). */
function requestCode(emailRaw) {
  const email = normEmail_(emailRaw);
  if (!validEmail_(email)) throw new Error('Enter a valid e-mail address.');
  const c = CacheService.getScriptCache(), cd = 'cd|' + hash_(email), hr = 'hr|' + hash_(email);
  if (c.get(cd)) throw new Error('Please wait one minute before requesting another code.');
  const n = Number(c.get(hr) || 0);
  if (n >= 5) throw new Error('Too many code requests for this e-mail. Try again in an hour.');
  c.put(cd, '1', 60);
  c.put(hr, String(n + 1), 3600);
  const mine = allStudents_().filter(s => s.exEmail === email);
  if (mine.length) {
    const code = otpDigits_();
    c.put('otp|' + hash_(email), JSON.stringify({ h: hash_(code + '|' + email), att: 0, exp: Date.now() + OTP_MINUTES * 60000 }), OTP_MINUTES * 60);
    try {
      MailApp.sendEmail(email, 'Summer training - your one-time code',
        'Your one-time code is: ' + code + '\n\nIt is valid for ' + OTP_MINUTES + ' minutes and can be used once.\n' +
        'If you did not ask for it, ignore this e-mail.');
    } catch (e) { audit_('system', 'MAIL_FAILED', '', String(e.message || e)); }
  }
  return { ok: true };
}

function verifyCode(emailRaw, codeRaw) {
  const email = normEmail_(emailRaw), code = norm_(codeRaw), c = CacheService.getScriptCache();
  const k = 'otp|' + hash_(email), bad = new Error('Invalid or expired code. Request a new one.');
  const raw = c.get(k);
  if (!raw) throw bad;
  const o = JSON.parse(raw);
  if (Date.now() > o.exp || o.att >= 5) { c.remove(k); throw bad; }
  if (hash_(code + '|' + email) !== o.h) { o.att++; c.put(k, JSON.stringify(o), OTP_MINUTES * 60); throw bad; }
  c.remove(k);                                   // one use only
  const token = Utilities.getUuid();
  c.put('ex|' + token, email, SESSION_HOURS * 3600);
  audit_(email, 'LOGIN', '', '');
  return { token: token };
}
function ex_(t) {
  const e = t && CacheService.getScriptCache().get('ex|' + t);
  if (!e) throw new Error('Session expired. Please sign in again.');
  return e;
}
function examinerLogout(t) { if (t) CacheService.getScriptCache().remove('ex|' + t); return true; }

/* ===================== examiner: students ===================== */
function getMyStudents(t) {
  const email = ex_(t), s = getSettings_();
  const mine = allStudents_().filter(x => x.exEmail === email);
  if (!mine.length) throw new Error('No students are assigned to this e-mail.');
  return { name: mine[0].examiner, email: email, open: s.open, maxTotal: s.maxTotal, announcement: s.announcement,
           title: s.title, students: mine.map(pub_) };
}

function num_(v, label, min, max) {
  const x = norm_(v);
  if (x === '') return '';
  const n = Number(x.replace(',', '.'));
  if (!isFinite(n) || n < min || n > max) throw new Error(label + ' must be a number between ' + min + ' and ' + max + '.');
  return Math.round(n * 100) / 100;
}
function pick_(v, allowed, label) {
  const x = norm_(v).toUpperCase();
  if (allowed.indexOf(x) < 0) throw new Error('Invalid value for ' + label + '.');
  return x;
}

function saveStudent(t, noRaw, f) {
  const email = ex_(t), s = getSettings_();
  if (!s.open) throw new Error('Grade entry is closed by the administrator.');
  const no = normNo_(noRaw);
  f = f || {};
  const m1 = num_(f.mark1, 'Mark 1', 0, s.maxTotal), m2 = num_(f.mark2, 'Mark 2', 0, s.maxTotal);
  const total = (m1 !== '' && m2 !== '') ? Math.round((m1 + m2) * 100) / 100 : '';
  if (total !== '' && total > s.maxTotal) throw new Error('Total (' + total + ') cannot be more than ' + s.maxTotal + '.');
  const grade = pick_(f.grade, ['', 'S', 'U'], 'Grade');
  const sim = num_(f.sim, 'Similarity', 0, 100);
  const yn = ['', 'YES', 'NO'];
  const appL = pick_(f.appL, yn, 'Application L.'), accL = pick_(f.accL, yn, 'Acceptance L.'),
        report = pick_(f.report, yn, 'Report'), logbook = pick_(f.logbook, yn, 'Logbook');
  const notes = norm_(f.notes);
  if (notes.length > 1000) throw new Error('Notes are too long (max 1000 characters).');

  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const sh = sheet_('Students'), n = sh.getLastRow();
    const keys = n > 1 ? sh.getRange(2, 1, n - 1, 3).getValues() : [];
    let row = 0;
    for (let i = 0; i < keys.length; i++) {
      if (normNo_(keys[i][2]) === no && normEmail_(keys[i][1]) === email) { row = i + 2; break; }   // only YOUR students
    }
    if (!row) throw new Error('Student not found in your list.');
    sh.getRange(row, C.MARK1, 1, 10).setValues([[m1, m2, total, grade, sim, appL, accL, report, logbook, safe_(notes)]]);
    sh.getRange(row, C.UPDATED, 1, 2).setValues([[new Date(), email]]);
    audit_(email, 'SAVE', no, JSON.stringify({ m1: m1, m2: m2, total: total, grade: grade, sim: sim, appL: appL, accL: accL, report: report, logbook: logbook }));
    return pub_(rowToStudent_(sh.getRange(row, 1, 1, NCOLS).getValues()[0], row));
  } finally { lock.releaseLock(); }
}

/* ===================== admin ===================== */
function adminLogin(pw) {
  const c = CacheService.getScriptCache();
  const fails = Number(c.get('adm_fail') || 0);
  if (fails >= 5) throw new Error('Too many wrong attempts. Try again in 15 minutes.');
  const real = PropertiesService.getScriptProperties().getProperty('ADMIN_PASSWORD');
  if (!real) throw new Error('Admin password is not set (Project Settings > Script properties > ADMIN_PASSWORD).');
  if (String(pw) !== real) { c.put('adm_fail', String(fails + 1), 900); throw new Error('Wrong password.'); }
  const t = Utilities.getUuid();
  c.put('adm_' + t, '1', 21600);
  return t;
}
function adminLogout(t) { if (t) CacheService.getScriptCache().remove('adm_' + t); return true; }
function adm_(t) { if (!t || !CacheService.getScriptCache().get('adm_' + t)) throw new Error('Session expired. Log in again.'); }

function adminOverview(t) {
  adm_(t);
  const st = allStudents_(), ex = {};
  st.forEach(s => {
    const e = ex[s.exEmail] = ex[s.exEmail] || { name: s.examiner, email: s.exEmail, count: 0, done: 0 };
    e.count++; if (s.complete) e.done++;
  });
  return { settings: getSettings_(), tz: Session.getScriptTimeZone(), sheetUrl: db_().getUrl(),
           examiners: Object.keys(ex).map(k => ex[k]), students: st.map(s => { const o = Object.assign({}, s); delete o.row; return o; }) };
}

function adminSaveSettings(t, o) {
  adm_(t);
  const mt = Number(o.maxTotal);
  if (!(mt >= 1 && mt <= 1000)) throw new Error('Max total must be between 1 and 1000.');
  const s = { title: norm_(o.title).slice(0, 120) || DEFAULTS.title, open: !!o.open, maxTotal: mt,
              announcement: norm_(o.announcement).slice(0, 1000) };
  PropertiesService.getScriptProperties().setProperty('SETTINGS', JSON.stringify(s));
  return s;
}

/** Parses the pasted/loaded list. Needs: examiner name, examiner e-mail, student number, first name, surname. */
function parseList_(text) {
  const lines = String(text || '').split(/\r?\n/).filter(l => l.trim());
  if (!lines.length) throw new Error('The list is empty.');
  const h0 = lines[0];
  const delim = h0.indexOf('\t') >= 0 ? '\t' : (h0.split(';').length > h0.split(',').length ? ';' : ',');
  let rows = lines.map(l => l.split(delim).map(c => c.replace(/^"|"$/g, '').trim()));
  let idx = { examiner: 0, exEmail: 1, no: 2, first: 3, last: 4, email: 5, email2: 6 };
  const head = rows[0].map(c => c.toLowerCase().replace(/\s+/g, ' '));
  const isHeader = head.some(c => /examiner|st\.?\s?no|surname/.test(c));
  if (isHeader) {
    const ee = /(e-?mail|eamil)/;
    idx.exEmail = head.findIndex(c => /examiner/.test(c) && ee.test(c));
    idx.examiner = head.findIndex((c, i) => /examiner/.test(c) && i !== idx.exEmail);
    idx.no = head.findIndex(c => /(st\.?\s?no|student)/.test(c));
    idx.first = head.findIndex(c => /first/.test(c));
    idx.last = head.findIndex(c => /(surname|last)/.test(c));
    idx.email2 = head.findIndex(c => /second/.test(c));
    idx.email = head.findIndex((c, i) => ee.test(c) && i !== idx.exEmail && i !== idx.email2 && !/examiner/.test(c));
    const missing = ['examiner', 'exEmail', 'no', 'first', 'last'].filter(k => idx[k] < 0);
    if (missing.length) throw new Error('Could not find these columns in the header row: ' + missing.join(', ') +
      '. Expected: Examiner, Examiner Email, St.No., First Name, Surname, E-mail, Second E-mail.');
    rows = rows.slice(1);
  }
  const out = [], warnings = [], seen = {};
  const g = (r, k) => idx[k] >= 0 ? norm_(r[idx[k]]) : '';
  rows.forEach((r, i) => {
    const line = i + (isHeader ? 2 : 1), no = normNo_(g(r, 'no')), exEmail = normEmail_(g(r, 'exEmail'));
    if (!validNo_(no)) return warnings.push('Row ' + line + ': invalid student number "' + no + '" - skipped.');
    if (!validEmail_(exEmail)) return warnings.push('Row ' + line + ' (' + no + '): invalid examiner e-mail "' + exEmail + '" - skipped.');
    if (!g(r, 'examiner')) warnings.push('Row ' + line + ' (' + no + '): examiner name is empty.');
    if (seen[no]) return warnings.push('Row ' + line + ': student ' + no + ' appears twice - the first one is kept.');
    seen[no] = true;
    const e1 = g(r, 'email'), e2 = g(r, 'email2');
    if (e1 && !validEmail_(normEmail_(e1))) warnings.push('Row ' + line + ' (' + no + '): student e-mail looks invalid.');
    out.push({ examiner: g(r, 'examiner'), exEmail: exEmail, no: no, first: g(r, 'first'), last: g(r, 'last'), email: e1, email2: e2 });
  });
  if (!out.length) throw new Error('No valid rows found.' + (warnings.length ? ' ' + warnings[0] : ''));
  return { rows: out, warnings: warnings };
}

/** Adds new students and updates names/examiners of existing ones. Grades already entered are NEVER touched.
 *  removeMissing=true also deletes students that are not in the file. dryRun=true only reports what would happen. */
function adminImport(t, text, removeMissing, dryRun) {
  adm_(t);
  const p = parseList_(text), sh = sheet_('Students');
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const existing = allStudents_(), byNo = {};
    existing.forEach(s => byNo[s.no] = s);
    const inFile = {}; p.rows.forEach(r => inFile[r.no] = true);
    const add = [], upd = [], reassigned = [];
    let same = 0;
    p.rows.forEach(r => {
      const o = byNo[r.no];
      if (!o) return add.push(r);
      const changed = o.examiner !== r.examiner || o.exEmail !== r.exEmail || o.first !== r.first || o.last !== r.last || o.email !== r.email || o.email2 !== r.email2;
      if (!changed) return same++;
      upd.push({ r: r, row: o.row });
      if (o.exEmail !== r.exEmail && (o.updated || o.mark1 !== '' || o.grade)) reassigned.push(r.no + ' (' + o.examiner + ' -> ' + r.examiner + ')');
    });
    const missing = existing.filter(s => !inFile[s.no]);
    const ex = {}; p.rows.forEach(r => { const e = ex[r.exEmail] = ex[r.exEmail] || { name: r.examiner, email: r.exEmail, count: 0 }; e.count++; });
    const res = { total: p.rows.length, added: add.length, updated: upd.length, unchanged: same, missing: missing.length,
                  removing: removeMissing ? missing.length : 0, missingWithGrades: missing.filter(s => s.updated || s.mark1 !== '' || s.grade).length,
                  reassignedWithGrades: reassigned.slice(0, 20), examiners: Object.keys(ex).map(k => ex[k]), warnings: p.warnings, done: false };
    if (dryRun) return res;

    upd.forEach(u => sh.getRange(u.row, 1, 1, 7).setValues([[u.r.examiner, u.r.exEmail, u.r.no, u.r.first, u.r.last, u.r.email, u.r.email2]]));
    if (add.length) {
      const start = sh.getLastRow() + 1;
      if (sh.getMaxRows() < start + add.length - 1) sh.insertRowsAfter(sh.getMaxRows(), start + add.length - 1 - sh.getMaxRows());
      sh.getRange(start, 1, add.length, 7).setValues(add.map(r => [r.examiner, r.exEmail, r.no, r.first, r.last, r.email, r.email2]));
    }
    if (removeMissing) missing.map(s => s.row).sort((a, b) => b - a).forEach(r => sh.deleteRow(r));   // bottom-up
    audit_('admin', 'IMPORT', '', JSON.stringify({ added: res.added, updated: res.updated, removed: res.removing }));
    res.done = true;
    return res;
  } finally { lock.releaseLock(); }
}
