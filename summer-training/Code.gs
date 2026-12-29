/**
 * Summer Training - grade entry for examiners
 * Examiner page : <web app URL>               (e-mail + one-time code)
 * Admin page    : <web app URL>?page=admin    (password = Script Property ADMIN_PASSWORD)
 */
const DEFAULTS = {
  title: 'Summer training examiner and student list access (Fall 26-27)',
  open: true,            // false = examiners can look but not save
  announcement: '',
  dueDate: '',           // 'yyyy-MM-ddTHH:mm' in the script time zone; empty = no due date
  lockAfterDue: true,    // true = nobody can save after the due date
  reminders: true,       // automatic grade reminder on/off (off when gradeRemindDays is saved empty)
  studentAccess: true,   // students may sign in (e-mail or second e-mail from the list) to see who their examiner is
  footer: '',            // text at the bottom of the sign-in / examiner / student page, e.g. 'Developed by ...'
  round: 'Fall 26-27',   // name of the CURRENT round; each finished round is archived under its own name
  defaultJury: 2,        // approvals needed to confirm a form, INCLUDING the examiner's own (1-5); the admin can set it per examiner
  studentNote: 'Please contact your examiner by e-mail to arrange the day and time of your interview and to get any other information about your summer training evaluation.',
  contactDue: '',        // optional: last day/time for students to contact their examiner ('yyyy-MM-ddTHH:mm')
  reports: true,         // students may e-mail their report (PDF) to their examiner from the student page
  absentOption: false,   // examiners may mark a student as 'did not attend' (grade U, reason required); the admin switches this on/off
  incompleteOption: false, // examiners may give a student the grade I (incomplete; reason required); the admin switches this on/off
  reportDue: '',         // optional: last day/time for students to send the report ('yyyy-MM-ddTHH:mm')
  incToUDate: '',        // optional: from this moment every grade I (incomplete) is changed to U automatically ('yyyy-MM-ddTHH:mm'; empty = never)
  // automatic reminders to examiners: how many days before each deadline they are sent (0 = the day itself; empty = none). Only the dates change every round.
  gradeRemindDays: '2, 1, 0',  // before dueDate
  incRemindDays: '7, 2',       // before incToUDate
  reportNote: 'Please note: this upload is only to check the format, content and other details of your report. It is NOT the final submission. The final submission will be made during the interview.',   // shown to students above the report box, and added to the report e-mails (empty = none)
  rememberDays: 30,      // 'Remember this computer' on the code page: how many days (0 = switched off, max 90)
  messages: true,        // examiners can write a message to each of their students (shown on the student page)
  messageEmail: true,    // ... and the student also gets it by e-mail (replies go to the examiner)
  approvalEmail: true,   // e-mail each jury member when an examiner sends a form for their approval
  notFoundHint: true,    // a student number that is not in the list gets a pop-up asking the student to check the registration (tells anyone whether a number is listed)
  notFoundText: 'Your student number was not found in the CVLE 300 / INSM 300 summer training list.\n\nPlease check that:\n1. you typed your student number correctly (not your e-mail address), and\n2. you are registered for CVLE 300 / INSM 300 (summer training) in this semester.\n\nIf you are sure you are registered, please contact your summer training coordinator.'
};
const REPORT_MAX_MB = 10;            // largest report (PDF) a student can send
const MSG_HEADERS = ['Sent at', 'St.No.', 'Student', 'Examiner', 'Examiner e-mail', 'Message', 'E-mail to student', 'Read by student at'];
const MSG_MAX_CHARS = 1000, MSG_MAX_PER_STUDENT = 30, MSG_COOLDOWN_S = 10;
const DEVICE_HEADERS = ['Created (ms)', 'Expires (ms)', 'Token hash', 'Who', 'Role', 'Last used (ms)'];
const DEVICE_MAX_PER_USER = 5;       // remembered computers per person; the oldest is dropped
const REPORT_MAX_SENDS = 3;          // how many times one student can send a report per round (a corrected version counts too)
const REPORT_HEADERS = ['Sent at', 'St.No.', 'Student', 'Examiner', 'Examiner e-mail', 'File', 'Size (KB)', 'Confirmation to student'];
const ROUND_HEADERS = ['Archived at', 'Round', 'Students', 'Complete', 'Finalized', 'Archived forms', 'Spreadsheet ID', 'Link', 'Page title', 'Due date'];
const CODE_REQUESTS_PER_HOUR = 15;   // code requests per e-mail address or student number per hour (and 1 minute between two requests)
const STUDENT_CODES_PER_HOUR = 60;   // brake for code requests that are not from an examiner address (students and strangers alike)
const MAIL_RESERVE = 20;             // e-mails per day kept back for examiners and reminders; students get no code below this
const REMINDER_HOUR = 9; // the daily reminder runs around 09:00 (script time zone)
const SIM_LABEL = 'Similarity/AI contents (%)', SIM_LABEL_OLD = 'Similarity (%)';   // the number from Turnitin
const REQUIRED = [['sim', SIM_LABEL], ['simDec', 'Your decision (similarity/AI)'], ['simWhy', 'Reason for your decision'], ['appL', 'Application L.'], ['accL', 'Acceptance L.'], ['report', 'Report'], ['logbook', 'Logbook']];
// The 11 rows of the evaluation form, each rated 1 (Low) .. 5 (High).  g=1: report based (Mark 1), g=2: presentation/format (Mark 2)
const RATINGS = [
  { k: 'ra',  g: 1, label: '(a)',    header: '(a) Onsite activities',            text: 'Experience in at least 5 onsite construction activities related to Civil Engineering.' },
  { k: 'rb',  g: 1, label: '(b)',    header: '(b) Knowledge/skills applied',     text: 'Explanation of what knowledge and skills learned in school were applied.' },
  { k: 'rc',  g: 1, label: '(c)',    header: '(c) Problems and solutions',       text: 'Explanation of Civil Engr./Constructions problems encountered and solutions provided.' },
  { k: 'rd',  g: 1, label: '(d)',    header: '(d) Professional/ethical issues',  text: 'Explanation of professional issues and work-related ethical issues encountered' },
  { k: 'rd2', g: 1, label: '(d) how the issue was handled', header: '(d) How the issue was handled', text: 'How the issue was handled or managed by the company or institution.' },
  { k: 're',  g: 1, label: '(e)',    header: '(e) Teamwork',                     text: 'Explanation of teamwork(s)/shared task that were involved including the role/function.' },
  { k: 'rf',  g: 1, label: '(f)',    header: '(f) Self-learning',                text: 'Explanation of self-learning that was done. Source/Field/Application' },
  { k: 'rg',  g: 1, label: '(g)',    header: '(g) New tools/technologies',       text: 'Explanation of new tools or technologies that was encountered.' },
  { k: 'rh',  g: 1, label: '(h)',    header: '(h) Economic/environmental impact', text: 'Explanation of what was learned about the economic/environmental impact of the engineering solutions' },
  { k: 'ri',  g: 2, label: '(i)',    header: '(i) Oral presentation',            text: 'Quality of the oral presentation, quality of technical information presented and answers to questions.' },
  { k: 'rj',  g: 2, label: '(j)',    header: '(j) Report format',                text: 'Ease of understanding, quality of technical information presented and report format (figures, photos, drawings, etc.)' }
];
const MAX1 = 45, MAX2 = 10;   // 9 items x 5 and 2 items x 5
const DB_NAME = 'Summer Training Database';
const OTP_MINUTES = 10;
const SESSION_HOURS = 6;
const C = { EXAMINER: 1, EXAMINER_EMAIL: 2, NO: 3, FIRST: 4, LAST: 5, EMAIL: 6, EMAIL2: 7,
            MARK1: 8, MARK2: 9, TOTAL: 10, GRADE: 11, SIM: 12, APPL: 13, ACCL: 14, REPORT: 15,
            LOGBOOK: 16, NOTES: 17, UPDATED: 18, UPDATED_BY: 19, R1: 20, FIN: 31, FIN_BY: 32, JURY_NEED: 33, JURY_INV: 34, APPR: 35, ABSENT: 36, INCOMPLETE: 37, HADI: 38 };   // R1..R1+10 = the 11 ratings
const NCOLS = 38;
const ROUND_COL = 39;   // 'Round': only for people reading the Sheet. It is after the form columns, so nothing else moves; the code never reads grades from it
const SIMD_COL = 40, SIMW_COL = 41;   // the examiner's decision about the similarity and the reason; also after the form columns, so nothing else moves
const EXTRA_HEADERS = ['Round', 'Similarity decision', 'Reason for the similarity decision'];   // columns 39, 40, 41
const SHEET_COLS = NCOLS + EXTRA_HEADERS.length;
const SIM_DECISIONS = { ACCEPT: 'Acceptable', CORRECT: 'Report must be corrected' };   // what the Sheet shows
const STUDENT_HEADERS = ['Examiner', 'Examiner Email', 'St.No.', 'First Name', 'Surname', 'E-mail', 'Second E-mail',
  'Mark 1', 'Mark 2', 'Total (Mark 1 + Mark 2)', 'Grade (S/U)', SIM_LABEL, 'Application L.', 'Acceptance L.',
  'Report', 'Logbook', 'Notes', 'Last Updated', 'Updated By',
  '(a)', '(b)', '(c)', '(d)', '(d) 2nd line', '(e)', '(f)', '(g)', '(h)', '(i)', '(j)', 'Finalized (signed) at', 'Finalized by', 'Jury approvals needed', 'Jury invited', 'Approvals (JSON)', 'Absent (did not attend)', 'Incomplete (I)', 'Had grade I (may finish until the I-to-U date)'];

/* ===================== web entry ===================== */
function doGet(e) {
  const admin = e && e.parameter && e.parameter.page === 'admin';
  const s = getSettings_();
  const t = HtmlService.createTemplateFromFile(admin ? 'Admin' : 'Index');
  t.info = JSON.stringify({ title: s.title, open: s.open, announcement: s.announcement, footer: s.footer,
                            otpMinutes: OTP_MINUTES, rememberDays: s.rememberDays }).replace(/</g, '\\u003c');
  return t.evaluate().setTitle(admin ? 'Admin - ' + s.title : s.title)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/* ===================== settings & storage ===================== */
function getSettings_() {
  let s = {};
  try { s = JSON.parse(PropertiesService.getScriptProperties().getProperty('SETTINGS') || '{}'); } catch (e) {}
  return Object.assign({}, DEFAULTS, s);
}
function validDue_(x) {   // real calendar check (the date parser alone may roll month 13 over to next year)
  const m = /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)$/.exec(x || '');
  if (!m) return false;
  const n = m.slice(1).map(Number), d = new Date(Date.UTC(n[0], n[1] - 1, n[2], n[3], n[4]));
  return d.getUTCFullYear() === n[0] && d.getUTCMonth() === n[1] - 1 && d.getUTCDate() === n[2] && n[3] < 24 && n[4] < 60;
}
function localMs_(str) {
  if (!str || !validDue_(str)) return null;
  try {
    const ms = Utilities.parseDate(str, Session.getScriptTimeZone(), "yyyy-MM-dd'T'HH:mm").getTime();
    return isNaN(ms) ? null : ms;
  } catch (e) { return null; }
}
function dueMs_(s) { return localMs_(s.dueDate); }
function dueText_(ms) {
  const tz = Session.getScriptTimeZone();
  return ms === null ? '' : Utilities.formatDate(new Date(ms), tz, "EEEE, d MMMM yyyy 'at' HH:mm") + ' (' + tz + ')';
}
/** Can examiners save right now? */
function windowState_(s) {
  if (!s.open) return { open: false, reason: 'Grade entry is closed by the administrator.' };
  const d = dueMs_(s);
  if (s.lockAfterDue && d !== null && Date.now() > d) return { open: false, dueOnly: true, reason: 'The due date has passed, so grade entry is closed. Contact the administrator.' };
  return { open: true, reason: '' };
}
/** After the due date a student who has had the grade I may still be completed until the I-to-U date. */
function lateOk_(s, w, st) {
  if (w.open) return true;
  if (!w.dueOnly || !st || !st.hadI) return false;
  const iu = localMs_(s.incToUDate);
  return iu !== null && Date.now() < iu;
}
/** Column of 'Finalized (signed) at' in an 'Archived forms' row (3 extra columns in front of the export columns). */
function archFinIdx_() { return 3 + exportHeaders_().indexOf('Finalized (signed) at'); }
function ARCHIVE_HEADERS() { return ['Archived at', 'Reason', 'Moved to'].concat(exportHeaders_()); }
let _ss = null;
function db_() {
  if (_ss) return _ss;
  const p = PropertiesService.getScriptProperties();
  let ss, id = p.getProperty('DB_ID');
  if (id) { try { ss = SpreadsheetApp.openById(id); } catch (e) {} }
  if (!ss) { ss = SpreadsheetApp.create(DB_NAME); p.setProperty('DB_ID', ss.getId()); ss.getSheets()[0].setName('Students'); }
  ensureColumns_(initSheet_(ss, 'Students', STUDENT_HEADERS));
  initSheet_(ss, 'Audit', ['Time', 'Who', 'Action', 'Student', 'Details']);
  const ash = initSheet_(ss, 'Archived forms', ARCHIVE_HEADERS());
  {   // older Sheets get the titles of the new last columns
    const ah = ARCHIVE_HEADERS(), max = ash.getMaxColumns();
    if (max < ah.length) ash.insertColumnsAfter(max, ah.length - max);
    const have = ash.getRange(1, 1, 1, ah.length).getValues()[0];
    ah.forEach((h, i) => { if (have[i] === '' || (h === SIM_LABEL && have[i] === SIM_LABEL_OLD)) ash.getRange(1, i + 1, 1, 1).setValue(h); });
  }
  initSheet_(ss, 'Rounds', ROUND_HEADERS);
  initSheet_(ss, 'Reports', REPORT_HEADERS);
  initSheet_(ss, 'Devices', DEVICE_HEADERS);
  initSheet_(ss, 'Messages', MSG_HEADERS);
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
/** Sheets made by an older version get the new columns (the 11 ratings) added at the end. */
function ensureColumns_(sh) {
  if (sh.getMaxColumns() < SHEET_COLS) sh.insertColumnsAfter(sh.getMaxColumns(), SHEET_COLS - sh.getMaxColumns());
  const have = sh.getRange(1, 1, 1, NCOLS).getValues()[0];
  let changed = false;
  for (let i = 0; i < NCOLS; i++) if (!have[i] || (i === C.SIM - 1 && have[i] === SIM_LABEL_OLD)) { have[i] = STUDENT_HEADERS[i]; changed = true; }
  if (changed) sh.getRange(1, 1, 1, NCOLS).setValues([have]).setFontWeight('bold').setBackground('#e8eefc');
  EXTRA_HEADERS.forEach((h, i) => {
    const col = NCOLS + 1 + i;
    if (String(sh.getRange(1, col, 1, 1).getValue()) === h) return;
    const used = sh.getRange(1, col, Math.max(sh.getLastRow(), 1), 1).getValues().some(r => r[0] !== '');
    if (used) sh.insertColumnsAfter(col - 1, 1);   // a column somebody added by hand is kept: it moves one place to the right
    sh.getRange(1, col, 1, 1).setValue(h).setFontWeight('bold').setBackground('#e8eefc');
    sh.getRange(1, col, sh.getMaxRows(), 1).setNumberFormat('@');
  });
  return sh;
}
/** Writes the round name in every student row (and removes it from rows without a student). Call it while holding the script lock. */
function fillRound_(sh, round) {
  const n = sh.getLastRow();
  if (n < 2) return;
  const nos = sh.getRange(2, C.NO, n - 1, 1).getValues(), rg = sh.getRange(2, ROUND_COL, n - 1, 1), have = rg.getValues();
  const want = nos.map(r => [normNo_(r[0]) ? safe_(round) : '']);
  if (want.some((w, i) => w[0].replace(/^'/, '') !== String(have[i][0]))) rg.setValues(want);
}
/** The database Sheet shows the current round: in its file name and in the 'Round' column. A file name you chose yourself is not changed. */
function showRound_() {
  const ss = db_(), round = getSettings_().round, name = DB_NAME + ' - ' + round;
  if (ss.getName() !== name && ss.getName().indexOf(DB_NAME) === 0) ss.rename(name);
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return;   // busy: the next opening of the admin page does it
  try { fillRound_(sheet_('Students'), round); } finally { lock.releaseLock(); }
}
function sheet_(n) { return db_().getSheetByName(n); }
/** Run once from the editor: authorizes everything and creates the database Sheet. */
function setup() {
  Logger.log('Database: ' + db_().getUrl());
  Logger.log('Admin password set: ' + !!PropertiesService.getScriptProperties().getProperty('ADMIN_PASSWORD'));
  Logger.log('E-mails you can still send today: ' + MailApp.getRemainingDailyQuota());
  try { const s = getSettings_(); ensureReminderTrigger_(wantsDaily_(s)); ensureIncTrigger_(!!s.incToUDate); Logger.log('Daily reminder scheduled: ' + hasTrigger_()); }
  catch (e) { Logger.log('Reminder trigger problem: ' + e.message); }
}

/* ===================== helpers ===================== */
function norm_(v) { return String(v == null ? '' : v).trim(); }
function normNo_(v) { return norm_(v).toUpperCase(); }
function normEmail_(v) { return norm_(v).toLowerCase(); }
function validEmail_(e) { return e.length <= 254 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e); }
function validNo_(n) { return /^[A-Z0-9]{4,20}$/.test(n); }
function safe_(v) { v = norm_(v); return /^[=+\-@]/.test(v) ? "'" + v : v; }   // formula-injection guard
function fmt_(d) { return Utilities.formatDate(new Date(d), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm'); }
/** Google Sheets turns text like "2026-12-01 10:30" into a real date; the browser cannot receive Date objects, so turn them back into text. */
function cell_(v) { return Object.prototype.toString.call(v) === '[object Date]' ? fmt_(v) : v; }
function hash_(s) { return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s)); }
function audit_(who, action, student, details) {
  try { sheet_('Audit').appendRow([new Date(), who, action, student || '', safe_(details || '')]); } catch (e) {}
}
function rowToStudent_(r, row) {
  const s = { row: row, examiner: norm_(r[0]), exEmail: normEmail_(r[1]), no: normNo_(r[2]), first: norm_(r[3]), last: norm_(r[4]),
    email: norm_(r[5]), email2: norm_(r[6]), mark1: r[7], mark2: r[8], total: r[9], grade: norm_(r[10]), sim: r[11],
    appL: norm_(r[12]), accL: norm_(r[13]), report: norm_(r[14]), logbook: norm_(r[15]), notes: norm_(r[16]),
    updated: r[17] ? fmt_(r[17]) : '', updatedBy: norm_(r[18]) };
  RATINGS.forEach((x, i) => { s[x.k] = r[19 + i] === undefined ? '' : r[19 + i]; });
  s.finalized = !!r[30]; s.finalizedAt = r[30] ? fmt_(r[30]) : ''; s.finalizedBy = norm_(r[31]);
  s.juryNeed = (r[32] === '' || r[32] === undefined) ? '' : Number(r[32]);
  s.invited = norm_(r[33]) ? norm_(r[33]).split(',').map(normEmail_).filter(Boolean) : [];
  let ap = [];
  try { const j = JSON.parse(String(r[34] || '[]')); if (Array.isArray(j)) ap = j; } catch (e) {}
  s.approvals = ap;                                    // [{e: e-mail, n: name, t: ISO time}]
  s.waiting = ap.length > 0 && !s.finalized;           // sent for jury approval, not all approvals in yet
  s.absent = String(r[35] || '').toUpperCase() === 'YES';   // examiner marked: did not attend (grade U, reason in Notes)
  s.incomplete = String(r[36] || '').toUpperCase() === 'YES';   // examiner gave the grade I (incomplete; reason in Notes)
  s.hadI = s.incomplete || String(r[37] || '').toUpperCase() === 'YES';   // has had the grade I: may still be completed after the due date, until the I-to-U date
  s.incU = s.incomplete && s.grade === 'U';                      // the I was changed to U automatically after the deadline
  s.openI = s.incomplete && s.grade === 'I';                      // grade I is assigned directly: no jury approval and no evaluation form; the examiner can replace it later
  s.simDec = Object.keys(SIM_DECISIONS).filter(k => SIM_DECISIONS[k] === norm_(r[SIMD_COL - 1]))[0] || '';   // '' on forms saved before this field existed: they stay complete
  s.simWhy = s.simDec ? norm_(r[SIMW_COL - 1]) : '';
  s.complete = s.absent ? (!!s.notes && s.grade === 'U') : s.incomplete ? ((!!s.notes || (s.simDec === 'CORRECT' && !!s.simWhy)) && (s.grade === 'I' || s.grade === 'U')) :
               (RATINGS.every(x => s[x.k] !== '') && s.mark1 !== '' && s.mark2 !== '' && !!s.grade &&
                s.sim !== '' && !!s.appL && !!s.accL && !!s.report && !!s.logbook);
  return s;
}
function studentsOf_(sh) {
  const n = sh ? sh.getLastRow() : 0;
  if (n < 2) return [];
  return sh.getRange(2, 1, n - 1, Math.min(SHEET_COLS, sh.getMaxColumns())).getValues().map((r, i) => rowToStudent_(r, i + 2)).filter(x => x.no);   // rows without a student number are not students
}
/** The current list. A grade I needs no jury approval, so an approval request or confirmation left on one (from before this rule) no longer locks it. */
function allStudents_() {
  return studentsOf_(sheet_('Students')).map(s => s.openI ? Object.assign(s, { finalized: false, finalizedAt: '', finalizedBy: '', juryNeed: '', invited: [], approvals: [], waiting: false }) : s);
}
function clearApproval_(sh, row) { sh.getRange(row, C.FIN, 1, 5).setValues([['', '', '', '', '']]); }   // Finalized at/by, approvals needed, jury invited, approvals
/** Jury members who have no students: { e-mail: name }. The admin adds them; they can sign in, be chosen as jury and approve. Kept for the next rounds. */
function extraJury_() { try { return JSON.parse(PropertiesService.getScriptProperties().getProperty('EXTRA_JURY') || '{}') || {}; } catch (e) { return {}; } }
/** e-mail -> name of everyone who can approve: the examiners of the list, then the extra jury members. */
function nameMap_(all) {
  const m = {}, x = extraJury_();
  all.forEach(s => { if (s.exEmail && !m[s.exEmail]) m[s.exEmail] = s.examiner; });
  Object.keys(x).forEach(e => { if (!m[e]) m[e] = x[e]; });
  return m;
}
function juryView_(s, nameBy) {
  const out = s.approvals.map(a => ({ email: a.e, name: a.n || nameBy[a.e] || a.e, state: 'approved', at: a.t ? fmt_(a.t) : '' }));
  s.invited.forEach(e => { if (!s.approvals.some(a => a.e === e)) out.push({ email: e, name: nameBy[e] || e, state: 'pending', at: '' }); });
  return out;
}
/** What leaves the server for an examiner: no row number, no examiner e-mail, jury shown as names + state. */
function pubForm_(s, nameBy) {
  const o = pub_(s); o.jury = juryView_(s, nameBy); o.needed = s.juryNeed; delete o.invited; delete o.approvals; return o;
}
function juryMap_() { try { return JSON.parse(PropertiesService.getScriptProperties().getProperty('JURY') || '{}'); } catch (e) { return {}; } }
/** Approvals needed for forms of this examiner, the examiner's own included (admin: per examiner, otherwise the default). */
function requiredFor_(email) {
  const n = Number(juryMap_()[normEmail_(email)]);
  return (n >= 1 && n <= 5) ? n : (Number(getSettings_().defaultJury) || 2);
}
function pub_(s) {   // what leaves the server for an examiner (no row numbers / examiner e-mail)
  const o = Object.assign({}, s); delete o.row; delete o.exEmail; return o;
}

/* ===================== examiner: one-time code ===================== */
function otpDigits_() {
  const n = parseInt(Utilities.getUuid().replace(/-/g, '').slice(0, 12), 16);
  return ('000000' + (n % 1000000)).slice(-6);
}

/** What was typed on the sign-in page: an e-mail address, or a student number. */
function parseId_(raw) {
  const v = norm_(raw);
  if (v.indexOf('@') >= 0) { const e = normEmail_(v); return validEmail_(e) ? { type: 'email', key: e, ik: e } : null; }
  const n = normNo_(v);
  return validNo_(n) ? { type: 'no', key: n, ik: 'no:' + n } : null;
}
/** 'examiner' if the e-mail is an Examiner Email or an extra jury member, 'student' if it is a student's E-mail or Second E-mail, else ''. */
function roleOf_(email, all) {
  let stu = false;
  for (let i = 0; i < all.length; i++) {
    if (all[i].exEmail === email) return 'examiner';
    if (normEmail_(all[i].email) === email || normEmail_(all[i].email2) === email) stu = true;
  }
  if (extraJury_()[email]) return 'examiner';
  return stu ? 'student' : '';
}

/** Always answers the same way, whether or not the e-mail / number is on the list (no guessing).
 *  Examiners type their e-mail. Students type a student number (code goes to the e-mail on file) or an e-mail. */
function requestCode(idRaw) {
  const id = parseId_(idRaw);
  if (!id) throw new Error('Enter a valid e-mail address or student number.');
  const c = CacheService.getScriptCache(), cd = 'cd|' + hash_(id.ik), hr = 'hq|' + hash_(id.ik);   // 'hq|' = the counter of this version (older counters are ignored)
  if (c.get(cd)) throw new Error('Please wait one minute before requesting another code.');
  const n = Number(c.get(hr) || 0);
  if (n >= CODE_REQUESTS_PER_HOUR) throw new Error('Too many code requests. Try again in an hour.');
  c.put(cd, '1', 60);
  c.put(hr, String(n + 1), 3600);
  const s = getSettings_(), all = allStudents_();
  let role = '', target = '', unknownNo = false;
  if (id.type === 'email') { role = roleOf_(id.key, all); if (role === 'student') role = ''; target = id.key; }   // students sign in with their student number only
  else {
    const st = all.filter(x => x.no === id.key)[0];
    unknownNo = !st;
    if (st) { role = 'student'; target = [normEmail_(st.email), normEmail_(st.email2)].filter((e, i, a) => validEmail_(e) && a.indexOf(e) === i).join(','); }   // the code goes to BOTH addresses of the student (one message)
  }
  let allowed = !!target && (role === 'examiner' || (role === 'student' && s.studentAccess));
  if (role !== 'examiner') {
    // one shared brake for students and unknown addresses alike, so nobody can use up the daily e-mail quota
    const gk = 'g|' + Math.floor(Date.now() / 3600000), g = Number(c.get(gk) || 0);
    if (g >= STUDENT_CODES_PER_HOUR) throw new Error('Too many sign-in requests right now. Please try again later.');
    c.put(gk, String(g + 1), 3600);
    if (allowed) { try { if (MailApp.getRemainingDailyQuota() <= MAIL_RESERVE) allowed = false; } catch (e) {} }
  }
  // a student number that is not in the list: tell the student (after the brakes above, so this cannot be used to scan the list quickly); e-mail addresses always get the neutral answer
  if (unknownNo && s.notFoundHint) return { ok: true, notFound: true, text: String(s.notFoundText || DEFAULTS.notFoundText) };
  if (allowed) {
    const code = otpDigits_();
    c.put('otp|' + hash_(id.ik), JSON.stringify({ h: hash_(code + '|' + id.ik), att: 0, exp: Date.now() + OTP_MINUTES * 60000 }), OTP_MINUTES * 60);
    try {
      MailApp.sendEmail(target, 'Summer training - your one-time code',
        'Your one-time code is: ' + code + '\n\nIt is valid for ' + OTP_MINUTES + ' minutes and can be used once.\n' +
        'If you did not ask for it, ignore this e-mail.');
    } catch (e) { audit_('system', 'MAIL_FAILED', '', String(e.message || e)); }
  }
  return { ok: true };
}

function verifyCode(idRaw, codeRaw, remember) {
  const code = norm_(codeRaw), c = CacheService.getScriptCache(), bad = new Error('Invalid or expired code. Request a new one.');
  const id = parseId_(idRaw);
  if (!id) throw bad;
  const k = 'otp|' + hash_(id.ik), raw = c.get(k);
  if (!raw) throw bad;
  const o = JSON.parse(raw);
  if (Date.now() > o.exp || o.att >= 5) { c.remove(k); throw bad; }
  if (hash_(code + '|' + id.ik) !== o.h) { o.att++; c.put(k, JSON.stringify(o), OTP_MINUTES * 60); throw bad; }
  c.remove(k);                                   // one use only
  const all = allStudents_();
  const role = id.type === 'email' ? roleOf_(id.key, all) : (all.some(x => x.no === id.key) ? 'student' : '');
  if (!role || (role === 'student' && (id.type === 'email' || !getSettings_().studentAccess))) throw bad;   // students: student number only
  const token = Utilities.getUuid();
  c.put((role === 'examiner' ? 'ex|' : 'stu|') + token, id.type === 'email' ? id.key : 'no:' + id.key, SESSION_HOURS * 3600);
  audit_(id.ik, role === 'examiner' ? 'LOGIN' : 'LOGIN_STUDENT', '', '');
  const out = { token: token, role: role };
  const days = getSettings_().rememberDays;
  if (remember === true && days > 0) out.device = newDevice_(id.type === 'email' ? id.key : 'no:' + id.key, role, days);
  return out;
}
function ex_(t) {
  const e = t && CacheService.getScriptCache().get('ex|' + t);
  if (!e) throw new Error('Session expired. Please sign in again.');
  return e;
}
function stu_(t) {
  const e = t && CacheService.getScriptCache().get('stu|' + t);
  if (!e) throw new Error('Session expired. Please sign in again.');
  return e;
}
/* ---- 'Remember this computer': a long random token kept in the browser; only its hash is stored here ---- */
function newDevice_(who, role, days) {
  const tok = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = sheet_('Devices'), n = sh.getLastRow(), now = Date.now();
    let rows = n > 1 ? sh.getRange(2, 1, n - 1, DEVICE_HEADERS.length).getValues() : [];
    rows = rows.filter(r => Number(r[1]) > now);                                  // drop expired ones
    const mine = rows.filter(r => r[3] === who).sort((a, b) => Number(a[0]) - Number(b[0]));
    const drop = mine.slice(0, Math.max(0, mine.length - (DEVICE_MAX_PER_USER - 1)));   // keep room for the new one
    rows = rows.filter(r => drop.indexOf(r) < 0);
    rows.push([now, now + days * 86400000, hash_(tok), who, role, now]);
    if (n > 1) sh.getRange(2, 1, n - 1, DEVICE_HEADERS.length).clearContent();
    sh.getRange(2, 1, rows.length, DEVICE_HEADERS.length).setValues(rows);
  } finally { lock.releaseLock(); }
  audit_(who, 'DEVICE_REMEMBERED', '', days + ' days');
  return tok;
}
function resumeDevice(devTok) {
  const bad = new Error('Please sign in again.'), c = CacheService.getScriptCache();
  const tok = String(devTok || '');
  if (!/^[0-9a-f]{64}$/.test(tok) || getSettings_().rememberDays <= 0) throw bad;
  if (Number(c.get('devfail') || 0) >= 30) throw bad;                           // brute-force brake (30 wrong tries per minute, all callers)
  const sh = sheet_('Devices'), n = sh.getLastRow(), now = Date.now(), h = hash_(tok);
  const rows = n > 1 ? sh.getRange(2, 1, n - 1, DEVICE_HEADERS.length).getValues() : [];
  let at = -1;
  for (let i = 0; i < rows.length; i++) if (rows[i][2] === h && Number(rows[i][1]) > now) { at = i; break; }
  if (at < 0) { c.put('devfail', String(Number(c.get('devfail') || 0) + 1), 60); throw bad; }
  const who = String(rows[at][3]), all = allStudents_();
  const isNo = who.indexOf('no:') === 0;
  const role = isNo ? (all.some(x => x.no === who.slice(3)) && getSettings_().studentAccess ? 'student' : '')   // still on the list? still allowed?
                    : (roleOf_(who, all) === 'examiner' ? 'examiner' : '');
  if (!role) throw bad;
  const token = Utilities.getUuid();
  c.put((role === 'examiner' ? 'ex|' : 'stu|') + token, who, SESSION_HOURS * 3600);
  if (now - Number(rows[at][5]) > 3600000) sh.getRange(at + 2, 6).setValue(now);
  audit_(isNo ? who.slice(3) : who, 'LOGIN_DEVICE', '', '');
  return { token: token, role: role };
}
function forgetDevice(devTok) {
  const tok = String(devTok || '');
  if (!/^[0-9a-f]{64}$/.test(tok)) return true;
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = sheet_('Devices'), n = sh.getLastRow(), h = hash_(tok);
    if (n > 1) {
      const rows = sh.getRange(2, 1, n - 1, DEVICE_HEADERS.length).getValues();
      for (let i = rows.length - 1; i >= 0; i--) if (rows[i][2] === h) { sh.deleteRow(i + 2); break; }
    }
  } finally { lock.releaseLock(); }
  return true;
}
/** Admin help for someone locked out by "Too many code requests" (15 per hour): clears the counters for one e-mail or student number. */
function adminResetLimit(t, idRaw) {
  adm_(t);
  const id = parseId_(idRaw);
  if (!id) throw new Error('Enter a valid e-mail address or student number.');
  const c = CacheService.getScriptCache(), h = hash_(id.ik);
  ['cd|' + h, 'hr|' + h, 'hq|' + h, 'otp|' + h].forEach(k => c.remove(k));
  audit_('admin', 'LIMIT_RESET', id.type === 'email' ? '' : id.key, id.type === 'email' ? id.key : '');
  return true;
}
function adminRevokeDevices(t) {
  adm_(t);
  const sh = sheet_('Devices'), n = sh.getLastRow();
  if (n > 1) sh.getRange(2, 1, n - 1, DEVICE_HEADERS.length).clearContent();
  audit_('admin', 'DEVICES_REVOKED', '', String(Math.max(0, n - 1)));
  return Math.max(0, n - 1);
}
function examinerLogout(t) { if (t) { const c = CacheService.getScriptCache(); c.remove('ex|' + t); c.remove('stu|' + t); } return true; }

/* ===================== student: sees only who the examiner is (read-only) ===================== */
function getMyExaminer(t) {
  const who = stu_(t), s = getSettings_();
  if (!s.studentAccess) throw new Error('Student sign-in is switched off by the administrator.');
  const byNo = who.indexOf('no:') === 0;   // signed in with the student number, or with an e-mail
  const mine = allStudents_().filter(x => byNo ? x.no === who.slice(3) : (normEmail_(x.email) === who || normEmail_(x.email2) === who));
  if (!mine.length) throw new Error('You are not in the student list any more.');
  const cd = localMs_(s.contactDue), log = reportLog_(), ml = s.messages ? msgLog_() : [];
  const out = { title: s.title, note: s.studentNote, contactDueMs: cd, contactDueText: dueText_(cd), serverNow: Date.now(),
           msgsOn: !!s.messages, reportsOn: !!s.reports, reportNote: s.reportNote, reportDueText: dueText_(localMs_(s.reportDue)), reportMaxMB: REPORT_MAX_MB, reportMaxSends: REPORT_MAX_SENDS,
           students: mine.map(x => {
             const info = reportInfo_(x.no, log), st = reportState_(s, x, info);
             return { no: x.no, first: x.first, last: x.last, examiner: x.examiner, examinerEmail: x.exEmail,
                      report: { sends: info.sends, last: info.last, lastFile: info.lastFile, left: Math.max(0, REPORT_MAX_SENDS - info.sends), open: st.open, reason: st.reason },
                      messages: s.messages ? stuMsgs_(ml, x.no) : [] };
           }) };
  if (s.messages) { try { markMsgsRead_(ml, mine.map(x => x.no)); } catch (e) {} }
  return out;
}

/* ===================== student: e-mail the report (PDF) to the allocated examiner ===================== */
function reportLog_() {
  const sh = sheet_('Reports'), n = sh ? sh.getLastRow() : 0;
  if (n < 2) return [];
  return sh.getRange(2, 1, n - 1, REPORT_HEADERS.length).getValues().map(r => ({ at: String(cell_(r[0])), no: normNo_(r[1]), file: String(r[5]) }));
}
function reportInfo_(no, log) {
  const mine = log.filter(x => x.no === no), last = mine[mine.length - 1];
  return { sends: mine.length, last: last ? last.at : '', lastFile: last ? last.file : '' };
}
/** Can this student send a report right now? (reason is shown to the student) */
function reportState_(s, st, info) {
  if (!s.reports) return { open: false, reason: 'Sending reports is switched off by the administrator.' };
  const rd = localMs_(s.reportDue);
  if (rd !== null && Date.now() > rd) return { open: false, reason: 'The last day to send the report has passed. Please contact your examiner.' };
  if (st.finalized) return { open: false, reason: 'Your evaluation has already been confirmed, so no more reports can be sent.' };
  if (!validEmail_(st.exEmail)) return { open: false, reason: 'Your examiner has no valid e-mail address in the list. Please contact the administrator.' };
  if (info.sends >= REPORT_MAX_SENDS) return { open: false, reason: 'You have used all ' + REPORT_MAX_SENDS + ' sends. Please contact your examiner if you need to send another version.' };
  return { open: true, reason: '' };
}
function cleanFile_(raw) {
  let n = norm_(raw).replace(/[\\\/:*?"<>|\u0000-\u001f]+/g, '_').replace(/^\.+/, '');
  if (!/\.pdf$/i.test(n)) throw new Error('Only PDF files can be sent. Save your report as a PDF and choose it again.');
  if (n.length <= 4) n = 'report.pdf';
  return n.length > 100 ? n.slice(0, 96) + '.pdf' : n;
}
/** The student sends the report; the server checks it and e-mails it (as an attachment) to the student's own examiner only.
 *  Reply-To is the student, so the examiner's reply (comments) goes straight to the student. Nothing is stored except a log line. */
/* ===================== examiner -> student messages ===================== */
function msgLog_() {
  const sh = sheet_('Messages'), n = sh ? sh.getLastRow() : 0;
  if (n < 2) return [];
  return sh.getRange(2, 1, n - 1, MSG_HEADERS.length).getValues().map((r, i) => ({ row: i + 2, at: String(cell_(r[0])), no: normNo_(r[1]),
    examiner: String(r[3]), exEmail: normEmail_(r[4]), text: String(r[5]), mail: String(r[6]), read: String(cell_(r[7]) || '') }));
}
/** What an examiner sees: only his or her own messages to this student, newest first. */
function msgsOf_(ml, no, email) {
  return ml.filter(m => m.no === no && m.exEmail === email).reverse().map(m => ({ at: m.at, text: m.text, mail: m.mail, read: m.read }));
}
/** What a student sees: all messages to this student number (from any of the student's examiners), newest first. */
function stuMsgs_(ml, no) {
  return ml.filter(m => m.no === no).reverse().map(m => ({ at: m.at, text: m.text, examiner: m.examiner, unread: !m.read }));
}
function cleanMsg_(raw) {
  return String(raw == null ? '' : raw).replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').replace(/\n{3,}/g, '\n\n').trim();
}
function sendStudentMessage(t, noRaw, textRaw) {
  const email = ex_(t), s = getSettings_();
  if (!s.messages) throw new Error('Messages to students are switched off by the administrator.');
  const no = normNo_(noRaw), st = allStudents_().filter(x => x.no === no && x.exEmail === email)[0];
  if (!st) throw new Error('Student not found in your list. Refresh the page.');
  const text = cleanMsg_(textRaw);
  if (text.length < 2) throw new Error('Write your message first.');
  if (text.length > MSG_MAX_CHARS) throw new Error('The message is too long (maximum ' + MSG_MAX_CHARS + ' characters).');
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const c = CacheService.getScriptCache(), ck = 'ms|' + email + '|' + no;
    if (c.get(ck)) throw new Error('Please wait a few seconds before sending another message to this student.');
    if (msgLog_().filter(m => m.no === no).length >= MSG_MAX_PER_STUDENT) throw new Error('The limit of ' + MSG_MAX_PER_STUDENT + ' messages to this student has been reached.');
    c.put(ck, '1', MSG_COOLDOWN_S);
    const at = fmt_(new Date()), name = (st.first + ' ' + st.last).replace(/[\r\n]+/g, ' ').trim();
    const addrs = [normEmail_(st.email), normEmail_(st.email2)].filter((e, i, a) => validEmail_(e) && a.indexOf(e) === i);
    let mail = 'not sent';
    if (!s.messageEmail) mail = 'e-mail switched off';
    else if (!addrs.length) mail = 'no valid e-mail address';
    else {
      let quota = 100;
      try { quota = MailApp.getRemainingDailyQuota(); } catch (e) {}
      if (quota < addrs.length + 3) mail = 'daily e-mail limit reached';
      else {
        const url = (function () { try { return ScriptApp.getService().getUrl(); } catch (e) { return ''; } })();
        try {
          MailApp.sendEmail({ to: addrs.join(','), replyTo: email, name: 'Summer training system',
            subject: 'Summer training - message from your examiner (' + no + ')',
            body: 'Dear ' + (st.first || 'student') + ',\n\nYour summer training examiner ' + (st.examiner || '') + ' sent you this message:\n\n----------\n' + text + '\n----------\n\n' +
                  'To answer, simply reply to this e-mail: your reply goes to your examiner (' + email + ').\n' +
                  (url ? 'You can also read the message on your student page (sign in with your student number): ' + url + '\n' : '') +
                  '\n(Automatic message of the summer training system.)' });
          mail = 'sent';
        } catch (e) { mail = 'not sent'; audit_('system', 'MESSAGE_MAIL_FAILED', no, String(e.message || e)); }
      }
    }
    sheet_('Messages').appendRow([at, no, safe_(name), safe_(st.examiner), email, safe_(text), mail, '']);
    audit_(email, 'MESSAGE_SENT', no, text.length + ' characters, e-mail: ' + mail);
    return { mail: mail, messages: msgsOf_(msgLog_(), no, email) };
  } finally { lock.releaseLock(); }
}
/** Called when a student opens the page: the messages shown are marked as read (the examiner sees this). */
function markMsgsRead_(ml, nos) {
  const sh = sheet_('Messages'), at = fmt_(new Date());
  ml.forEach(m => { if (!m.read && nos.indexOf(m.no) >= 0) { try { sh.getRange(m.row, 8).setValue(at); } catch (e) {} } });
}
function sendReport(t, noRaw, fileRaw, b64) {
  const who = stu_(t), s = getSettings_();
  if (!s.studentAccess) throw new Error('Student sign-in is switched off by the administrator.');
  const no = normNo_(noRaw), byNo = who.indexOf('no:') === 0;
  const st = allStudents_().filter(x => x.no === no && (byNo ? x.no === who.slice(3) : (normEmail_(x.email) === who || normEmail_(x.email2) === who)))[0];
  if (!st) throw new Error('This student number is not yours.');
  const fname = cleanFile_(fileRaw);
  const data = String(b64 || '').replace(/^data:[^,]*,/, '').replace(/\s+/g, '');
  if (!data) throw new Error('Choose your report (PDF) first.');
  const maxBytes = REPORT_MAX_MB * 1024 * 1024;
  if (data.length > Math.ceil(maxBytes / 3) * 4 + 8) throw new Error('The file is too large. The limit is ' + REPORT_MAX_MB + ' MB.');
  let bytes;
  try { bytes = Utilities.base64Decode(data); } catch (e) { throw new Error('The file could not be read. Choose the PDF again.'); }
  if (bytes.length > maxBytes) throw new Error('The file is too large. The limit is ' + REPORT_MAX_MB + ' MB.');
  if (bytes.length < 100 || bytes[0] !== 37 || bytes[1] !== 80 || bytes[2] !== 68 || bytes[3] !== 70) throw new Error('This is not a valid PDF file. Save your report as a PDF and choose it again.');
  let quota = 100;
  try { quota = MailApp.getRemainingDailyQuota(); } catch (e) {}
  if (quota < 5) throw new Error('The e-mail limit for today has been reached. Please try again tomorrow.');

  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const info = reportInfo_(no, reportLog_()), state = reportState_(s, st, info);
    if (!state.open) throw new Error(state.reason);
    const c = CacheService.getScriptCache(), ck = 'rp|' + no;
    if (c.get(ck)) throw new Error('Please wait one minute before sending again.');
    c.put(ck, '1', 60);
    const name = (st.first + ' ' + st.last).replace(/[\r\n]+/g, ' ').trim();
    // all the student's addresses in the list (E-mail and Second E-mail): replies and the confirmation go to both
    const addrs = (byNo ? [normEmail_(st.email), normEmail_(st.email2)] : [who]).filter((e, i, a) => validEmail_(e) && a.indexOf(e) === i);
    const mine = addrs.join(',');
    const sendNo = info.sends + 1, kb = Math.round(bytes.length / 1024), at = fmt_(new Date());
    const blob = Utilities.newBlob(bytes, 'application/pdf', no + '_' + fname);
    const msg = { to: st.exEmail, subject: 'Summer training report - ' + no + ' - ' + name, name: 'Summer training system', attachments: [blob],
      body: 'Dear ' + (st.examiner || 'Examiner') + ',\n\n' + name + ' (student number ' + no + ') has sent the summer training report (PDF, attached).\n\n' +
            'File: ' + fname + ' (' + kb + ' KB)\nSent: ' + at + '\nThis is send ' + sendNo + ' of ' + REPORT_MAX_SENDS + ' allowed.\n\n' +
            'To send your comments to the student, simply reply to this e-mail: the reply goes to the student' + (addrs.length ? ' (' + addrs.join(' and ') + ')' : '') + '.\n\n' +
            (s.reportNote ? s.reportNote + '\n\n' : '') +
            '(Automatic message of the summer training system. Only the allocated examiner receives the report.)' };
    if (mine) msg.replyTo = mine;
    try {
      try { MailApp.sendEmail(msg); }
      catch (e1) {
        if (addrs.length < 2) throw e1;
        msg.replyTo = addrs[0];          // if Google does not accept two Reply-To addresses, fall back to the first one
        MailApp.sendEmail(msg);
      }
    }
    catch (e) { c.remove(ck); audit_('system', 'REPORT_MAIL_FAILED', no, String(e.message || e)); throw new Error('The report could not be e-mailed right now. Please try again later.'); }
    let confirmed = false;
    if (mine) {
      try {
        MailApp.sendEmail(mine, 'Summer training - your report was sent to your examiner',
          'Dear ' + name + ',\n\nYour report (' + fname + ', ' + kb + ' KB) was sent to your examiner ' + st.examiner + ' (' + st.exEmail + ') on ' + at + '.\n' +
          'This is send ' + sendNo + ' of ' + REPORT_MAX_SENDS + '. Your examiner can reply to you by e-mail with comments.\n\n' + (s.reportNote ? s.reportNote + '\n\n' : '') + 'Please keep your own copy of the report.');
        confirmed = true;
      } catch (e) {}
    }
    sheet_('Reports').appendRow([at, no, safe_(name), safe_(st.examiner), st.exEmail, safe_(fname), kb, confirmed ? 'sent' : 'not sent']);
    audit_(who, 'REPORT_SENT', no, fname + ' ' + kb + ' KB');
    return { sent: true, file: fname, kb: kb, at: at, sends: sendNo, left: REPORT_MAX_SENDS - sendNo, examiner: st.examiner, confirmed: confirmed };
  } finally { lock.releaseLock(); }
}

/* ===================== examiner: students ===================== */
/** student number -> signed forms that were archived (confirmed by an examiner the student no longer has). */
function priorConfirmed_() {
  const m = {};
  archiveTable_().rows.forEach(r => {
    const no = normNo_(r[5]);
    (m[no] = m[no] || []).push({ examiner: String(r[3] || ''), exEmail: normEmail_(r[4]), at: String(r[archFinIdx_()] || r[0] || '') });
  });
  return m;
}
function getMyStudents(t) {
  const email = ex_(t);
  try { applyIncToU_(); } catch (e) { /* the daily trigger will try again */ }
  const s = getSettings_(), w = windowState_(s), d = dueMs_(s);
  const all = allStudents_(), nameBy = nameMap_(all);
  const mine = all.filter(x => x.exEmail === email).sort((a, b) => a.no < b.no ? -1 : a.no > b.no ? 1 : 0);   // by student number
  if (!mine.length && !extraJury_()[email]) throw new Error('No students are assigned to this e-mail.');
  return { name: nameBy[email], juryOnly: !mine.length, email: email, open: w.open, reason: w.reason, announcement: s.announcement,
           title: s.title, dueMs: d, dueText: dueText_(d), serverNow: Date.now(), absentOn: !!s.absentOption, incOn: !!s.incompleteOption, incToUText: s.incompleteOption ? dueText_(localMs_(s.incToUDate)) : '', msgOn: !!s.messages, dates: importantDates_(s),
           required: requiredFor_(email),
           others: Object.keys(nameBy).filter(e => e !== email).map(e => ({ email: e, name: nameBy[e] })),
           toApprove: all.filter(x => x.waiting && x.invited.indexOf(email) >= 0 && !x.approvals.some(a => a.e === email)).map(x => { const o = pubForm_(x, nameBy); o.late = !w.open && lateOk_(s, w, x); return o; }),
           students: (function () { const pm = priorConfirmed_(), ml = msgLog_(); return mine.map(x => { const o = pubForm_(x, nameBy); o.prior = (pm[x.no] || []).map(p => ({ examiner: p.examiner, at: p.at, you: p.exEmail === email })); o.msgs = msgsOf_(ml, x.no, email); o.late = !w.open && lateOk_(s, w, x); return o; }); })(),
           items: RATINGS.map(x => ({ k: x.k, g: x.g, label: x.label, text: x.text })) };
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

/** Same rules as the paper form: Mark1 = (sum of 9 items / 45) x 50, Mark2 = (sum of 2 items / 10) x 50,
 *  grade S if Mark1 + Mark2 >= 50 (50% or more), otherwise U.  Whole-number maths avoids rounding surprises. */
function computeMarks_(rt) {
  let s1 = 0, s2 = 0;
  RATINGS.forEach(x => { if (x.g === 1) s1 += rt[x.k]; else s2 += rt[x.k]; });
  const h1 = Math.round(s1 * 5000 / MAX1), h2 = Math.round(s2 * 5000 / MAX2);   // hundredths of a mark
  return { s1: s1, s2: s2, mark1: h1 / 100, mark2: h2 / 100, total: (h1 + h2) / 100,
           grade: (2 * s1 + 9 * s2 >= 90) ? 'S' : 'U' };   // s1/45 + s2/10 >= 1
}

function saveStudent(t, noRaw, f) {
  const email = ex_(t), s = getSettings_(), w = windowState_(s);
  if (!w.open && !w.dueOnly) throw new Error(w.reason);
  const no = normNo_(noRaw);
  f = f || {};
  const absent = f.absent === true || String(f.absent || '').toUpperCase() === 'YES';   // "did not attend": grade U, no ratings
  const incomplete = f.incomplete === true || String(f.incomplete || '').toUpperCase() === 'YES';   // grade I: not finished yet, no ratings
  if (absent && incomplete) throw new Error('Choose only one: did not attend (U) or incomplete (I).');
  const notes = norm_(f.notes);
  if (notes.length > 1000) throw new Error('Notes are too long (max 1000 characters).');
  let rt = {}, c, sim = '', simDec = '', simWhy = '', appL = '', accL = '', report = '', logbook = '';
  if (!absent) {
    const yn = ['', 'YES', 'NO'];   // with grade I the documents are optional: what has arrived so far is saved
    appL = pick_(f.appL, yn, 'Application L.'); accL = pick_(f.accL, yn, 'Acceptance L.');
    report = pick_(f.report, yn, 'Report'); logbook = pick_(f.logbook, yn, 'Logbook');
    // the examiner decides about the similarity: there is no limit, and it never changes the marks
    sim = num_(f.sim, 'Similarity/AI contents', 0, 100);
    simDec = pick_(f.simDec, [''].concat(Object.keys(SIM_DECISIONS)), 'Your decision (similarity/AI)');
    simWhy = norm_(f.simWhy);
    if (simWhy.length > 500) throw new Error('The reason for your similarity/AI decision is too long (max 500 characters).');
    if (simDec === 'CORRECT' && !incomplete) throw new Error('Not saved. "Report must be corrected" gives the grade I: tick "Grade I" too, or choose "Acceptable".');
    if (simDec && simWhy && simWhy.length < 3) throw new Error('Not saved. Please write the reason for your similarity/AI decision.');
  }
  if (incomplete) {
    if (simDec || simWhy) {
      const gap = REQUIRED.slice(0, 3).filter(r => ({ sim: sim, simDec: simDec, simWhy: simWhy })[r[0]] === '').map(r => r[1]);
      if (gap.length) throw new Error('Not saved. Please fill in: ' + gap.join('; ') + '.');
    }
    if (simDec !== 'CORRECT' && notes.length < 3) throw new Error('Not saved. Please write the reason why the grade is I (incomplete) and what is still missing (required).');
    c = { mark1: '', mark2: '', total: '', grade: 'I' };
  } else if (absent) {
    if (notes.length < 3) throw new Error('Not saved. Please write the reason why the student did not attend (required).');
    c = { mark1: '', mark2: '', total: 0, grade: 'U' };
  } else {
    // the 11 ratings of the evaluation form: each a whole number from 1 to 5
    const gaps = [];
    RATINGS.forEach(x => {
      const raw = norm_(f[x.k]);
      if (raw === '') return gaps.push(x.label);
      const n = Number(raw);
      if (!(n === 1 || n === 2 || n === 3 || n === 4 || n === 5)) throw new Error('Item ' + x.label + ' must be rated 1, 2, 3, 4 or 5.');
      rt[x.k] = n;
    });
    // everything except Notes must be filled in, otherwise NOTHING is saved
    const v = { sim: sim, simDec: simDec, simWhy: simWhy, appL: appL, accL: accL, report: report, logbook: logbook };
    const missing = (gaps.length ? ['evaluation form item' + (gaps.length > 1 ? 's ' : ' ') + gaps.join(', ')] : [])
      .concat(REQUIRED.filter(r => v[r[0]] === '').map(r => r[1]));
    if (missing.length) throw new Error('Not saved. Please fill in: ' + missing.join('; ') + '.' + (f.simDec === undefined ? ' If you do not see all these fields, refresh the page.' : ''));
    c = computeMarks_(rt);
  }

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
    const cur = rowToStudent_(sh.getRange(row, 1, 1, SHEET_COLS).getValues()[0], row);
    const oldAppr = cur.openI && (cur.finalized || cur.approvals.length > 0);   // a grade I sent to the jury before the rule changed: not locked, cleared below
    const fin = cur.openI ? '' : sh.getRange(row, C.FIN, 1, 1).getValue();
    if (fin) throw new Error('WARNING: this student\'s evaluation has already been confirmed (finalized) by ' + keys[row - 2][0] + ' on ' + fmt_(fin) +
      ', so it cannot be changed. Ask the administrator to reopen it if it must be corrected.');
    if (!cur.openI && sh.getRange(row, C.APPR, 1, 1).getValue()) throw new Error('This form has been sent for jury approval, so it is locked. Withdraw the request first if you need to change it.');
    const wasAbsent = String(sh.getRange(row, C.ABSENT, 1, 1).getValue()).toUpperCase() === 'YES';
    if (!w.open && !lateOk_(s, w, cur)) throw new Error(w.reason);
    if (absent && !s.absentOption && !wasAbsent) throw new Error('Marking a student as absent is not switched on by the administrator.');
    const wasInc = String(sh.getRange(row, C.INCOMPLETE, 1, 1).getValue()).toUpperCase() === 'YES';
    if (incomplete && !s.incompleteOption && !wasInc) throw new Error('The grade I (incomplete) is not switched on by the administrator.');
    if (incomplete) { const iu = localMs_(s.incToUDate); if (iu !== null && Date.now() >= iu) throw new Error('Not saved. The date for changing grade I to U (' + dueText_(iu) + ') has passed, so grade I can no longer be given. Untick "Grade I" and enter the real grade, or tick "did not attend".'); }
    if (oldAppr) { clearApproval_(sh, row); audit_(email, 'GRADE_I_APPROVAL_CLEARED', no, cur.finalized ? 'was confirmed ' + cur.finalizedAt + ' by ' + cur.finalizedBy : 'approval request cancelled'); }
    sh.getRange(row, C.MARK1, 1, 10).setValues([[c.mark1, c.mark2, c.total, c.grade, sim, appL, accL, report, logbook, safe_(notes)]]);
    sh.getRange(row, SIMD_COL, 1, 2).setValues([[SIM_DECISIONS[simDec] || '', safe_(simWhy)]]);
    sh.getRange(row, C.ABSENT, 1, 1).setValue(absent ? 'YES' : '');
    sh.getRange(row, C.INCOMPLETE, 1, 1).setValue(incomplete ? 'YES' : '');
    if (incomplete) sh.getRange(row, C.HADI, 1, 1).setValue('YES');
    sh.getRange(row, C.UPDATED, 1, 2).setValues([[new Date(), email]]);
    sh.getRange(row, C.R1, 1, RATINGS.length).setValues([RATINGS.map(x => (absent || incomplete) ? '' : rt[x.k])]);
    audit_(email, incomplete ? 'SAVE_INCOMPLETE' : absent ? 'SAVE_ABSENT' : 'SAVE', no, JSON.stringify({ absent: absent, incomplete: incomplete, ratings: RATINGS.map(x => (absent || incomplete) ? '' : rt[x.k]).join(''), m1: c.mark1, m2: c.mark2, total: c.total, grade: c.grade, docs: [appL, accL, report, logbook].join('/'), sim: sim, simDecision: simDec || undefined, simReason: simWhy.slice(0, 200) || undefined, reason: (absent || incomplete) ? notes.slice(0, 200) : undefined }));
    return pubForm_(rowToStudent_(sh.getRange(row, 1, 1, SHEET_COLS).getValues()[0], row), nameMap_(allStudents_()));
  } finally { lock.releaseLock(); }
}

/** Examiner step 1: send a completed form for jury approval. The examiner's own approval is counted; the other jury members
 *  are chosen from the examiner list. The form is locked from now on. With 1 approval needed it is confirmed at once. */
function submitForApproval(t, noRaw, invitedRaw) {
  const email = ex_(t), s = getSettings_(), w = windowState_(s);
  if (!w.open && !w.dueOnly) throw new Error(w.reason);
  const no = normNo_(noRaw);
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const all = allStudents_(), st = all.filter(x => x.no === no && x.exEmail === email)[0];
    if (!st) throw new Error('Student not found in your list.');
    if (!lateOk_(s, w, st)) throw new Error(w.reason);
    if (st.finalized) throw new Error('WARNING: this student\'s evaluation has already been confirmed by ' + st.examiner + ' on ' + st.finalizedAt + '.');
    if (st.approvals.length) throw new Error('This form has already been sent for jury approval.');
    if (st.openI) throw new Error('Grade I is assigned directly and does not need jury approval. When the student has finished, untick "Grade I", fill in the form and save it; then send it for approval.');
    if (!st.complete) throw new Error('Save the complete form first. Only a complete form can be sent for approval.');
    const need = requiredFor_(email), nameBy = nameMap_(all), others = Object.keys(nameBy).filter(e => e !== email);
    if (need - 1 > others.length) throw new Error('The administrator requires ' + need + ' approvals, but there are only ' + (others.length + 1) + ' examiners and jury members. Ask the administrator to lower the number.');
    const inv = [], seen = {};
    (Array.isArray(invitedRaw) ? invitedRaw : []).forEach(e => { e = normEmail_(e); if (e && !seen[e]) { seen[e] = true; inv.push(e); } });
    if (inv.indexOf(email) >= 0) throw new Error('You cannot choose yourself: your own approval is counted when you send the form.');
    inv.forEach(e => { if (!nameBy[e]) throw new Error(e + ' is not in the list of examiners and jury members.'); });
    if (inv.length !== need - 1) throw new Error(need === 1 ? 'No other jury member is needed for your forms.' : 'Choose exactly ' + (need - 1) + ' other jury member' + (need > 2 ? 's' : '') + ' to approve this form.');
    const ap = [{ e: email, n: st.examiner, t: new Date().toISOString() }], sh = sheet_('Students');
    sh.getRange(st.row, C.JURY_NEED, 1, 3).setValues([[need, inv.join(','), JSON.stringify(ap)]]);
    if (ap.length >= need) sh.getRange(st.row, C.FIN, 1, 2).setValues([[new Date(), st.examiner]]);
    audit_(email, 'SEND_FOR_APPROVAL', no, JSON.stringify({ need: need, invited: inv, total: st.total, grade: st.grade }));
    const out = pubForm_(rowToStudent_(sh.getRange(st.row, 1, 1, SHEET_COLS).getValues()[0], st.row), nameBy);
    out.mailNote = s.approvalEmail && !out.finalized ? notifyJury_(inv, st, nameBy, email, all) : '';
    return out;
  } finally { lock.releaseLock(); }
}

/** E-mails each invited jury member that a form is waiting for their approval (no grades in the e-mail). Never throws. Returns a short text for the examiner. */
function notifyJury_(inv, st, nameBy, fromEmail, all) {
  const url = (function () { try { return ScriptApp.getService().getUrl(); } catch (e) { return ''; } })();
  let ok = 0, fail = 0, skipped = 0;
  inv.forEach(e => {
    try {
      if (MailApp.getRemainingDailyQuota() <= 3) { skipped++; return; }
      const waiting = all.filter(x => x.no !== st.no && x.waiting && x.invited.indexOf(e) >= 0 && !x.approvals.some(a => a.e === e)).length + 1;
      MailApp.sendEmail({ to: e, replyTo: fromEmail, name: 'Summer training system',
        subject: 'Summer training: a form is waiting for your approval (' + st.no + ')',
        body: 'Dear ' + (nameBy[e] || 'colleague') + ',\n\n' + (nameBy[fromEmail] || fromEmail) + ' has sent the summer training evaluation form of student ' +
              st.no + ' ' + st.first + ' ' + st.last + ' for your approval as a jury member.\n\n' +
              'Forms waiting for your approval now: ' + waiting + '.\n\n' +
              (url ? 'Sign in here: ' + url + '\n(you will receive a one-time code by e-mail)\n\n' : '') +
              'On your page, open the box "Waiting for your approval", review the evaluation, tick the confirmation and approve it. When all the needed approvals are in, the form is confirmed.\n\n' +
              'You can reply to this e-mail to write to ' + (nameBy[fromEmail] || fromEmail) + '.\n' });
      ok++;
    } catch (err) { fail++; audit_('system', 'MAIL_FAILED', st.no, 'jury notice to ' + e + ': ' + (err.message || err)); }
  });
  return (ok ? 'E-mail sent to ' + ok + ' jury member' + (ok > 1 ? 's' : '') + '.' : '') + ((fail || skipped) ? ' E-mail NOT sent to ' + (fail + skipped) + ' (daily e-mail limit or error): please tell them yourself.' : '');
}

/** Jury member: approve a form that was sent to you. When the last needed approval arrives the form is confirmed. */
function approveStudent(t, noRaw, confirmed) {
  const email = ex_(t), s = getSettings_(), w = windowState_(s);
  if (!w.open && !w.dueOnly) throw new Error(w.reason);
  if (confirmed !== true) throw new Error('Tick the box to confirm that you have reviewed this evaluation and approve it.');
  const no = normNo_(noRaw);
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const all = allStudents_(), st = all.filter(x => x.no === no)[0], nameBy = nameMap_(all);
    if (!st) throw new Error('Student not found.');
    if (!lateOk_(s, w, st)) throw new Error(w.reason);
    if (st.finalized || !st.approvals.length) throw new Error('This form is not waiting for approval.');
    if (st.invited.indexOf(email) < 0) throw new Error('You were not asked to approve this form.');
    if (st.approvals.some(a => a.e === email)) throw new Error('You have already approved this form.');
    const ap = st.approvals.concat([{ e: email, n: nameBy[email] || email, t: new Date().toISOString() }]), sh = sheet_('Students');
    sh.getRange(st.row, C.APPR, 1, 1).setValues([[JSON.stringify(ap)]]);
    if (ap.length >= st.juryNeed) sh.getRange(st.row, C.FIN, 1, 2).setValues([[new Date(), ap.map(a => a.n || a.e).join('; ')]]);
    audit_(email, 'APPROVE', no, JSON.stringify({ approvals: ap.length, need: st.juryNeed }));
    return pubForm_(rowToStudent_(sh.getRange(st.row, 1, 1, SHEET_COLS).getValues()[0], st.row), nameBy);
  } finally { lock.releaseLock(); }
}

/** Examiner: take back a form that is still waiting for approval (wrong jury member, or a correction is needed). */
function withdrawApproval(t, noRaw) {
  const email = ex_(t), s = getSettings_(), w = windowState_(s);
  if (!w.open && !w.dueOnly) throw new Error(w.reason);
  const no = normNo_(noRaw);
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const all = allStudents_(), st = all.filter(x => x.no === no && x.exEmail === email)[0];
    if (!st) throw new Error('Student not found in your list.');
    if (!lateOk_(s, w, st)) throw new Error(w.reason);
    if (st.finalized) throw new Error('WARNING: this student\'s evaluation has already been confirmed by ' + st.examiner + ' on ' + st.finalizedAt + ', so it cannot be withdrawn. Ask the administrator to reopen it.');
    if (!st.approvals.length) throw new Error('This form has not been sent for approval.');
    const sh = sheet_('Students');
    sh.getRange(st.row, C.JURY_NEED, 1, 3).setValues([['', '', '']]);
    audit_(email, 'WITHDRAW', no, JSON.stringify({ approvalsHad: st.approvals.length }));
    return pubForm_(rowToStudent_(sh.getRange(st.row, 1, 1, SHEET_COLS).getValues()[0], st.row), nameMap_(all));
  } finally { lock.releaseLock(); }
}

/** Keeps a signed form untouched in the 'Archived forms' tab. */
function archiveForm_(st, reason, movedTo) {
  sheet_('Archived forms').appendRow([new Date(), reason, movedTo || ''].concat(exportRow_(st)).map(v => v === null ? '' : v));
  audit_('admin', 'ARCHIVE', st.no, reason + ' | examiner ' + st.exEmail);
}
function clearForm_(sh, row) { sh.getRange(row, C.MARK1, 1, NCOLS - C.MARK1 + 1).setValues([new Array(NCOLS - C.MARK1 + 1).fill('')]); sh.getRange(row, SIMD_COL, 1, 2).setValues([['', '']]); }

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
  try { applyIncToU_(); } catch (e) { /* trigger retries */ }
  try { showRound_(); } catch (e) { audit_('system', 'ROUND_NAME_FAILED', '', String(e.message || e)); }
  const st = allStudents_(), ex = {};
  st.forEach(s => {
    const e = ex[s.exEmail] = ex[s.exEmail] || { name: s.examiner, email: s.exEmail, count: 0, done: 0, final: 0, need: requiredFor_(s.exEmail) };
    e.count++; if (s.complete) e.done++; if (s.finalized) e.final++;
  });
  const ash = sheet_('Archived forms'), an = ash.getLastRow();
  const archived = an > 1 ? ash.getRange(2, 1, an - 1, ARCHIVE_HEADERS().length).getValues().map(r => ({
    at: fmt_(r[0]), reason: String(r[1]), movedTo: String(r[2]), examiner: String(r[3]), no: String(r[5]), name: r[6] + ' ' + r[7],
    total: cell_(r[3 + 7 + RATINGS.length + 2]), grade: cell_(r[3 + 7 + RATINGS.length + 3]), finalizedAt: cell_(r[archFinIdx_()])
  })).reverse() : [];
  return { settings: getSettings_(), nextReminder: reminderPreview_(getSettings_(), st), reminderWanted: wantsDaily_(getSettings_()), round: getSettings_().round, rounds: roundsList_(), tz: Session.getScriptTimeZone(), sheetUrl: db_().getUrl(), reminderScheduled: hasTrigger_(),
           dueText: dueText_(dueMs_(getSettings_())),
           examiners: Object.keys(ex).map(k => ex[k]), archived: archived,
           extraJury: (function () { const x = extraJury_(); return Object.keys(x).map(e => ({ email: e, name: x[e], students: ex[e] ? ex[e].count : 0,
             waiting: st.filter(s => s.waiting && s.invited.indexOf(e) >= 0 && !s.approvals.some(a => a.e === e)).length, approved: st.filter(s => s.approvals.some(a => a.e === e)).length })); })(),
           items: RATINGS.map(x => ({ k: x.k, g: x.g, label: x.label, text: x.text })),
           students: (function () { const nb = nameMap_(st), log = reportLog_(), ml = msgLog_(); return st.map(s => { const o = Object.assign({}, s); delete o.row; o.jury = juryView_(s, nb); o.needed = s.juryNeed;
             const ri = reportInfo_(s.no, log); o.repN = ri.sends; o.repAt = ri.last;
             const mm = ml.filter(m => m.no === s.no); o.msgN = mm.length; o.msgUnread = mm.filter(m => !m.read).length; return o; }); })() };
}

function adminSaveSettings(t, o) {
  adm_(t);
  const due = norm_(o.dueDate), contactDue = norm_(o.contactDue), reportDue = norm_(o.reportDue), incToU = norm_(o.incToUDate);
  if (incToU && !validDue_(incToU)) throw new Error('The date for changing grade I to U is not valid.');
  const days = {};
  [['gradeRemindDays', 'grade submission'], ['incRemindDays', 'grade I']].forEach(x => {
    days[x[0]] = remindDays_(o[x[0]] === undefined ? DEFAULTS[x[0]] : o[x[0]]);
    if (!days[x[0]]) throw new Error('The days for the ' + x[1] + ' reminder are not valid. Write whole numbers from 0 to 60 separated by commas, for example: 7, 2');
  });
  if (due && !validDue_(due)) throw new Error('The due date is not valid.');
  if (reportDue && !validDue_(reportDue)) throw new Error('The last day to send the report is not valid.');
  if (contactDue && !validDue_(contactDue)) throw new Error('The date for students to contact their examiner is not valid.');
  const s = { title: norm_(o.title).slice(0, 120) || DEFAULTS.title, open: !!o.open,
              announcement: norm_(o.announcement).slice(0, 1000), dueDate: due, lockAfterDue: !!o.lockAfterDue, reminders: days.gradeRemindDays.length > 0, gradeRemindDays: days.gradeRemindDays.join(', '),
              studentAccess: !!o.studentAccess, footer: norm_(o.footer).slice(0, 200),
              round: norm_(o.round).slice(0, 60) || DEFAULTS.round,
              defaultJury: (Number(o.defaultJury) >= 1 && Number(o.defaultJury) <= 5) ? Math.floor(Number(o.defaultJury)) : DEFAULTS.defaultJury,
              studentNote: norm_(o.studentNote).slice(0, 1000), contactDue: contactDue, reports: !!o.reports, reportDue: reportDue, incToUDate: incToU, incRemindDays: days.incRemindDays.join(', '), reportNote: norm_(o.reportNote).slice(0, 500), absentOption: !!o.absentOption, incompleteOption: !!o.incompleteOption,
              rememberDays: (Number(o.rememberDays) >= 0 && Number(o.rememberDays) <= 90) ? Math.floor(Number(o.rememberDays)) : DEFAULTS.rememberDays,
              messages: !!o.messages, messageEmail: !!o.messageEmail,
              approvalEmail: o.approvalEmail !== false, notFoundHint: o.notFoundHint !== false, notFoundText: (norm_(o.notFoundText) || DEFAULTS.notFoundText).slice(0, 800) };
  PropertiesService.getScriptProperties().setProperty('SETTINGS', JSON.stringify(s));
  let trigger = { ok: true, msg: '' };
  try { ensureReminderTrigger_(wantsDaily_(s)); }
  catch (e) { trigger = { ok: false, msg: String(e.message || e) }; }
  try { ensureIncTrigger_(!!s.incToUDate); } catch (e) { if (trigger.ok) trigger = { ok: false, msg: String(e.message || e) }; }
  return { settings: s, trigger: trigger, scheduled: hasTrigger_() };
}

/* ===================== due date reminders ===================== */
function hasTrigger_() {
  try { return ScriptApp.getProjectTriggers().some(x => x.getHandlerFunction() === 'dailyReminders'); } catch (e) { return false; }
}
function ensureReminderTrigger_(on) {
  const ts = ScriptApp.getProjectTriggers().filter(x => x.getHandlerFunction() === 'dailyReminders');
  if (on && !ts.length) ScriptApp.newTrigger('dailyReminders').timeBased().everyDays(1).atHour(REMINDER_HOUR).create();
  if (!on) ts.forEach(x => ScriptApp.deleteTrigger(x));
}
/* ===================== automatic I -> U ===================== */
function ensureIncTrigger_(on) {
  const ts = ScriptApp.getProjectTriggers().filter(x => x.getHandlerFunction() === 'dailyIncToU');
  if (on && !ts.length) ScriptApp.newTrigger('dailyIncToU').timeBased().everyDays(1).atHour(REMINDER_HOUR).create();
  if (!on) ts.forEach(x => ScriptApp.deleteTrigger(x));
}
/** Changes every grade I to U once the admin's date has passed. Safe to call often: it does nothing before the date or when no I is left.
 *  Runs from a daily trigger and also whenever an examiner page or the admin overview is loaded, so it does not depend on the trigger alone. */
function applyIncToU_() {
  const s = getSettings_(), at = localMs_(s.incToUDate);
  if (at === null || Date.now() < at) return 0;
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const sh = sheet_('Students'), list = studentsOf_(sh).filter(x => x.incomplete && x.grade === 'I');
    if (!list.length) return 0;
    const stamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd'), when = dueText_(at);
    list.forEach(x => {
      const note = (x.notes ? x.notes + '\n' : '') + '[Automatic: grade I was changed to U on ' + stamp + ' because the date for completing grade I (' + when + ') had passed.]';
      if (x.finalized || x.approvals.length) clearApproval_(sh, x.row);   // the jury approved an I (old rule), not this U
      sh.getRange(x.row, C.TOTAL, 1, 1).setValue('');
      sh.getRange(x.row, C.GRADE, 1, 1).setValue('U');
      sh.getRange(x.row, C.NOTES, 1, 1).setValue(safe_(note));
      audit_('system', 'AUTO_I_TO_U', x.no, 'examiner ' + x.exEmail + '; date ' + s.incToUDate);
    });
    return list.length;
  } finally { lock.releaseLock(); }
}
/** Daily trigger (exists while an I-to-U date is set): changes I to U after the date, and before it sends the grade I reminders. */
function dailyIncToU() { const n = applyIncToU_(); return { changed: n, reminders: dailyReminder_('inc') }; }

/** '7, 2' -> [7, 2]: whole numbers from 0 to 60, largest first, no doubles. Returns null if the text is not valid. */
function remindDays_(raw) {
  const parts = norm_(raw).split(/[\s,;]+/).filter(String);
  if (parts.length > 10 || !parts.every(x => /^\d{1,2}$/.test(x) && Number(x) <= 60)) return null;
  return parts.map(Number).filter((x, i, a) => a.indexOf(x) === i).sort((a, b) => b - a);
}
/** The dates shown to examiners (only the ones the admin has set), in the order of the process. */
function importantDates_(s) {
  const tz = Session.getScriptTimeZone(), out = [];
  const add = (ms, label) => { if (ms !== null) out.push({ ms: ms, date: Utilities.formatDate(new Date(ms), tz, 'd MMMM yyyy'), label: label }); };
  if (s.reports) add(localMs_(s.reportDue), 'Students send their report to be checked for format and for any missing document.');
  add(dueMs_(s), 'Grade submission (S, I or U).');
  if (s.incompleteOption) add(localMs_(s.incToUDate), 'Every grade I that is still open is changed to U automatically.');
  return out;
}

function dayDiff_(dueMs, nowMs) {
  const tz = Session.getScriptTimeZone();
  const d = Utilities.formatDate(new Date(dueMs), tz, 'yyyy-MM-dd'), n = Utilities.formatDate(new Date(nowMs), tz, 'yyyy-MM-dd');
  return Math.round((Date.parse(d + 'T00:00:00Z') - Date.parse(n + 'T00:00:00Z')) / 86400000);
}

/* ---- the two examiner deadlines (grade submission, grade I to S or U): each has its own date, reminder days and text; everything below follows the dates in Settings ---- */
function deadline_(s, kind) {
  if (kind === 'grade') return { kind: kind, ms: s.open ? dueMs_(s) : null, days: s.reminders ? s.gradeRemindDays : '', key: 'LAST_REMINDER' };
  return { kind: 'inc', ms: s.open ? localMs_(s.incToUDate) : null, days: s.incRemindDays, key: 'LAST_INC_REMINDER' };
}
/** Is the dailyReminders trigger needed? (the grade I reminder runs from the dailyIncToU trigger) */
function wantsDaily_(s) { return s.reminders && !!s.dueDate; }

/** Daily trigger: grade submission reminder. */
function dailyReminders() { return dailyReminder_('grade'); }
/** Sends the automatic reminder of one deadline if today is one of its days (at most once per day). */
function dailyReminder_(kind) {
  const s = getSettings_(), d = deadline_(s, kind), now = Date.now();
  if (d.ms === null || now >= d.ms) return { sent: 0, why: 'no date set, switched off or date passed' };
  if ((remindDays_(d.days) || []).indexOf(dayDiff_(d.ms, now)) < 0) return { sent: 0, why: 'not a reminder day' };
  const today = Utilities.formatDate(new Date(now), Session.getScriptTimeZone(), 'yyyy-MM-dd'), p = PropertiesService.getScriptProperties();
  if (p.getProperty(d.key) === today) return { sent: 0, why: 'already sent today' };
  p.setProperty(d.key, today);
  return sendReminders_(s, kind, d.ms, 'auto');
}
/** The deadline "Send reminder now" is about: the next one that has not passed. Null if there is nothing left to remind about. */
function nextDeadline_(s) {
  const up = ['grade', 'inc'].map(k => deadline_(s, k)).filter(d => d.ms !== null && d.ms > Date.now()).sort((a, b) => a.ms - b.ms);
  return up[0] || (windowState_(s).open ? { kind: 'grade', ms: null } : null);   // no date ahead but grades can still be entered: "as soon as possible"
}

/** Builds the e-mails of one reminder (nothing is sent here): [{ to, name, subject, body }]. */
function buildReminders_(s, kind, ms, all) {
  const url = (function () { try { return ScriptApp.getService().getUrl(); } catch (e) { return ''; } })();
  const dueTxt = ms === null ? 'as soon as possible' : 'by ' + dueText_(ms), short = ms === null ? 'soon' : Utilities.formatDate(new Date(ms), Session.getScriptTimeZone(), 'd MMM yyyy HH:mm');
  const nameBy = nameMap_(all), line = x => ' - ' + x.no + '  ' + x.first + ' ' + x.last;
  const block = (title, list) => list.length ? title + '\n' + list.slice(0, 80).map(line).join('\n') + '\n\n' : '';
  const group = (list, keys) => { const m = {}; list.forEach(x => keys(x).forEach(k => { (m[k] = m[k] || []).push(x); })); return m; };
  const own = x => [x.exEmail], signIn = url ? 'Sign in here: ' + url + '\n(you will receive a one-time code by e-mail)\n\n' : '';

  const inc = kind === 'inc', scope = all.filter(x => !inc || x.hadI);   // the I date also counts for students who had grade I and whose S or U is not confirmed yet
  const by = group(scope.filter(x => !x.openI && !x.incU && !x.finalized), own), incs = group(scope.filter(x => x.openI), own);
  const waitFor = group(scope.filter(x => x.waiting), x => x.invited.filter(e => !x.approvals.some(a => a.e === e)));
  const tot = group(all, own), iu = localMs_(s.incToUDate), targets = Object.assign({}, by, waitFor, inc ? incs : {});   // a grade I counts as submitted for the grade date
  return Object.keys(targets).map(e => {
    const mine = by[e] || [], wf = waitFor[e] || [], gi = incs[e] || [], nm = nameBy[e] || 'examiner';
    return { to: e, name: nm, subject: inc ? 'Reminder: final grade (S or U) for grade I students due ' + short : 'Reminder: summer training grades due ' + short,
      body: 'Dear ' + nm + ',\n\n' +
        (inc ? 'This is a reminder about the students who were given grade I (incomplete). Their final grade (S or U) must be entered and confirmed by the jury ' + dueTxt + '. After that, a remaining grade I is changed to U automatically.\n\n'
             : 'This is a reminder about the summer training evaluation forms. They must be completed ' + dueTxt + '.\n\n') +
        block('Waiting for YOUR approval (' + wf.length + '):', wf) +
        block(inc ? 'Your students whose final grade is not confirmed by the jury yet: ' + mine.length : 'Your forms not confirmed yet: ' + mine.length + ' of your ' + (tot[e] || []).length + ' students:', mine) +
        block('Your students with grade I (incomplete): ' + gi.length, gi) +
        (gi.length ? 'When a student has finished, untick "Grade I", fill in the evaluation form to get S or U, and send it for jury approval' + (inc || iu === null ? '.' : ' no later than ' + dueText_(iu) + '. After that, a remaining grade I is changed to U automatically.') + '\n\n' : '') +
        signIn + (inc || !tot[e] ? '' : 'For each student with grade S or U: fill in the evaluation form, Save, click "Send for jury approval" and choose the jury member(s). When all have approved, print the form and sign it.\n') };
  });
}

function sendReminders_(s, kind, ms, who) {
  const list = buildReminders_(s, kind, ms, allStudents_());
  let sent = 0, failed = 0, skipped = 0;
  const names = [];
  list.forEach(m => {
    let quota = 100;
    try { quota = MailApp.getRemainingDailyQuota(); } catch (e) {}
    if (quota <= 0) { skipped++; return; }
    try { MailApp.sendEmail({ to: m.to, subject: m.subject, body: m.body, name: 'Summer training system' }); sent++; names.push(m.name); }
    catch (err) { failed++; audit_('system', 'MAIL_FAILED', '', 'reminder to ' + m.to + ': ' + (err.message || err)); }
  });
  audit_(who, 'REMINDER', '', JSON.stringify({ deadline: kind, sent: sent, failed: failed, dailyLimit: skipped, total: list.length }));
  return { kind: kind, sent: sent, failed: failed, skipped: skipped, pending: list.length, names: names };
}

/** What "Send reminder now" would send at this moment (shown next to the button). */
function reminderPreview_(s, all) {
  const d = nextDeadline_(s);
  if (!d) return { none: true };
  const list = buildReminders_(s, d.kind, d.ms, all);
  return { kind: d.kind, date: dueText_(d.ms), count: list.length, subject: list.length ? list[0].subject : '', body: list.length ? list[0].body : '' };
}
/** Admin button: send the reminder of the next deadline right now. */
function adminSendReminders(t) {
  adm_(t);
  const s = getSettings_(), d = nextDeadline_(s);
  if (!d) throw new Error('Nothing was sent: all deadlines in Settings have passed. Set the new dates and click Save settings first.');
  return sendReminders_(s, d.kind, d.ms, 'admin');
}

/* ===================== Excel export ===================== */
function exportHeaders_() {
  return ['Examiner', 'Examiner Email', 'St.No.', 'First Name', 'Surname', 'E-mail', 'Second E-mail']
    .concat(RATINGS.map(x => x.header))
    .concat(['Mark 1 = (sum/45) x 50', 'Mark 2 = (sum/10) x 50', 'Total = Mark 1 + Mark 2', 'Grade: U/S', SIM_LABEL,
             'Application L.', 'Acceptance L.', 'Report', 'Logbook', 'Notes', 'Last saved', 'Saved by',
             'Jury approvals needed', 'Approved by (date)', 'Finalized (signed) at', 'Finalized by', 'Absent (did not attend)', 'Incomplete (I)', 'Similarity decision', 'Reason for the similarity decision']);
}
function exportRow_(s) {
  const blank = v => (v === '' || v === undefined ? null : v);
  return [s.examiner, s.exEmail, /^\d+$/.test(s.no) ? Number(s.no) : s.no, s.first, s.last, s.email, s.email2]
    .concat(RATINGS.map(x => blank(s[x.k])))
    .concat([blank(s.mark1), blank(s.mark2), blank(s.total), blank(s.grade), blank(s.sim), blank(s.appL), blank(s.accL),
             blank(s.report), blank(s.logbook), blank(s.notes), blank(s.updated), blank(s.updatedBy),
             blank(s.juryNeed), blank((s.approvals || []).map(a => (a.n || a.e) + ' (' + fmt_(a.t) + ')').join('; ')),
             blank(s.finalizedAt), blank(s.finalizedBy), s.absent ? 'YES' : null, s.incomplete ? 'YES' : null, SIM_DECISIONS[s.simDec] || null, blank(s.simWhy)]);
}
function exportTableOf_(students) { return { headers: exportHeaders_(), rows: students.map(exportRow_) }; }
function exportTable_() { return exportTableOf_(allStudents_()); }
function archiveTable_() { return archiveTableOf_(sheet_('Archived forms')); }
function archiveTableOf_(sh) {
  const n = sh ? sh.getLastRow() : 0, h = ARCHIVE_HEADERS();
  const rows = n > 1 ? sh.getRange(2, 1, n - 1, Math.min(h.length, sh.getMaxColumns())).getValues().map(r => h.map((_, i) => r[i] === undefined ? '' : r[i]).map((v, i) => {
    if (i === 0 && v) return fmt_(v);
    return v === '' ? null : cell_(v);
  })) : [];
  return { headers: h, rows: rows };
}
/** The browser builds the .xlsx from this. */
function exportPayload_(students, archive, round) {
  const tb = exportTableOf_(students), ex = {};
  students.forEach(s => { const e = ex[s.exEmail] = ex[s.exEmail] || [s.examiner, s.exEmail, 0, 0, 0]; e[2]++; if (s.complete) e[3]++; if (s.finalized) e[4]++; });
  return { headers: tb.headers, rows: tb.rows, examiners: Object.keys(ex).map(k => ex[k]), archive: archive, round: round,
           stamp: Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd') };
}
function adminExportData(t) {
  adm_(t);
  return exportPayload_(allStudents_(), archiveTable_(), getSettings_().round);
}
/** Backup way: a fresh Google Sheet with the same table (open it, then File > Download > Microsoft Excel). */
function adminExportSheet(t) {
  adm_(t);
  const tb = exportTable_();
  const ss = SpreadsheetApp.create('Summer Training - grades export ' + fmt_(new Date()));
  const sh = ss.getSheets()[0];
  sh.setName('Grades');
  sh.getRange(1, 1, 1, tb.headers.length).setValues([tb.headers]).setFontWeight('bold').setBackground('#e8eefc');
  if (tb.rows.length) sh.getRange(2, 1, tb.rows.length, tb.headers.length).setValues(tb.rows.map(r => r.map(v => v === null ? '' : v)));
  sh.setFrozenRows(1);
  const ar = archiveTable_();
  if (ar.rows.length) {
    const sh2 = ss.insertSheet('Archived forms');
    sh2.getRange(1, 1, 1, ar.headers.length).setValues([ar.headers]).setFontWeight('bold').setBackground('#e8eefc');
    sh2.getRange(2, 1, ar.rows.length, ar.headers.length).setValues(ar.rows.map(r => r.map(v => v === null ? '' : v)));
    sh2.setFrozenRows(1);
  }
  audit_('admin', 'EXPORT', '', ss.getUrl());
  return { url: ss.getUrl() };
}

/** Admin: how many approvals (the examiner's own included, 1-5) the forms of one examiner need. Forms already sent keep their number. */
function adminSetJury(t, emailRaw, nRaw) {
  adm_(t);
  const email = normEmail_(emailRaw), n = Number(nRaw);
  if (!(n >= 1 && n <= 5) || Math.floor(n) !== n) throw new Error('The number of approvals must be a whole number from 1 to 5.');
  if (!allStudents_().some(x => x.exEmail === email)) throw new Error('This e-mail is not an examiner in the list.');
  const m = juryMap_(); m[email] = n;
  PropertiesService.getScriptProperties().setProperty('JURY', JSON.stringify(m));
  audit_('admin', 'SET_JURY', '', email + ' -> ' + n);
  return { email: email, need: n };
}

/** Admin: unlock a confirmed form, or a form waiting for approval (for example after an examiner asks to correct it). */
/** Adds a jury member who has no students, or corrects the name of one. */
function adminAddJury(t, nameRaw, emailRaw) {
  adm_(t);
  const name = norm_(nameRaw).replace(/\s+/g, ' ').replace(/^[=+\-@]+/, '').trim(), email = normEmail_(emailRaw);
  if (name.length < 3 || name.length > 80) throw new Error('Enter the full name of the jury member.');
  if (!validEmail_(email)) throw new Error('Enter a valid e-mail address.');
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const all = allStudents_();
    if (all.some(x => x.exEmail === email)) throw new Error('This e-mail already belongs to an examiner in the list, who can already be chosen as jury.');
    if (all.some(x => normEmail_(x.email) === email || normEmail_(x.email2) === email)) throw new Error('This e-mail belongs to a student in the list.');
    const m = extraJury_(), had = !!m[email];
    if (!had && Object.keys(m).length >= 50) throw new Error('The limit is 50 extra jury members. Remove one first.');
    m[email] = name;
    PropertiesService.getScriptProperties().setProperty('EXTRA_JURY', JSON.stringify(m));
    audit_('admin', had ? 'EXTRA_JURY_RENAMED' : 'EXTRA_JURY_ADDED', '', name + ' <' + email + '>');
    return { name: name, email: email, renamed: had };
  } finally { lock.releaseLock(); }
}
/** Removes an extra jury member. Approvals already given stay valid. */
function adminRemoveJury(t, emailRaw) {
  adm_(t);
  const email = normEmail_(emailRaw), lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const m = extraJury_(), all = allStudents_();
    if (!m[email]) throw new Error('This jury member is not in the list any more.');
    const w = all.some(x => x.exEmail === email) ? [] : all.filter(x => x.waiting && x.invited.indexOf(email) >= 0 && !x.approvals.some(a => a.e === email));
    if (w.length) throw new Error('Not removed: ' + w.length + ' form' + (w.length > 1 ? 's are' : ' is') + ' waiting for the approval of ' + m[email] + ' (' + w.slice(0, 5).map(x => x.no).join(', ') + '). The examiner must withdraw the request first.');
    const name = m[email];
    delete m[email];
    PropertiesService.getScriptProperties().setProperty('EXTRA_JURY', JSON.stringify(m));
    audit_('admin', 'EXTRA_JURY_REMOVED', '', name + ' <' + email + '>');
    return { name: name, email: email };
  } finally { lock.releaseLock(); }
}
function adminReopen(t, noRaw) {
  adm_(t);
  const no = normNo_(noRaw);
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const st = allStudents_().filter(x => x.no === no)[0];
    if (!st) throw new Error('Student not found.');
    if (!st.finalized && !st.waiting) throw new Error('This form is not confirmed and not waiting for approval.');
    sheet_('Students').getRange(st.row, C.FIN, 1, 5).setValues([['', '', '', '', '']]);
    audit_('admin', 'REOPEN', no, st.finalized ? 'was confirmed ' + st.finalizedAt + ' by ' + st.finalizedBy : 'approval request cancelled (' + st.approvals.length + ' of ' + st.juryNeed + ')');
    return { reopened: no };
  } finally { lock.releaseLock(); }
}

/** Admin: add one student to the list. */
function adminAddStudent(t, o) {
  adm_(t);
  o = o || {};
  const no = normNo_(o.no), exEmail = normEmail_(o.exEmail), examiner = norm_(o.examiner),
        first = norm_(o.first), last = norm_(o.last), e1 = norm_(o.email), e2 = norm_(o.email2);
  if (!validNo_(no)) throw new Error('Enter a valid student number (4-20 letters or digits).');
  if (!validEmail_(exEmail)) throw new Error('Enter a valid examiner e-mail address.');
  if (!examiner) throw new Error('Enter the examiner name.');
  if (!first || !last) throw new Error('Enter the student name and surname.');
  if (e1 && !validEmail_(normEmail_(e1))) throw new Error('The student e-mail is not valid.');
  if (e2 && !validEmail_(normEmail_(e2))) throw new Error('The second e-mail is not valid.');
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    if (allStudents_().some(x => x.no === no)) throw new Error('Student ' + no + ' is already in the list. To change a student, import the corrected list.');
    const sh = sheet_('Students'), row = sh.getLastRow() + 1;
    if (sh.getMaxRows() < row) sh.insertRowsAfter(sh.getMaxRows(), row - sh.getMaxRows());
    sh.getRange(row, 1, 1, 7).setValues([[safe_(examiner), exEmail, no, safe_(first), safe_(last), e1, e2]]);
    fillRound_(sh, getSettings_().round);
    audit_('admin', 'ADD', no, JSON.stringify({ examiner: exEmail }));
    return { added: no };
  } finally { lock.releaseLock(); }
}

/** Admin: edit the list information of one student (number, names, e-mails, examiner). Grades already entered stay with the student. */
function adminEditStudent(t, oldNoRaw, o) {
  adm_(t);
  o = o || {};
  const oldNo = normNo_(oldNoRaw), no = normNo_(o.no), exEmail = normEmail_(o.exEmail), examiner = norm_(o.examiner),
        first = norm_(o.first), last = norm_(o.last), e1 = norm_(o.email), e2 = norm_(o.email2);
  if (!validNo_(no)) throw new Error('Enter a valid student number (4-20 letters or digits).');
  if (!validEmail_(exEmail)) throw new Error('Enter a valid examiner e-mail address.');
  if (!examiner) throw new Error('Enter the examiner name.');
  if (!first || !last) throw new Error('Enter the student name and surname.');
  if (e1 && !validEmail_(normEmail_(e1))) throw new Error('The student e-mail is not valid.');
  if (e2 && !validEmail_(normEmail_(e2))) throw new Error('The second e-mail is not valid.');
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const all = allStudents_(), st = all.filter(x => x.no === oldNo)[0];
    if (!st) throw new Error('Student not found.');
    if (no !== oldNo && all.some(x => x.no === no)) throw new Error('Student number ' + no + ' already belongs to another student.');
    const before = { no: st.no, first: st.first, last: st.last, email: st.email, email2: st.email2, examiner: st.examiner, exEmail: st.exEmail };
    const sh = sheet_('Students');
    const archived = st.finalized && st.exEmail !== exEmail;       // a SIGNED form never moves: it is archived as it is
    if (archived) { archiveForm_(st, 'Reassigned after signing', examiner + ' <' + exEmail + '>'); clearForm_(sh, st.row); }
    else if (st.waiting && st.exEmail !== exEmail) sh.getRange(st.row, C.JURY_NEED, 1, 3).setValues([['', '', '']]);   // an unfinished request does not move
    sh.getRange(st.row, 1, 1, 7).setValues([[safe_(examiner), exEmail, no, safe_(first), safe_(last), e1, e2]]);
    audit_('admin', 'EDIT', oldNo, JSON.stringify({ before: before, after: { no: no, first: first, last: last, email: e1, email2: e2, examiner: examiner, exEmail: exEmail } }));
    return { edited: no, examinerChanged: before.exEmail !== exEmail, hadGrades: !!st.updated && !archived, archivedSigned: archived, oldExaminer: st.examiner };
  } finally { lock.releaseLock(); }
}

/** Admin: remove one student (and everything entered for them). A copy of what was entered is kept in the Audit tab. */
function adminRemoveStudent(t, noRaw) {
  adm_(t);
  const no = normNo_(noRaw);
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const st = allStudents_().filter(x => x.no === no)[0];
    if (!st) throw new Error('Student not found.');
    const had = !!st.updated;
    if (st.finalized) archiveForm_(st, 'Student removed from the list', '');
    audit_('admin', 'REMOVE', no, JSON.stringify({ name: st.first + ' ' + st.last, examiner: st.exEmail, ratings: RATINGS.map(x => st[x.k]).join(''),
      mark1: st.mark1, mark2: st.mark2, total: st.total, grade: st.grade, sim: st.sim, simDecision: st.simDec, simReason: st.simWhy, appL: st.appL, accL: st.accL, report: st.report, logbook: st.logbook, notes: st.notes }));
    sheet_('Students').deleteRow(st.row);
    return { removed: no, hadGrades: had, archivedSigned: st.finalized };
  } finally { lock.releaseLock(); }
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
    const add = [], upd = [], reassigned = [], signed = [];
    let same = 0;
    p.rows.forEach(r => {
      const o = byNo[r.no];
      if (!o) return add.push(r);
      const changed = o.examiner !== r.examiner || o.exEmail !== r.exEmail || o.first !== r.first || o.last !== r.last || o.email !== r.email || o.email2 !== r.email2;
      if (!changed) return same++;
      upd.push({ r: r, row: o.row, o: o });
      if (o.exEmail !== r.exEmail && o.finalized) signed.push(r.no + ' (' + o.examiner + ' -> ' + r.examiner + ')');
      else if (o.exEmail !== r.exEmail && (o.updated || o.mark1 !== '' || o.grade)) reassigned.push(r.no + ' (' + o.examiner + ' -> ' + r.examiner + ')');
    });
    const missing = existing.filter(s => !inFile[s.no]);
    const ex = {}; p.rows.forEach(r => { const e = ex[r.exEmail] = ex[r.exEmail] || { name: r.examiner, email: r.exEmail, count: 0 }; e.count++; });
    const res = { total: p.rows.length, added: add.length, updated: upd.length, unchanged: same, missing: missing.length,
                  removing: removeMissing ? missing.length : 0, missingWithGrades: missing.filter(s => s.updated || s.mark1 !== '' || s.grade).length,
                  reassignedWithGrades: reassigned.slice(0, 20), signedArchived: signed.slice(0, 20), signedArchivedCount: signed.length,
                  missingSigned: missing.filter(s => s.finalized).length, examiners: Object.keys(ex).map(k => ex[k]), warnings: p.warnings, done: false };
    if (dryRun) return res;

    upd.forEach(u => { if (u.o.finalized && u.o.exEmail !== u.r.exEmail) { archiveForm_(u.o, 'Reassigned after signing (import)', u.r.examiner + ' <' + u.r.exEmail + '>'); clearForm_(sh, u.row); } });
    if (removeMissing) missing.filter(m => m.finalized).forEach(m => archiveForm_(m, 'Student removed from the list (import)', ''));
    upd.forEach(u => { if (u.o.waiting && u.o.exEmail !== u.r.exEmail) sh.getRange(u.row, C.JURY_NEED, 1, 3).setValues([['', '', '']]); });
    upd.forEach(u => sh.getRange(u.row, 1, 1, 7).setValues([[u.r.examiner, u.r.exEmail, u.r.no, u.r.first, u.r.last, u.r.email, u.r.email2]]));
    if (add.length) {
      const start = sh.getLastRow() + 1;
      if (sh.getMaxRows() < start + add.length - 1) sh.insertRowsAfter(sh.getMaxRows(), start + add.length - 1 - sh.getMaxRows());
      sh.getRange(start, 1, add.length, 7).setValues(add.map(r => [r.examiner, r.exEmail, r.no, r.first, r.last, r.email, r.email2]));
    }
    if (removeMissing) missing.map(s => s.row).sort((a, b) => b - a).forEach(r => sh.deleteRow(r));   // bottom-up
    fillRound_(sh, getSettings_().round);
    audit_('admin', 'IMPORT', '', JSON.stringify({ added: res.added, updated: res.updated, removed: res.removing }));
    res.done = true;
    return res;
  } finally { lock.releaseLock(); }
}

/* ===================== rounds (terms): archive one, start the next, open old ones any time ===================== */
function roundsList_() {
  const sh = sheet_('Rounds'), n = sh.getLastRow();
  if (n < 2) return [];
  return sh.getRange(2, 1, n - 1, ROUND_HEADERS.length).getValues().map(r => ({
    at: fmt_(r[0]), name: String(r[1]), students: r[2], complete: r[3], finalized: r[4], archivedForms: r[5],
    id: String(r[6]), url: String(r[7]), title: String(r[8]), dueDate: String(cell_(r[9]))
  })).reverse();
}

/** Copies the whole current round (students, grades, archived forms, audit log) into its own Google Sheet, registers it,
 *  then empties the live list so a new round can start. dryRun=true only reports what would happen. */
function adminArchiveRound(t, o, dryRun) {
  adm_(t);
  o = o || {};
  const cur = getSettings_();
  const name = norm_(o.name) || cur.round, newRound = norm_(o.newRound), newTitle = norm_(o.newTitle).slice(0, 120) || cur.title;
  if (!name || name.length > 60) throw new Error('Enter the name of the round you are archiving (up to 60 characters).');
  if (!newRound || newRound.length > 60) throw new Error('Enter the name of the NEW round (up to 60 characters).');
  if (newRound.toLowerCase() === name.toLowerCase()) throw new Error('The new round needs a different name from the round being archived.');
  if (roundsList_().some(r => r.name.toLowerCase() === name.toLowerCase())) throw new Error('A round called "' + name + '" is already archived. Use another name.');
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const students = allStudents_();
    if (!students.length) throw new Error('Nothing to archive: the student list is empty.');
    const arch = archiveTable_();
    const res = { name: name, newRound: newRound, newTitle: newTitle, students: students.length, complete: students.filter(x => x.complete).length,
                  finalized: students.filter(x => x.finalized).length, archivedForms: arch.rows.length, done: false };
    if (dryRun) return res;

    const src = db_();
    fillRound_(sheet_('Students'), name);                               // the archived copy shows the name it is archived under
    const ss = SpreadsheetApp.create('Summer Training - ' + name);
    ['Students', 'Archived forms', 'Audit', 'Reports', 'Messages'].forEach(n => { const c = src.getSheetByName(n).copyTo(ss); c.setName(n); });
    const info = ss.insertSheet('Round info');
    info.getRange(1, 1, 5, 2).setValues([['Round', name], ['Page title', cur.title], ['Due date', cur.dueDate || ''], ['Archived at', fmt_(new Date())], ['Students', students.length]]);
    info.getRange(1, 1, 5, 1).setFontWeight('bold');
    ss.deleteSheet(ss.getSheets()[0]);                                  // the empty default sheet
    if (ss.getSheetByName('Students').getLastRow() !== src.getSheetByName('Students').getLastRow())
      throw new Error('The copy could not be verified, so nothing was cleared. Try again.');

    sheet_('Rounds').appendRow([new Date(), name, res.students, res.complete, res.finalized, res.archivedForms, ss.getId(), ss.getUrl(), cur.title, cur.dueDate || '']);
    // empty the live round
    const wipe = (sheet, cols) => { const n = sheet.getLastRow(); if (n > 1) sheet.getRange(2, 1, n - 1, cols).clearContent(); };
    wipe(sheet_('Students'), SHEET_COLS); wipe(sheet_('Archived forms'), ARCHIVE_HEADERS().length); wipe(sheet_('Audit'), 5); wipe(sheet_('Reports'), REPORT_HEADERS.length); wipe(sheet_('Messages'), MSG_HEADERS.length);
    const p = PropertiesService.getScriptProperties();
    p.setProperty('SETTINGS', JSON.stringify(Object.assign({}, cur, { round: newRound, title: newTitle, dueDate: '', incToUDate: '', reportDue: '', contactDue: '', open: true })));   // the dates are set again for the new round; the reminder choices stay
    p.deleteProperty('LAST_REMINDER'); p.deleteProperty('LAST_INC_REMINDER');
    try { ensureReminderTrigger_(false); ensureIncTrigger_(false); } catch (e) {}
    audit_('admin', 'ARCHIVE_ROUND', '', JSON.stringify({ archived: name, url: ss.getUrl(), students: res.students, newRound: newRound }));
    try { if (src.getName().indexOf(DB_NAME) === 0) src.rename(DB_NAME + ' - ' + newRound); } catch (e) {}
    res.done = true; res.url = ss.getUrl();
    return res;
  } finally { lock.releaseLock(); }
}

/** Read-only look at an archived round (same table as the Excel download). Only rounds in the registry can be opened. */
function adminRoundData(t, id) {
  adm_(t);
  const r = roundsList_().filter(x => x.id === String(id))[0];
  if (!r) throw new Error('Round not found.');
  let ss;
  try { ss = SpreadsheetApp.openById(r.id); } catch (e) { throw new Error('The archived Sheet of "' + r.name + '" could not be opened. Was it deleted from Drive?'); }
  const out = exportPayload_(studentsOf_(ss.getSheetByName('Students')), archiveTableOf_(ss.getSheetByName('Archived forms')), r.name);
  out.meta = r;
  return out;
}
