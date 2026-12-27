/**
 * ระบบบริหารความเสี่ยงและความปลอดภัยโรงพยาบาล (Hospital Risk Management System)
 * ออกแบบตามแนวทางมาตรฐาน HA ฉบับที่ 5 (II-1.2 ระบบบริหารความเสี่ยงและความปลอดภัย)
 * Google Sheets + Google Apps Script (V8)
 *
 * ไฟล์นี้ = Backend ทั้งหมด  |  Index.html = หน้าเว็บสำหรับพนักงาน/ทีมความเสี่ยง
 *
 * วิธีติดตั้งแบบย่อ (รายละเอียดอยู่ในคู่มือ):
 *   1) เปิด Google Sheet → ส่วนขยาย → Apps Script → วางไฟล์ Code.gs, Index.html, appsscript.json
 *   2) รันฟังก์ชัน setup() ครั้งแรก (อนุญาตสิทธิ์) → ระบบสร้างชีตทั้งหมด + ผู้ใช้ admin
 *   3) (ถ้ามีข้อมูลเดิม) เมนู "ระบบความเสี่ยง HA" → นำเข้าข้อมูลเดิมจากชีต data
 *   4) ทำให้ใช้งานได้ (Deploy) → เว็บแอป → Execute as: Me → Who has access: Anyone
 */

/* =========================================================================
 * 1) ค่าคงที่ / โครงสร้างข้อมูล
 * ========================================================================= */
const APP_NAME = 'ระบบบริหารความเสี่ยงและความปลอดภัย (HA)';
const TZ = 'Asia/Bangkok';
const API_VERSION = 6;  // เพิ่มทุกครั้งที่มีฟีเจอร์ใหม่ฝั่งเซิร์ฟเวอร์ — หน้าเว็บเปิดฟีเจอร์ตามเลขนี้

const SH = {
  INC: 'Incidents',        // ทะเบียนอุบัติการณ์ (IR)
  RCA: 'RCA',              // การวิเคราะห์หาสาเหตุราก
  CAPA: 'CAPA',            // มาตรการแก้ไข/ป้องกัน
  REG: 'RiskRegister',     // ทะเบียนความเสี่ยง (Risk Profile)
  LISTS: 'Lists',          // รายการตัวเลือกที่แก้ไขได้
  SET: 'Settings',         // ค่าตั้งระบบ
  USERS: 'Users',          // ผู้ใช้ทีมความเสี่ยง/หัวหน้าแผนก
  KPI: 'KPI',              // ตัวชี้วัด (สร้างอัตโนมัติ)
  MONTHLY: 'Monthly',      // สรุปรายเดือน (สร้างอัตโนมัติ)
  LOG: 'AuditLog',         // บันทึกการแก้ไข
  PUSH: 'PushTokens',      // อุปกรณ์ที่เปิดรับแจ้งเตือน (Web Push)
  CENSUS: 'Census',        // ข้อมูลฐาน: วันนอน/ผู้ป่วยนอก รายเดือน (ตัวหารของอัตรา)
  CMP: 'Complaints',       // ข้อร้องเรียน
  LESSON: 'Lessons',       // คลังบทเรียน
  ROUND: 'Rounds',         // บันทึกการตรวจเยี่ยมความเสี่ยง
  RITEM: 'RoundItems',     // รายการตรวจ (แก้ไขได้)
  AISUM: 'AiSummaries'     // สรุปประเด็นประจำเดือนโดย AI (เก็บไว้ใช้ซ้ำ)
};

/** [key, หัวคอลัมน์ภาษาไทย] — ห้ามสลับลำดับคอลัมน์ในชีต */
const SCHEMA = {
  Incidents: [
    ['irNo', 'IR No.'], ['createdAt', 'วันเวลาที่รายงาน'], ['incidentDate', 'วันที่เกิดเหตุ'],
    ['incidentTime', 'เวลาเกิดเหตุ'], ['shift', 'เวร'], ['reportDept', 'แผนกที่รายงาน'],
    ['reporterName', 'ผู้รายงาน'], ['location', 'สถานที่เกิดเหตุ'], ['patientType', 'ประเภทผู้ป่วย'],
    ['hn', 'HN'], ['description', 'รายละเอียดเหตุการณ์/สาเหตุ'], ['immediateAction', 'การแก้ไขเบื้องต้น'],
    ['respDepts', 'แผนกที่ต้องแก้ไข'], ['eventTypes', 'ประเภทเหตุการณ์'], ['riskCategory', 'ประเภทความเสี่ยง'],
    ['riskGroup', 'กลุ่มความเสี่ยง'], ['severity', 'ระดับความรุนแรง'], ['harmClass', 'Near miss/Miss'],
    ['safetyGoal', '2P Safety Goals'], ['isSentinel', 'Sentinel'], ['rcaRequired', 'ต้องทำ RCA'],
    ['status', 'สถานะ'], ['reviewer', 'ผู้ทบทวน'], ['reviewNote', 'ความเห็นทีมความเสี่ยง'],
    ['dueDate', 'กำหนดแล้วเสร็จ'], ['closedAt', 'วันที่ปิดเรื่อง'], ['updatedAt', 'แก้ไขล่าสุด'],
    ['source', 'แหล่งข้อมูล'], ['rcaMeeting', 'วันนัดประชุม RCA'], ['feedback', 'ข้อความถึงผู้รายงาน'],
    ['staffCare', 'การดูแลบุคลากร (Second victim)'], ['purgedAt', 'วันที่ลบข้อมูลระบุตัวตน (PDPA)']
  ],
  RCA: [
    ['irNo', 'IR No.'], ['rcaDate', 'วันที่ทำ RCA'], ['team', 'ทีมวิเคราะห์'], ['timeline', 'ลำดับเหตุการณ์'],
    ['rootCategories', 'หมวดสาเหตุ'], ['rootCauses', 'สาเหตุราก'], ['fiveWhys', '5 Whys'],
    ['contributing', 'ปัจจัยเอื้อ'], ['lessons', 'บทเรียน/การเรียนรู้'], ['createdBy', 'ผู้บันทึก'],
    ['updatedAt', 'แก้ไขล่าสุด'], ['aiAssisted', 'ใช้ AI ช่วยร่าง']
  ],
  CAPA: [
    ['actionId', 'Action ID'], ['irNo', 'IR No.'], ['riskId', 'Risk ID'], ['action', 'มาตรการ'],
    ['actionType', 'ประเภทมาตรการ'], ['strength', 'ระดับความแข็งแรง'], ['ownerDept', 'แผนกรับผิดชอบ'],
    ['ownerName', 'ผู้รับผิดชอบ'], ['dueDate', 'กำหนดเสร็จ'], ['status', 'สถานะ'], ['completedAt', 'วันที่เสร็จ'],
    ['evidence', 'หลักฐาน/ผลการดำเนินการ'], ['effectiveness', 'ประเมินประสิทธิผล'], ['createdAt', 'วันที่สร้าง'],
    ['updatedAt', 'แก้ไขล่าสุด'], ['source', 'แหล่งที่มา']
  ],
  RiskRegister: [
    ['riskId', 'Risk ID'], ['dept', 'แผนก/ทีม'], ['riskName', 'ความเสี่ยง'], ['category', 'ประเภทความเสี่ยง'],
    ['cause', 'สาเหตุ/ปัจจัยเสี่ยง'], ['likelihood', 'โอกาสเกิด (1-5)'], ['impact', 'ผลกระทบ (1-5)'],
    ['score', 'คะแนน (L×I)'], ['level', 'ระดับความเสี่ยง'], ['controls', 'มาตรการควบคุมที่มีอยู่'],
    ['prevention', 'มาตรการป้องกันเพิ่มเติม'], ['owner', 'ผู้รับผิดชอบ'], ['reviewDate', 'วันทบทวนถัดไป'],
    ['status', 'สถานะ'], ['createdAt', 'วันที่สร้าง'], ['updatedAt', 'แก้ไขล่าสุด'],
    ['eventTypes', 'ประเภทเหตุการณ์ที่เกี่ยวข้อง']
  ],
  Users: [
    ['username', 'ชื่อผู้ใช้'], ['passwordHash', 'รหัสผ่าน (hash)'], ['displayName', 'ชื่อที่แสดง'],
    ['role', 'บทบาท (ADMIN/RM/DEPT)'], ['dept', 'แผนก (สำหรับ DEPT)'], ['email', 'อีเมลแจ้งเตือน'],
    ['active', 'ใช้งาน (TRUE/FALSE)']
  ],
  AuditLog: [
    ['ts', 'เวลา'], ['user', 'ผู้ใช้'], ['action', 'การกระทำ'], ['ref', 'อ้างอิง'], ['detail', 'รายละเอียด']
  ],
  PushTokens: [
    ['token', 'FCM Token'], ['username', 'ชื่อผู้ใช้'], ['device', 'อุปกรณ์'], ['createdAt', 'วันที่ลงทะเบียน'],
    ['lastSeen', 'ใช้งานล่าสุด'], ['active', 'ใช้งาน (TRUE/FALSE)'], ['lastError', 'ข้อผิดพลาดล่าสุด']
  ],
  Census: [
    ['month', 'เดือน (yyyy-MM ค.ศ.)'], ['patientDays', 'วันนอนผู้ป่วยใน'], ['admissions', 'รับใหม่ (admit)'],
    ['opdVisits', 'ผู้ป่วยนอก (ครั้ง)'], ['erVisits', 'ผู้ป่วยฉุกเฉิน (ครั้ง)'], ['updatedBy', 'บันทึกโดย'], ['updatedAt', 'แก้ไขล่าสุด']
  ],
  Complaints: [
    ['cmpId', 'เลขที่'], ['receivedAt', 'วันที่รับเรื่อง'], ['channel', 'ช่องทาง'], ['complainant', 'ผู้ร้องเรียน'],
    ['contact', 'ช่องทางติดต่อกลับ'], ['patientType', 'ประเภทผู้ป่วย'], ['category', 'หมวดเรื่อง'], ['depts', 'หน่วยงานที่เกี่ยวข้อง'],
    ['detail', 'รายละเอียด'], ['severity', 'ระดับความรุนแรง (1-5)'], ['status', 'สถานะ'], ['ackAt', 'วันที่แจ้งรับเรื่อง'],
    ['investigation', 'ผลการตรวจสอบ'], ['response', 'การตอบกลับผู้ร้องเรียน'], ['respondedAt', 'วันที่ตอบกลับ'],
    ['outcome', 'ผลลัพธ์/ความพึงพอใจ'], ['irNo', 'IR ที่เกี่ยวข้อง'], ['dueDate', 'กำหนดตอบกลับ'], ['closedAt', 'วันที่ปิดเรื่อง'],
    ['createdBy', 'ผู้บันทึก'], ['updatedAt', 'แก้ไขล่าสุด'], ['purgedAt', 'วันที่ลบข้อมูลระบุตัวตน (PDPA)']
  ],
  Lessons: [
    ['lessonId', 'รหัส'], ['title', 'หัวข้อ'], ['whatHappened', 'เกิดอะไรขึ้น'], ['why', 'ทำไมจึงเกิด'], ['whatChanged', 'สิ่งที่เปลี่ยนแปลง'],
    ['takeaway', 'สิ่งที่ทุกคนควรทำ'], ['category', 'หมวด'], ['sourceIr', 'IR อ้างอิง'], ['quiz', 'แบบทดสอบ (JSON)'],
    ['published', 'เผยแพร่ (TRUE/FALSE)'], ['publishedAt', 'วันที่เผยแพร่'], ['author', 'ผู้จัดทำ'], ['views', 'เปิดอ่าน'],
    ['attempts', 'ทำแบบทดสอบ'], ['correct', 'ตอบถูกทุกข้อ'], ['updatedAt', 'แก้ไขล่าสุด']
  ],
  Rounds: [
    ['roundId', 'รหัส'], ['roundDate', 'วันที่ตรวจ'], ['dept', 'หน่วยงาน'], ['auditors', 'ผู้ตรวจ'], ['results', 'ผลการตรวจ (JSON)'],
    ['score', 'คะแนน (%)'], ['findings', 'ข้อที่ไม่ผ่าน'], ['note', 'ข้อสังเกต'], ['createdBy', 'ผู้บันทึก'], ['createdAt', 'วันที่บันทึก']
  ],
  RoundItems: [
    ['group', 'หมวด'], ['item', 'รายการตรวจ'], ['active', 'ใช้งาน (TRUE/FALSE)']
  ],
  AiSummaries: [
    ['month', 'เดือน (yyyy-MM ค.ศ.)'], ['result', 'ผลสรุป (JSON)'], ['model', 'โมเดล'], ['createdBy', 'ผู้สร้าง'], ['createdAt', 'วันที่สร้าง']
  ]
};

/** ระดับความรุนแรงตามเกณฑ์ HA/NCC MERP (คลินิก A–I) และความเสี่ยงทั่วไป (1–5) */
const SEVERITY = {
  clinical: [
    { code: 'A', label: 'A = มีโอกาสเกิดความคลาดเคลื่อน', desc: 'เหตุการณ์/สภาพการณ์ที่มีโอกาสก่อให้เกิดความคลาดเคลื่อน (ยังไม่เกิด)' },
    { code: 'B', label: 'B = เกิดแล้วไม่ถึงตัวผู้ป่วย', desc: 'เกิดความคลาดเคลื่อนขึ้นแล้ว แต่ยังไม่ถึงตัวผู้ป่วย' },
    { code: 'C', label: 'C = ถึงตัวผู้ป่วยแล้วไม่ทำให้เกิดอันตราย', desc: 'ถึงตัวผู้ป่วย แต่ไม่เกิดอันตราย' },
    { code: 'D', label: 'D = ต้องเฝ้าระวัง', desc: 'ถึงตัวผู้ป่วย ต้องเฝ้าระวังเพื่อให้มั่นใจว่าไม่เกิดอันตราย' },
    { code: 'E', label: 'E = ต้องให้การรักษา', desc: 'เกิดอันตรายชั่วคราว ต้องให้การรักษา/แก้ไขเพิ่มเติม' },
    { code: 'F', label: 'F = ทำให้นอนโรงพยาบาลนานขึ้น', desc: 'เกิดอันตรายชั่วคราว ต้องนอนโรงพยาบาลหรืออยู่นานขึ้น' },
    { code: 'G', label: 'G = เป็นอันตรายถาวร/พิการ', desc: 'เกิดอันตรายถาวรแก่ผู้ป่วย' },
    { code: 'H', label: 'H = ต้องช่วยฟื้นคืนชีพ', desc: 'เกิดอันตรายจนเกือบเสียชีวิต ต้องช่วยชีวิต' },
    { code: 'I', label: 'I = เสียชีวิต', desc: 'อาจเป็นสาเหตุของการเสียชีวิต' }
  ],
  general: [
    { code: '1', label: '1 = น้อยมาก', desc: 'เกิดความผิดพลาด ไม่มีผลกระทบต่อผู้ป่วย/บุคลากร/องค์กร แต่ควรเฝ้าระวัง' },
    { code: '2', label: '2 = น้อย', desc: 'มีผลกระทบเล็กน้อย แก้ไขได้ทันที ไม่มีความเสียหายต่อเนื่อง' },
    { code: '3', label: '3 = ปานกลาง', desc: 'มีผลกระทบ ต้องแก้ไข/ใช้ทรัพยากรเพิ่ม หรือมีข้อร้องเรียน' },
    { code: '4', label: '4 = สูง', desc: 'ผลกระทบสูง เสียหายต่อทรัพย์สิน/ชื่อเสียง หรือบุคลากรบาดเจ็บ' },
    { code: '5', label: '5 = สูงมาก', desc: 'ผลกระทบรุนแรงมาก เสียหายร้ายแรง/ฟ้องร้อง/สื่อมวลชน' }
  ]
};

const STATUS = ['ใหม่', 'รับเรื่องแล้ว', 'กำลังวิเคราะห์ (RCA)', 'ดำเนินการแก้ไข', 'ติดตามผล', 'ปิดเรื่อง'];
const CAPA_STATUS = ['รอดำเนินการ', 'กำลังดำเนินการ', 'เสร็จสิ้น', 'ยกเลิก'];
const CAPA_TYPES = ['แก้ไข (Corrective)', 'ป้องกัน (Preventive)', 'ปรับระบบ/แนวทางปฏิบัติ', 'อบรม/สื่อสาร', 'มติที่ประชุม'];
const CAPA_STRENGTH = ['Strong - ปรับระบบ/forcing function/ออกแบบใหม่', 'Intermediate - checklist/มาตรฐาน/เพิ่มคน', 'Weak - อบรม/เตือน/นโยบาย'];
const ROOT_CATEGORIES = ['คน (Man)', 'วิธีการ/ระบบงาน (Method)', 'เครื่องมือ/อุปกรณ์ (Machine)',
  'ยา/วัสดุ (Material)', 'สิ่งแวดล้อม (Environment)', 'การสื่อสาร (Communication)', 'นโยบาย/การบริหาร (Management)'];

/** ค่าเริ่มต้นของรายการตัวเลือก (สร้างจากฐานข้อมูลเดิมของโรงพยาบาล) — แก้ไขได้ในชีต Lists */
const DEFAULT_LISTS = {
  'แผนก': ['ผู้ป่วยใน', 'ผู้ป่วยนอก-ฉุกเฉิน', 'ห้องยา', 'องค์กรแพทย์', 'ห้องชันสูตร', 'รังสีเอกซเรย์',
    'เวชระเบียน', 'ห้องผ่าตัดห้องคลอด', 'หน่วยจ่ายกลาง', 'การเงินใน', 'การเงินนอก', 'บัญชี', 'สิทธิประโยชน์',
    'พรบ./ประกันชีวิต', 'IT', 'อาคารสถานที่', 'ยานยนต์', 'โภชนาการ', 'แม่บ้าน', 'ซักฟอก', 'ธุรการบุคคล',
    'พัสดุ-จัดซื้อ', 'เวรเปล', 'ตรวจสุขภาพ-เชิงรุก', 'คณะกรรมการENV', 'คณะกรรมการIC', 'คณะกรรมการความเสี่ยง'],
  'ประเภทเหตุการณ์': ['1.ด้านระบบดูแลผู้ป่วย', '2.ด้านการควบคุมการติดเชื้อในโรงพยาบาล',
    '3.1 Prescribing error (การสั่งใช้ยา)', '3.2 Transcribing error (การคัดลอกคำสั่งสั่งใช้ยา)',
    '3.3 Pre-dispensing error (ก่อนจ่ายยา)', '3.4 Dispensing error (การจ่ายยา)',
    '3.5 Administration error (การบริหารยา)', '3.6 ด้านเลือด/สารน้ำ',
    '4.ด้านสิทธิผู้ป่วย/จริยธรรม/ข้อร้องเรียน', '5.ด้านอุปกรณ์/เครื่องมือ',
    '6.ด้านอาคารสถานที่/สิ่งแวดล้อม/อาชีวอนามัย', '7.ด้านเทคโนโลยีสารสนเทศและเวชระเบียน', '8.ด้านการเงิน'],
  'ประเภทความเสี่ยง': ['1.1 ทางคลินิก', '1.2 คลินิกเฉพาะโรค', '2.1 ENV', '2.2 การเงิน', '2.3 เวชระเบียน',
    '2.4 ด้านบริการ', '2.5 เครื่องมืออุปกรณ์', '2.6 สิทธิผู้ป่วย', '2.7 เทคโนโลยีสารสนเทศ'],
  '2P Safety Goals': ['S - Safe Surgery', 'I - Infection Control', 'M - Medication & Blood Safety',
    'P - Patient Care Processes', 'L - Line, Tube, Catheter & Laboratory', 'E - Emergency Response',
    'Personnel - ความปลอดภัยบุคลากร', 'ไม่เกี่ยวข้อง'],
  'สถานที่': ['OPD', 'ER', 'IPD/หอผู้ป่วย', 'ห้องยา', 'ห้องชันสูตร', 'รังสีวิทยา', 'ห้องผ่าตัด', 'ห้องคลอด',
    'การเงิน', 'เวชระเบียน', 'พื้นที่ส่วนกลาง', 'อื่น ๆ'],
  'ประเภทผู้ป่วย': ['ผู้ป่วยนอก (OPD)', 'ผู้ป่วยใน (IPD)', 'ผู้ป่วยฉุกเฉิน (ER)', 'ไม่เกี่ยวกับผู้ป่วย'],
  'เวร': ['เวรเช้า', 'เวรบ่าย', 'เวรดึก']
};

const DEFAULT_SETTINGS = [
  ['HOSPITAL_NAME', 'โรงพยาบาล', 'ชื่อโรงพยาบาล (แสดงบนหน้าเว็บ/อีเมล)'],
  ['IR_PREFIX', 'No.', 'คำนำหน้าเลข IR (ใช้รูปแบบเดิม No.1015)'],
  ['IR_START', '1001', 'เลข IR เริ่มต้น (กรณียังไม่มีข้อมูล)'],
  ['NOTIFY_EMAILS', '', 'อีเมลทีมความเสี่ยง คั่นด้วย , (แจ้งเตือนทันทีเมื่อมีระดับรุนแรง)'],
  ['NO_HARM_CLINICAL', 'A,B,C,D', 'ระดับคลินิกที่นับเป็น Near miss/ไม่เกิดอันตราย'],
  ['NO_HARM_GENERAL', '1,2,3', 'ระดับทั่วไปที่นับเป็น Near miss/ไม่เกิดอันตราย'],
  ['RCA_LEVELS', 'E,F,G,H,I,3,4,5', 'ระดับที่ต้องทำ RCA'],
  ['SENTINEL_LEVELS', 'G,H,I,5', 'ระดับ Sentinel event — แจ้งผู้บริหารทันที'],
  ['RCA_DUE_DAYS', '30', 'จำนวนวันที่ต้องทำ RCA ให้เสร็จ'],
  ['ACTION_DUE_DAYS', '14', 'จำนวนวันกำหนดแก้ไข สำหรับเหตุการณ์ที่ไม่ต้องทำ RCA'],
  ['TARGET_REPORT_GROWTH', '10', 'เป้าหมายจำนวนรายงานเพิ่มขึ้น (%)'],
  ['TARGET_RCA_PCT', '90', 'เป้าหมายร้อยละการทำ RCA ในระดับรุนแรง'],
  ['TARGET_SEVERE_DECREASE', '10', 'เป้าหมายลดอุบัติการณ์รุนแรง (%)'],
  ['PUBLIC_REGISTER', 'TRUE', 'แสดงแท็บ "ทะเบียนอุบัติการณ์" ให้พนักงานทุกคนดูได้โดยไม่ต้องล็อกอิน (TRUE/FALSE)'],
  ['PUBLIC_MASK', 'TRUE', 'ทะเบียนสาธารณะ: ปิดบัง HN/ชื่อบุคคลในรายละเอียด (แนะนำ TRUE)'],
  ['AI_ENABLED', 'TRUE', 'เปิดใช้ AI (Claude) ช่วยวิเคราะห์ RCA — TRUE/FALSE (API key ตั้งที่เมนู ไม่เก็บในชีต)'],
  ['AI_MODEL', 'claude-sonnet-5-5', 'รุ่นโมเดล Claude ที่ใช้'],
  ['AI_MAX_TOKENS', '10000', 'เพดานความยาวคำตอบของ AI (tokens) — RCA ใช้อย่างน้อย 16000 เสมอ, จ่ายตามที่ใช้จริง'],
  ['AI_HOURLY_LIMIT', '30', 'จำนวนครั้งเรียก AI สูงสุดต่อชั่วโมงทั้งระบบ (คุมค่าใช้จ่าย)'],
  ['AI_SIMILAR_DAYS', '365', 'ดึงเหตุการณ์ที่คล้ายกันย้อนหลังกี่วันไปให้ AI ประกอบการวิเคราะห์'],
  ['PUSH_ENABLED', 'TRUE', 'เปิดใช้ Web Push แจ้งเตือนบนมือถือ/คอมพิวเตอร์ — TRUE/FALSE (กุญแจ Firebase ตั้งที่เมนู ไม่เก็บในชีต)'],
  ['PUSH_SITE_URL', 'https://raksakon-time.github.io/raksakon-risk-web/', 'ที่อยู่หน้าเว็บที่เปิดเมื่อกดแจ้งเตือน'],
  ['PUSH_NEW_IR', 'TRUE', 'แจ้งเตือนเมื่อมีรายงานใหม่ → ทีม RM/ADMIN และหัวหน้าแผนกที่ต้องแก้ไข (TRUE/FALSE)'],
  ['PUSH_STATUS', 'TRUE', 'แจ้งเตือนหัวหน้าแผนกเมื่อสถานะ IR เปลี่ยน (TRUE/FALSE)'],
  ['PUSH_DIGEST', 'TRUE', 'แจ้งเตือนสรุปงานค้างทุกเช้า พร้อมอีเมลสรุปรายวัน (TRUE/FALSE)'],
  ['RCA_REMIND_DAYS', '7,20,28', 'เตือนทำ RCA เมื่อผ่านไปกี่วันนับจากรายงาน (คั่นด้วย ,) — เกินกำหนดแล้วเตือนทุก 7 วัน'],
  ['CHAIR_EMAILS', '', 'อีเมลประธาน/เลขาคณะกรรมการ รับสรุปประจำสัปดาห์ทุกวันจันทร์ (คั่นด้วย ,)'],
  ['WEEKLY_SUMMARY', 'TRUE', 'ส่งสรุปประจำสัปดาห์ทุกวันจันทร์ 07:00 น. (TRUE/FALSE)'],
  ['REPEAT_N', '3', 'สัญญาณเหตุการณ์ซ้ำ: เหตุการณ์ประเภทเดียวกันในแผนกเดียวกันกี่ครั้ง'],
  ['REPEAT_DAYS', '30', 'สัญญาณเหตุการณ์ซ้ำ: ภายในกี่วัน'],
  ['EFFECT_REVIEW_DAYS', '60', 'เตือนประเมินประสิทธิผล CAPA หลังทำเสร็จกี่วัน'],
  ['COMPLAINT_ACK_DAYS', '1', 'ข้อร้องเรียน: ต้องแจ้งรับเรื่องภายในกี่วัน'],
  ['COMPLAINT_DUE_DAYS', '15', 'ข้อร้องเรียน: ต้องตอบกลับผู้ร้องเรียนภายในกี่วัน'],
  ['LESSON_PUSH', 'TRUE', 'แจ้งเตือนผู้ใช้ทุกคนเมื่อเผยแพร่บทเรียนใหม่ (TRUE/FALSE)'],
  ['BACKUP_KEEP', '12', 'จำนวนไฟล์สำรองรายสัปดาห์ที่เก็บไว้ (ไฟล์เก่ากว่านี้ย้ายไปถังขยะ) — 0 = ไม่สำรอง'],
  ['RETAIN_PHI_YEARS', '5', 'PDPA: ลบ HN/ชื่อผู้รายงาน/ข้อมูลผู้ร้องเรียน ของเรื่องที่ปิดแล้วเมื่อครบกี่ปี (สถิติและบทเรียนยังอยู่) — 0 = ไม่ลบ'],
  ['RETAIN_LOG_YEARS', '3', 'PDPA: เก็บบันทึกการใช้งาน (AuditLog) กี่ปี — 0 = เก็บตลอด'],
  ['AI_PUBLIC_HOURLY', '20', 'จำนวนครั้ง/ชั่วโมง ที่พนักงาน (ไม่ต้องล็อกอิน) ใช้ AI ช่วยเลือกประเภท/ระดับในแบบรายงานได้ — 0 = ปิด']
];

/* =========================================================================
 * 2) Web App entry
 * ========================================================================= */
function doGet() {
  return HtmlService.createTemplateFromFile('Index').evaluate()
    .setTitle(APP_NAME)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/* =========================================================================
 * API สำหรับหน้าเว็บบน GitHub Pages (หรือเว็บภายนอก)
 *   POST {fn, args} เป็น text/plain → ตอบ {ok, data | error} เป็น JSON
 *   เรียกได้เฉพาะฟังก์ชันในรายการนี้ (allowlist) เท่านั้น
 * ========================================================================= */
function apiFunctions_() {
  return {
    getBootstrap: getBootstrap, submitIncident: submitIncident, trackIncident: trackIncident, getDashboard: getDashboard,
    getPublicIncidents: getPublicIncidents, getPublicIncident: getPublicIncident,
    login: login, logout: logout, getIncidents: getIncidents, getIncident: getIncident, updateIncident: updateIncident,
    saveRCA: saveRCA, saveAction: saveAction, getActions: getActions, getRegister: getRegister, saveRisk: saveRisk,
    aiAnalyzeRCA: aiAnalyzeRCA, getReport: getReport, exportReportSheet: exportReportSheet,
    pushSubscribe: pushSubscribe, pushUnsubscribe: pushUnsubscribe, pushTest: pushTest, pushBroadcast: pushBroadcast,
    getUsers: getUsers, saveUser: saveUser, getAnalytics: getAnalytics, saveCensus: saveCensus,
    getComplaints: getComplaints, saveComplaint: saveComplaint,
    getLessons: getLessons, lessonView: lessonView, submitQuiz: submitQuiz, getLessonsAdmin: getLessonsAdmin, saveLesson: saveLesson, draftLessonFromIr: draftLessonFromIr,
    getRoundItems: getRoundItems, getRounds: getRounds, saveRound: saveRound,
    aiSuggestReport: aiSuggestReport, similarCases: similarCases, aiMonthlySummary: aiMonthlySummary
  };
}

function doPost(e) {
  let out;
  try {
    const req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    const fns = apiFunctions_();
    if (!req.fn || !Object.prototype.hasOwnProperty.call(fns, req.fn)) throw new Error('ไม่รู้จักคำสั่ง ' + req.fn);
    const args = Array.isArray(req.args) ? req.args : [];
    out = { ok: true, data: fns[req.fn].apply(null, args) };
  } catch (err) {
    out = { ok: false, error: String((err && err.message) || err) };
  }
  return ContentService.createTextOutput(JSON.stringify(out === undefined ? null : out)).setMimeType(ContentService.MimeType.JSON);
}

/**
 * ฟังก์ชันผู้ดูแล (setup, นำเข้า, ตั้งค่า key ฯลฯ) ต้องรันโดยเจ้าของระบบเท่านั้น
 * — จากเมนูในชีต ตัวแก้ไข Apps Script หรือ trigger ที่เจ้าของสร้าง
 * กันไม่ให้บุคคลภายนอกเรียกผ่านหน้าเว็บ
 */
function requireOwner_(e) {
  if (e && e.triggerUid) {
    const uid = String(e.triggerUid);
    if (ScriptApp.getProjectTriggers().some(t => t.getUniqueId() === uid)) return;
  }
  let a = '', f = '';
  try { a = Session.getActiveUser().getEmail(); f = Session.getEffectiveUser().getEmail(); } catch (x) { /* ignore */ }
  if (!a || a !== f) throw new Error('ฟังก์ชันนี้ใช้ได้เฉพาะเจ้าของระบบ จากเมนูในชีตหรือตัวแก้ไข Apps Script');
}

function onOpen() {
  SpreadsheetApp.getUi().createMenu('ระบบความเสี่ยง HA')
    .addItem('1) ติดตั้งระบบ (setup)', 'setup')
    .addItem('2) นำเข้าข้อมูลเดิมจากชีต data', 'migrateLegacy')
    .addItem('3) ตั้งค่าการแจ้งเตือนอัตโนมัติ', 'installTriggers')
    .addSeparator()
    .addItem('ประมวลผล KPI / สรุปรายเดือน', 'refreshReports')
    .addItem('เพิ่ม/รีเซ็ตรหัสผ่านผู้ใช้', 'uiSetPassword')
    .addItem('ส่งอีเมลสรุปงานค้างตอนนี้', 'dailyDigest')
    .addSeparator()
    .addItem('ตั้งค่า Claude API key (AI ช่วยวิเคราะห์ RCA)', 'uiSetApiKey')
    .addItem('ทดสอบการเชื่อมต่อ Claude', 'aiTest')
    .addSeparator()
    .addItem('ตั้งค่า Web Push (กุญแจ Firebase)', 'uiSetFcmKey')
    .addItem('ทดสอบ Web Push (ส่งถึง ADMIN ทุกเครื่อง)', 'pushTestAdmins')
    .addSeparator()
    .addItem('สำรองข้อมูลตอนนี้ (Google Drive)', 'backupNow')
    .addItem('ลบข้อมูลระบุตัวตนที่ครบระยะเก็บ (PDPA)', 'pdpaPurgeNow')
    .addToUi();
}

/* =========================================================================
 * 3) ติดตั้งระบบ
 * ========================================================================= */
function setup() {
  requireOwner_();
  const ss = ss_();
  Object.keys(SCHEMA).forEach(name => ensureSheet_(name, SCHEMA[name].map(c => c[1])));
  dirtyAll_();

  // Lists
  let sh = ss.getSheetByName(SH.LISTS);
  if (!sh) {
    sh = ss.insertSheet(SH.LISTS);
    const heads = Object.keys(DEFAULT_LISTS);
    const maxLen = Math.max.apply(null, heads.map(h => DEFAULT_LISTS[h].length));
    const grid = [heads];
    for (let i = 0; i < maxLen; i++) grid.push(heads.map(h => DEFAULT_LISTS[h][i] || ''));
    sh.getRange(1, 1, grid.length, heads.length).setValues(grid);
    styleHeader_(sh, heads.length);
  }
  // Settings
  sh = ss.getSheetByName(SH.SET);
  if (!sh) {
    sh = ss.insertSheet(SH.SET);
    sh.getRange(1, 1, 1, 3).setValues([['KEY', 'VALUE', 'คำอธิบาย']]);
    sh.getRange(2, 1, DEFAULT_SETTINGS.length, 3).setValues(DEFAULT_SETTINGS);
    styleHeader_(sh, 3);
    sh.setColumnWidth(3, 420);
  } else {
    // เพิ่มค่าตั้งใหม่ที่ยังไม่มี (กรณีอัปเดตโค้ดเวอร์ชันใหม่) โดยไม่แตะค่าที่ผู้ใช้แก้ไว้
    const have = {};
    if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues().forEach(r => have[String(r[0]).trim()] = 1);
    const missing = DEFAULT_SETTINGS.filter(r => !have[r[0]]);
    if (missing.length) sh.getRange(sh.getLastRow() + 1, 1, missing.length, 3).setValues(missing);
  }
  // คอลัมน์ข้อความล้วน (กันเลข HN หาย 0 นำหน้า / severity 1-5 ถูกแปลงเป็นตัวเลข)
  const inc = sheet_(SH.INC);
  ['hn', 'severity', 'incidentTime', 'irNo'].forEach(k => {
    inc.getRange(2, col_('Incidents', k), inc.getMaxRows() - 1, 1).setNumberFormat('@');
  });
  inc.getRange(2, col_('Incidents', 'createdAt'), inc.getMaxRows() - 1, 1).setNumberFormat('dd/MM/yyyy HH:mm');
  ['incidentDate', 'dueDate', 'closedAt'].forEach(k =>
    inc.getRange(2, col_('Incidents', k), inc.getMaxRows() - 1, 1).setNumberFormat('dd/MM/yyyy'));
  addStatusValidation_();
  if (!readAll_(SH.RITEM).length) DEFAULT_ROUND_ITEMS.forEach(x => append_(SH.RITEM, { group: x[0], item: x[1], active: true }));

  // ผู้ใช้ admin เริ่มต้น
  dirtyAll_();
  const users = readAll_(SH.USERS);
  if (!users.length) {
    const tmp = 'admin' + Math.floor(1000 + Math.random() * 9000);
    append_(SH.USERS, { username: 'admin', passwordHash: hash_(tmp), displayName: 'ผู้ดูแลระบบ',
      role: 'ADMIN', dept: 'คณะกรรมการความเสี่ยง', email: Session.getEffectiveUser().getEmail(), active: true });
    safeAlert_('ติดตั้งระบบเรียบร้อย\n\nผู้ใช้: admin\nรหัสผ่านชั่วคราว: ' + tmp +
      '\n\nกรุณาจดไว้ แล้วเปลี่ยนรหัสผ่านที่เมนู "เพิ่ม/รีเซ็ตรหัสผ่านผู้ใช้"');
  } else {
    safeAlert_('ตรวจสอบ/สร้างชีตเรียบร้อย');
  }
}

function ensureSheet_(name, headers) {
  const ss = ss_();
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.getRange(1, 1, 1, headers.length).setValues([headers]);
    styleHeader_(sh, headers.length);
  } else {
    // เติมหัวคอลัมน์ใหม่ที่เพิ่มในเวอร์ชันหลัง (ต่อท้ายขวาสุด)
    const cur = sh.getRange(1, 1, 1, headers.length).getValues()[0];
    let changed = false;
    headers.forEach((h, i) => { if (!cur[i]) { sh.getRange(1, i + 1).setValue(h); changed = true; } });
    if (changed) styleHeader_(sh, headers.length);
  }
  return sh;
}

function styleHeader_(sh, n) {
  sh.getRange(1, 1, 1, n).setFontWeight('bold').setBackground('#0b5d55').setFontColor('#ffffff').setWrap(true);
  sh.setFrozenRows(1);
}

function addStatusValidation_() {
  const inc = sheet_(SH.INC);
  const rule = SpreadsheetApp.newDataValidation().requireValueInList(STATUS, true).setAllowInvalid(false).build();
  inc.getRange(2, col_('Incidents', 'status'), inc.getMaxRows() - 1, 1).setDataValidation(rule);
}

/* =========================================================================
 * 4) API สาธารณะ (พนักงานทุกคน — ไม่ต้องล็อกอิน เพื่อส่งเสริมวัฒนธรรมการรายงานแบบไม่กล่าวโทษ)
 * ========================================================================= */
function getBootstrap() {
  const s = settings_();
  return cachedResult_('boot', [API_VERSION, aiReady_(s), pushReady_(s)], () => getBootstrapCore_(s));
}
function getBootstrapCore_(s) {
  return {
    appName: APP_NAME,
    hospital: s.HOSPITAL_NAME,
    lists: lists_(),
    severity: SEVERITY,
    status: STATUS,
    capaStatus: CAPA_STATUS,
    capaTypes: CAPA_TYPES,
    capaStrength: CAPA_STRENGTH,
    aiEnabled: aiReady_(s),
    retainYears: Number(s.RETAIN_PHI_YEARS) || 0,
    rootCategories: ROOT_CATEGORIES,
    rcaLevels: splitList_(s.RCA_LEVELS),
    sentinelLevels: splitList_(s.SENTINEL_LEVELS),
    years: yearsAvailable_(),
    publicRegister: String(s.PUBLIC_REGISTER).toUpperCase() !== 'FALSE',
    push: pushReady_(s),
    siteUrl: String(s.PUSH_SITE_URL || '').trim(),
    apiVersion: API_VERSION,
    staffCare: STAFF_CARE, cmpChannels: CMP_CHANNELS, cmpCategories: CMP_CATEGORIES, cmpStatus: CMP_STATUS
  };
}

/** บันทึกรายงานอุบัติการณ์ใหม่ */
function submitIncident(f) {
  const s = settings_();
  // ตรวจสอบข้อมูลจำเป็น
  const req = { incidentDate: 'วันที่เกิดเหตุ', reportDept: 'แผนกที่รายงาน', description: 'รายละเอียดเหตุการณ์',
    riskCategory: 'ประเภทความเสี่ยง', severity: 'ระดับความรุนแรง' };
  Object.keys(req).forEach(k => { if (!f[k] || String(f[k]).trim() === '') throw new Error('กรุณากรอก: ' + req[k]); });
  const sev = String(f.severity).trim().toUpperCase();
  if (!sevGroup_(sev)) throw new Error('ระดับความรุนแรงไม่ถูกต้อง');
  const incDate = parseDate_(f.incidentDate);
  if (!incDate) throw new Error('วันที่เกิดเหตุไม่ถูกต้อง');
  if (incDate.getTime() > Date.now() + 86400000) throw new Error('วันที่เกิดเหตุต้องไม่เป็นวันในอนาคต');

  // รายงานจากคิวออฟไลน์อาจถูกส่งซ้ำ (ส่งถึงแล้วแต่สัญญาณหลุดก่อนได้คำตอบ) → ใช้ clientId กันซ้ำ
  const cid = /^[\w-]{8,40}$/.test(String(f.clientId || '')) ? 'cid_' + f.clientId : '';
  const cache = CacheService.getScriptCache();
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  let saved = null, out = null;
  try {
    if (cid) { const prev = cache.get(cid); if (prev) return Object.assign(JSON.parse(prev), { duplicate: true }); }
    const irNo = nextIrNo_();
    const now = new Date();
    const rec = {
      irNo: irNo,
      createdAt: now,
      incidentDate: incDate,
      incidentTime: clean_(f.incidentTime),
      shift: clean_(f.shift),
      reportDept: clean_(f.reportDept),
      reporterName: f.anonymous ? '(ไม่ประสงค์ออกนาม)' : clean_(f.reporterName),
      location: clean_(f.location),
      patientType: clean_(f.patientType),
      hn: clean_(f.hn),
      description: clean_(f.description),
      immediateAction: clean_(f.immediateAction),
      respDepts: joinList_(f.respDepts),
      eventTypes: joinList_(f.eventTypes),
      riskCategory: clean_(f.riskCategory),
      severity: sev,
      safetyGoal: clean_(f.safetyGoal) || suggestSafetyGoal_(joinList_(f.eventTypes)),
      status: 'ใหม่',
      reviewer: '', reviewNote: '', closedAt: '',
      updatedAt: now,
      source: 'Web'
    };
    derive_(rec, s);
    append_(SH.INC, rec);
    log_('public', 'SUBMIT', irNo, rec.riskCategory + ' / ' + sev);
    try { notifyNewIncident_(rec, s); } catch (e) { log_('system', 'MAIL_ERROR', irNo, e.message); }
    saved = rec;
    out = { irNo: irNo, rcaRequired: rec.rcaRequired === 'ใช่', isSentinel: rec.isSentinel === 'ใช่',
      harmClass: rec.harmClass };
    if (cid) cache.put(cid, JSON.stringify(out), 21600);
    if (f.queuedAt) log_('public', 'SUBMIT_OFFLINE', irNo, 'บันทึกในเครื่องเมื่อ ' + clean_(f.queuedAt).slice(0, 25));
  } finally {
    lock.releaseLock();
  }
  // ส่ง Web Push หลังปลดล็อก เพื่อไม่ให้ผู้รายงานคนถัดไปต้องรอ
  try { pushNewIncident_(saved, s); } catch (e) { log_('system', 'PUSH_ERROR', saved.irNo, e.message); }
  try { repeatSignalOnSubmit_(saved, s); } catch (e) { log_('system', 'REPEAT_ERROR', saved.irNo, e.message); }
  return out;
}

/** ติดตามสถานะรายงาน (แสดงเฉพาะข้อมูลที่ไม่ระบุตัวตนผู้ป่วย) */
function trackIncident(irNo) { return cachedResult_('track', [normIr_(irNo)], () => trackIncidentCore_(irNo)); }
function trackIncidentCore_(irNo) {
  const key = normIr_(irNo);
  const r = readAll_(SH.INC).find(x => normIr_(x.irNo) === key);
  if (!r) return null;
  const acts = readAll_(SH.CAPA).filter(a => normIr_(a.irNo) === key);
  return {
    irNo: r.irNo, incidentDate: fmtD_(r.incidentDate), createdAt: fmtDT_(r.createdAt),
    riskCategory: r.riskCategory, severity: String(r.severity), status: r.status,
    respDepts: r.respDepts, dueDate: fmtD_(r.dueDate), closedAt: fmtD_(r.closedAt),
    actionsTotal: acts.length, actionsDone: acts.filter(a => a.status === 'เสร็จสิ้น').length,
    // แจ้งผลกลับถึงผู้รายงาน — ผ่านการลบข้อมูลระบุตัวตนก่อนเสมอ (หน้านี้ไม่ต้องเข้าสู่ระบบ)
    feedback: deidentify_(r.feedback).slice(0, 1000),
    actions: acts.filter(a => a.status !== 'ยกเลิก').map(a => ({
      action: deidentify_(a.action).slice(0, 200), status: a.status, strength: String(a.strength || '').split(' ')[0],
      dueDate: fmtD_(a.dueDate), completedAt: fmtD_(a.completedAt) })),
    rcaDone: !!rcaDoneSet_()[key],
    lessons: r.status === 'ปิดเรื่อง' ? deidentify_((readAll_(SH.RCA).find(x => normIr_(x.irNo) === key) || {}).lessons).slice(0, 800) : ''
  };
}

/** Dashboard แบบสรุปตัวเลข (ไม่มีรายละเอียดเหตุการณ์/ข้อมูลผู้ป่วย) */
function getDashboard(yearBE) { return cachedResult_('dash', [String(yearBE || '')], () => getDashboardCore_(yearBE)); }
function getDashboardCore_(yearBE) {
  const s = settings_();
  const all = readAll_(SH.INC);
  const years = yearsAvailable_(all);
  const year = Number(yearBE) || years[years.length - 1] || (new Date().getFullYear() + 543);
  const rows = all.filter(r => yearOf_(r) === year);
  const rcaSet = rcaDoneSet_();
  const capa = readAll_(SH.CAPA);

  const months = () => new Array(12).fill(0);
  const out = {
    year: year, years: years, total: rows.length,
    monthlyGroup: { 'คลินิก': months(), 'ทั่วไป': months() },
    monthlyHarm: { 'Near miss': months(), 'Miss': months() },
    bySeverity: {}, byCategory: {}, byEventType: {}, byRespDept: {}, byReportDept: {}, bySafetyGoal: {},
    byStatus: {}, overdue: 0, open: 0
  };
  SEVERITY.clinical.concat(SEVERITY.general).forEach(x => out.bySeverity[x.code] = 0);
  const today = startOfDay_(new Date());
  rows.forEach(r => {
    const m = monthOf_(r);
    const g = r.riskGroup || (sevGroup_(r.severity) === 'clinical' ? 'คลินิก' : 'ทั่วไป');
    if (out.monthlyGroup[g]) out.monthlyGroup[g][m]++;
    if (sevGroup_(r.severity)) out.monthlyHarm[isNoHarm_(r.severity, s) ? 'Near miss' : 'Miss'][m]++;
    const sv = String(r.severity).toUpperCase();
    if (sv in out.bySeverity) out.bySeverity[sv]++;
    inc_(out.byCategory, r.riskCategory || 'ไม่ระบุ');
    splitList_(r.eventTypes).forEach(t => inc_(out.byEventType, t));
    splitList_(r.respDepts).forEach(t => inc_(out.byRespDept, t));
    inc_(out.byReportDept, r.reportDept || 'ไม่ระบุ');
    if (r.safetyGoal) inc_(out.bySafetyGoal, r.safetyGoal);
    inc_(out.byStatus, r.status || 'ใหม่');
    if (r.status !== 'ปิดเรื่อง') {
      out.open++;
      if (r.dueDate instanceof Date && r.dueDate < today) out.overdue++;
    }
  });
  out.kpis = computeKpis_(all, year, rcaSet, capa, s);
  out.heatmap = registerHeatmap_();
  return out;
}

/* =========================================================================
 * 5) การยืนยันตัวตน (ทีมความเสี่ยง / หัวหน้าแผนก)
 * ========================================================================= */
function login(username, password) {
  const u = readAll_(SH.USERS).find(x => String(x.username).trim().toLowerCase() === String(username).trim().toLowerCase());
  if (!u || String(u.active).toUpperCase() === 'FALSE' || u.passwordHash !== hash_(password)) {
    Utilities.sleep(800);
    throw new Error('ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง');
  }
  const token = Utilities.getUuid();
  const user = { username: u.username, displayName: u.displayName || u.username, role: String(u.role).toUpperCase(), dept: joinList_(u.dept), iat: Date.now() };
  CacheService.getScriptCache().put('tok_' + token, JSON.stringify(user), 21600);
  log_(u.username, 'LOGIN', '', '');
  return { token: token, user: user };
}

function logout(token) { CacheService.getScriptCache().remove('tok_' + token); return true; }

function auth_(token, roles) {
  const raw = token && CacheService.getScriptCache().get('tok_' + token);
  if (!raw) throw new Error('SESSION_EXPIRED');
  const user = JSON.parse(raw);
  // ผู้ดูแลแก้สิทธิ์/รหัสผ่านของผู้ใช้นี้หลังเข้าสู่ระบบ → ต้องเข้าสู่ระบบใหม่
  const rev = Number(CacheService.getScriptCache().get('urev_' + String(user.username).toLowerCase()) || 0);
  if (rev && (!user.iat || rev > user.iat)) throw new Error('SESSION_EXPIRED');
  if (roles && roles.indexOf(user.role) < 0) throw new Error('ไม่มีสิทธิ์ใช้งานส่วนนี้');
  return user;
}

function canSee_(user, r) {
  if (user.role === 'ADMIN' || user.role === 'RM') return true;
  return inDepts_(user, r.reportDept) || anyDept_(user, r.respDepts);
}
/** หัวหน้า 1 คนดูแลได้หลายแผนก — ช่องแผนกในชีต Users คั่นด้วย , */
function deptsOf_(u) { return splitList_(u && u.dept); }
function inDepts_(u, d) { return deptsOf_(u).indexOf(String(d || '').trim()) >= 0; }
function anyDept_(u, list) { const ds = deptsOf_(u); return splitList_(list).some(d => ds.indexOf(d) >= 0); }

/* =========================================================================
 * 6) API ทีมความเสี่ยง
 * ========================================================================= */
function getIncidents(token, filter) {
  const user = auth_(token);
  return cachedResult_('irs', [user.role, user.dept, filter || {}], () => getIncidentsCore_(user, filter));
}
function getIncidentsCore_(user, filter) {
  filter = filter || {};
  const today = startOfDay_(new Date());
  const rcaSet = rcaDoneSet_();
  let rows = readAll_(SH.INC).filter(r => canSee_(user, r));
  if (filter.year) rows = rows.filter(r => yearOf_(r) === Number(filter.year));
  if (filter.status === 'OPEN') rows = rows.filter(r => r.status !== 'ปิดเรื่อง');
  else if (filter.status) rows = rows.filter(r => r.status === filter.status);
  if (filter.group) rows = rows.filter(r => r.riskGroup === filter.group);
  if (filter.dept) rows = rows.filter(r => r.reportDept === filter.dept || splitList_(r.respDepts).indexOf(filter.dept) >= 0);
  if (filter.flag === 'RCA') rows = rows.filter(r => r.rcaRequired === 'ใช่' && !rcaSet[normIr_(r.irNo)] && r.status !== 'ปิดเรื่อง');
  if (filter.flag === 'OVERDUE') rows = rows.filter(r => r.status !== 'ปิดเรื่อง' && r.dueDate instanceof Date && r.dueDate < today);
  if (filter.q) {
    const q = String(filter.q).toLowerCase();
    rows = rows.filter(r => [r.irNo, r.description, r.hn, r.riskCategory, r.eventTypes].join(' ').toLowerCase().indexOf(q) >= 0);
  }
  rows.sort((a, b) => irNum_(b.irNo) - irNum_(a.irNo));
  const limit = Number(filter.limit) || 300;
  return {
    total: rows.length,
    rows: rows.slice(0, limit).map(r => ({
      irNo: r.irNo, incidentDate: fmtD_(r.incidentDate), reportDept: r.reportDept, respDepts: r.respDepts,
      riskCategory: r.riskCategory, severity: String(r.severity), status: r.status,
      summary: String(r.description).slice(0, 140), rcaRequired: r.rcaRequired, isSentinel: r.isSentinel,
      rcaDone: !!rcaSet[normIr_(r.irNo)], dueDate: fmtD_(r.dueDate), rcaMeeting: fmtD_(r.rcaMeeting),
      rcaLeft: (r.rcaRequired === 'ใช่' && !rcaSet[normIr_(r.irNo)] && r.status !== 'ปิดเรื่อง' && r.dueDate instanceof Date)
        ? Math.round((startOfDay_(r.dueDate) - today) / 86400000) : null,
      overdue: r.status !== 'ปิดเรื่อง' && r.dueDate instanceof Date && r.dueDate < today
    }))
  };
}

function getIncident(token, irNo) {
  const user = auth_(token);
  const key = normIr_(irNo);
  const r = readAll_(SH.INC).find(x => normIr_(x.irNo) === key);
  if (!r) throw new Error('ไม่พบ IR ' + irNo);
  if (!canSee_(user, r)) throw new Error('ไม่มีสิทธิ์ดูรายงานนี้');
  const rca = readAll_(SH.RCA).find(x => normIr_(x.irNo) === key) || null;
  const acts = readAll_(SH.CAPA).filter(a => normIr_(a.irNo) === key);
  return { incident: ser_(r), rca: rca ? ser_(rca) : null, actions: acts.map(ser_) };
}

/** ทีมความเสี่ยงทบทวน/จัดระดับใหม่/มอบหมาย/เปลี่ยนสถานะ */
function updateIncident(token, irNo, patch) {
  const user = auth_(token, ['ADMIN', 'RM', 'DEPT']);
  const s = settings_();
  let changed = null, result = null, newMeet = null;
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const key = normIr_(irNo);
    const r = readAll_(SH.INC).find(x => normIr_(x.irNo) === key);
    if (!r) throw new Error('ไม่พบ IR ' + irNo);
    if (!canSee_(user, r)) throw new Error('ไม่มีสิทธิ์แก้ไขรายงานนี้');
    // หัวหน้าแผนกแก้ได้เฉพาะสถานะ/ความเห็น ; ทีม RM แก้การจัดระดับได้
    const allowed = (user.role === 'DEPT')
      ? ['status', 'reviewNote', 'rcaMeeting', 'feedback', 'staffCare']
      : ['status', 'reviewNote', 'rcaMeeting', 'feedback', 'staffCare', 'riskCategory', 'severity', 'eventTypes', 'respDepts', 'safetyGoal', 'dueDate', 'patientType', 'hn'];
    const before = {};
    const oldStatus = r.status, oldMeet = r.rcaMeeting instanceof Date ? r.rcaMeeting.getTime() : 0;
    allowed.forEach(k => {
      if (patch[k] === undefined) return;
      before[k] = r[k];
      if (k === 'dueDate' || k === 'rcaMeeting') r[k] = parseDate_(patch[k]) || '';
      else if (k === 'staffCare') r[k] = staffCareJson_(patch[k], user);
      else if (k === 'eventTypes' || k === 'respDepts') r[k] = joinList_(patch[k]);
      else r[k] = clean_(patch[k]);
    });
    if (patch.severity !== undefined) {
      r.severity = String(patch.severity).toUpperCase();
      if (!sevGroup_(r.severity)) throw new Error('ระดับความรุนแรงไม่ถูกต้อง');
    }
    if (STATUS.indexOf(r.status) < 0) throw new Error('สถานะไม่ถูกต้อง');
    if (r.status === 'ปิดเรื่อง') {
      if (r.rcaRequired === 'ใช่' && !rcaDoneSet_()[key]) throw new Error('ต้องบันทึก RCA ก่อนปิดเรื่อง (ระดับความรุนแรงนี้ต้องทำ RCA)');
      if (!r.closedAt) r.closedAt = new Date();
    } else r.closedAt = '';
    if (r.status !== 'ใหม่' && !r.reviewer) r.reviewer = user.displayName;
    derive_(r, s);
    r.updatedAt = new Date();
    writeRow_(SH.INC, r._row, r);
    log_(user.username, 'UPDATE_IR', r.irNo, JSON.stringify(before).slice(0, 400));
    changed = oldStatus !== r.status ? { r: r, oldStatus: oldStatus } : null;
    newMeet = r.rcaMeeting instanceof Date && r.rcaMeeting.getTime() !== oldMeet ? r : null;
    result = ser_(r);
  } finally { lock.releaseLock(); }
  if (changed) { try { pushStatusChange_(changed.r, changed.oldStatus, user, s); } catch (e) { log_('system', 'PUSH_ERROR', changed.r.irNo, e.message); } }
  if (newMeet) { try { notifyRcaMeeting_(newMeet, user, s); } catch (e) { log_('system', 'PUSH_ERROR', newMeet.irNo, e.message); } }
  return result;
}

function saveRCA(token, d) {
  const user = auth_(token, ['ADMIN', 'RM', 'DEPT']);
  const key = normIr_(d.irNo);
  const inc = readAll_(SH.INC).find(x => normIr_(x.irNo) === key);
  if (!inc) throw new Error('ไม่พบ IR ' + d.irNo);
  if (!canSee_(user, inc)) throw new Error('ไม่มีสิทธิ์');
  if (!clean_(d.rootCauses)) throw new Error('กรุณาระบุสาเหตุราก');
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const existing = readAll_(SH.RCA).find(x => normIr_(x.irNo) === key);
    const rec = {
      irNo: inc.irNo, rcaDate: parseDate_(d.rcaDate) || new Date(), team: clean_(d.team), timeline: clean_(d.timeline),
      rootCategories: joinList_(d.rootCategories), rootCauses: clean_(d.rootCauses), fiveWhys: clean_(d.fiveWhys),
      contributing: clean_(d.contributing), lessons: clean_(d.lessons), createdBy: user.displayName, updatedAt: new Date(),
      aiAssisted: clean_(d.aiAssisted) || (existing ? existing.aiAssisted : '')
    };
    if (existing) writeRow_(SH.RCA, existing._row, rec); else append_(SH.RCA, rec);
    if (inc.status === 'ใหม่' || inc.status === 'รับเรื่องแล้ว' || inc.status === 'กำลังวิเคราะห์ (RCA)') {
      inc.status = 'ดำเนินการแก้ไข'; inc.updatedAt = new Date();
      if (!inc.reviewer) inc.reviewer = user.displayName;
      writeRow_(SH.INC, inc._row, inc);
    }
    log_(user.username, existing ? 'UPDATE_RCA' : 'CREATE_RCA', inc.irNo, '');
    return ser_(rec);
  } finally { lock.releaseLock(); }
}

function saveAction(token, d) {
  const user = auth_(token, ['ADMIN', 'RM', 'DEPT']);
  if (d.irNo) {
    const inc = readAll_(SH.INC).find(x => normIr_(x.irNo) === normIr_(d.irNo));
    if (!inc) throw new Error('ไม่พบ IR ' + d.irNo);
    if (!canSee_(user, inc)) throw new Error('ไม่มีสิทธิ์');
  }
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const all = readAll_(SH.CAPA);
    let rec = d.actionId ? all.find(a => a.actionId === d.actionId) : null;
    const isNew = !rec;
    if (isNew) {
      const n = all.reduce((m, a) => Math.max(m, Number(String(a.actionId).replace(/\D/g, '')) || 0), 0) + 1;
      rec = { actionId: 'CA-' + ('0000' + n).slice(-4), createdAt: new Date() };
    }
    ['irNo', 'riskId', 'action', 'actionType', 'strength', 'ownerDept', 'ownerName', 'evidence', 'effectiveness', 'source']
      .forEach(k => { if (d[k] !== undefined) rec[k] = clean_(d[k]); });
    if (!clean_(rec.action)) throw new Error('กรุณาระบุมาตรการ');
    if (user.role === 'DEPT' && !isNew && !inDepts_(user, rec.ownerDept)) throw new Error('ไม่มีสิทธิ์แก้ไขมาตรการของแผนกอื่น');
    if (d.dueDate !== undefined) rec.dueDate = parseDate_(d.dueDate) || '';
    rec.status = CAPA_STATUS.indexOf(d.status) >= 0 ? d.status : (rec.status || 'รอดำเนินการ');
    rec.completedAt = rec.status === 'เสร็จสิ้น' ? (rec.completedAt instanceof Date ? rec.completedAt : new Date()) : '';
    rec.updatedAt = new Date();
    if (isNew) append_(SH.CAPA, rec); else writeRow_(SH.CAPA, rec._row, rec);
    log_(user.username, isNew ? 'CREATE_CAPA' : 'UPDATE_CAPA', rec.actionId, rec.irNo || rec.riskId || '');
    return ser_(rec);
  } finally { lock.releaseLock(); }
}

function getActions(token, filter) {
  const user = auth_(token);
  filter = filter || {};
  const today = startOfDay_(new Date());
  let rows = readAll_(SH.CAPA);
  if (user.role === 'DEPT') rows = rows.filter(a => inDepts_(user, a.ownerDept));
  if (filter.open) rows = rows.filter(a => a.status !== 'เสร็จสิ้น' && a.status !== 'ยกเลิก');
  const evalDays = Number(settings_().EFFECT_REVIEW_DAYS) || 60;
  return rows.map(a => Object.assign(ser_(a), {
    overdue: a.status !== 'เสร็จสิ้น' && a.status !== 'ยกเลิก' && a.dueDate instanceof Date && a.dueDate < today,
    needEval: needEval_(a, today, evalDays)
  })).reverse();
}

/* ---------- Risk Register (Risk Profile) ---------- */
function getRegister(token) {
  const user = auth_(token);
  const inc = readAll_(SH.INC);
  const yearAgo = new Date(startOfDay_(new Date()).getTime() - 365 * 86400000);
  return readAll_(SH.REG)
    .filter(r => user.role !== 'DEPT' || inDepts_(user, r.dept))
    .map(r => {
      const o = ser_(r);
      // นับ IR ที่ตรงกับความเสี่ยงนี้: แผนกเดียวกัน + ประเภทเหตุการณ์ที่ระบุไว้ (ถ้าไม่ระบุ ใช้ประเภทความเสี่ยงแทน)
      const ets = splitList_(r.eventTypes);
      const linked = inc.filter(i => (i.reportDept === r.dept || splitList_(i.respDepts).indexOf(r.dept) >= 0) &&
        (ets.length ? splitList_(i.eventTypes).some(t => ets.indexOf(t) >= 0) : String(i.riskCategory) === String(r.category)));
      o.linkBy = ets.length ? 'eventTypes' : 'category';
      o.linkedIr = linked.length;
      o.ir12 = linked.filter(i => i.incidentDate instanceof Date && i.incidentDate >= yearAgo).length;
      o.suggestL = likelihoodFromCount_(o.ir12);
      return o;
    });
}

function saveRisk(token, d) {
  const user = auth_(token, ['ADMIN', 'RM', 'DEPT']);
  if (!clean_(d.riskName)) throw new Error('กรุณาระบุชื่อความเสี่ยง');
  const L = Number(d.likelihood), I = Number(d.impact);
  if (!(L >= 1 && L <= 5 && I >= 1 && I <= 5)) throw new Error('โอกาสเกิดและผลกระทบต้องเป็น 1-5');
  if (user.role === 'DEPT' && !inDepts_(user, d.dept)) d.dept = deptsOf_(user)[0] || '';
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const all = readAll_(SH.REG);
    let rec = d.riskId ? all.find(r => r.riskId === d.riskId) : null;
    if (rec && user.role === 'DEPT' && !inDepts_(user, rec.dept)) throw new Error('ไม่มีสิทธิ์');
    const isNew = !rec;
    if (isNew) {
      const n = all.reduce((m, r) => Math.max(m, Number(String(r.riskId).replace(/\D/g, '')) || 0), 0) + 1;
      rec = { riskId: 'RR-' + ('000' + n).slice(-3), createdAt: new Date() };
    }
    ['dept', 'riskName', 'category', 'cause', 'controls', 'prevention', 'owner', 'status']
      .forEach(k => { if (d[k] !== undefined) rec[k] = clean_(d[k]); });
    if (d.eventTypes !== undefined) rec.eventTypes = joinList_(d.eventTypes);
    rec.likelihood = L; rec.impact = I; rec.score = L * I; rec.level = riskLevel_(L * I);
    rec.reviewDate = parseDate_(d.reviewDate) || '';
    rec.status = rec.status || 'ใช้งาน';
    rec.updatedAt = new Date();
    if (isNew) append_(SH.REG, rec); else writeRow_(SH.REG, rec._row, rec);
    log_(user.username, isNew ? 'CREATE_RISK' : 'UPDATE_RISK', rec.riskId, rec.riskName);
    return ser_(rec);
  } finally { lock.releaseLock(); }
}

function riskLevel_(score) {
  if (score >= 15) return 'สูงมาก';
  if (score >= 10) return 'สูง';
  if (score >= 5) return 'ปานกลาง';
  return 'ต่ำ';
}

function registerHeatmap_() {
  const grid = [0, 1, 2, 3, 4].map(() => [0, 0, 0, 0, 0]); // [impact-1][likelihood-1]
  readAll_(SH.REG).forEach(r => {
    const L = Number(r.likelihood), I = Number(r.impact);
    if (r.status !== 'ยกเลิก' && L >= 1 && L <= 5 && I >= 1 && I <= 5) grid[I - 1][L - 1]++;
  });
  return grid;
}

/* =========================================================================
 * 7) ตัวชี้วัด (KPI) ตามแบบฟอร์มตัวชี้วัดเดิมของโรงพยาบาล + ตัวชี้วัดกระบวนการเพิ่มเติม
 * ========================================================================= */
function computeKpis_(all, year, rcaSet, capa, s) {
  const cur = all.filter(r => yearOf_(r) === year);
  const prev = all.filter(r => yearOf_(r) === year - 1);
  const pct = (a, b) => b ? Math.round(a * 10000 / b) / 100 : null;
  const noHarm = r => isNoHarm_(r.severity, s);
  const clin = cur.filter(r => sevGroup_(r.severity) === 'clinical');
  const gen = cur.filter(r => sevGroup_(r.severity) === 'general');
  const specific = clin.filter(r => /^1\.2/.test(String(r.riskCategory)));
  const common = clin.filter(r => !/^1\.2/.test(String(r.riskCategory)));
  const inLv = (r, lv) => lv.indexOf(String(r.severity).toUpperCase()) >= 0;
  const severeClin = cur.filter(r => inLv(r, ['E', 'F', 'G', 'H', 'I']));
  const severeGen = cur.filter(r => inLv(r, ['3', '4', '5']));
  const gi = cur.filter(r => inLv(r, ['G', 'H', 'I'])).length;
  const giPrev = prev.filter(r => inLv(r, ['G', 'H', 'I'])).length;
  const g345 = severeGen.length;
  const g345Prev = prev.filter(r => inLv(r, ['3', '4', '5'])).length;
  const rcaOf = arr => arr.filter(r => rcaSet[normIr_(r.irNo)]).length;
  const growth = prev.length ? Math.round((cur.length - prev.length) * 10000 / prev.length) / 100 : null;
  const tGrowth = Number(s.TARGET_REPORT_GROWTH) || 10;
  const tRca = Number(s.TARGET_RCA_PCT) || 90;
  const tDec = Number(s.TARGET_SEVERE_DECREASE) || 10;

  // ความทันเวลาของการรายงานระดับรุนแรง (ภายใน 24 ชม. นับจากวันที่เกิดเหตุ)
  const severeAll = severeClin.concat(severeGen).filter(r => r.createdAt instanceof Date && r.incidentDate instanceof Date);
  const timely = severeAll.filter(r => (startOfDay_(r.createdAt) - startOfDay_(r.incidentDate)) / 86400000 <= 1).length;
  // CAPA เสร็จตามกำหนด
  const capaYear = capa.filter(a => a.dueDate instanceof Date && (a.dueDate.getFullYear() + 543) === year && a.status !== 'ยกเลิก');
  const capaOnTime = capaYear.filter(a => a.status === 'เสร็จสิ้น' && a.completedAt instanceof Date &&
    startOfDay_(a.completedAt) <= startOfDay_(a.dueDate)).length;
  // ระยะเวลาเฉลี่ยรายงาน (วัน)
  const lags = cur.filter(r => r.createdAt instanceof Date && r.incidentDate instanceof Date)
    .map(r => Math.max(0, (startOfDay_(r.createdAt) - startOfDay_(r.incidentDate)) / 86400000));
  const avgLag = lags.length ? Math.round(lags.reduce((a, b) => a + b, 0) * 10 / lags.length) / 10 : null;

  const nm = a => a.filter(noHarm).length;
  return [
    { no: 1, name: 'จำนวนรายงานความเสี่ยงและอุบัติการณ์เพิ่มขึ้น', target: 'เพิ่มขึ้น ' + tGrowth + '%',
      value: cur.length, detail: prev.length ? ('ปีก่อน ' + prev.length + ' → ' + (growth >= 0 ? '+' : '') + growth + '%') : 'ไม่มีข้อมูลปีก่อน',
      pass: growth === null ? null : growth >= tGrowth },
    { no: 2, name: 'สัดส่วนรายงาน Near miss > Miss (ทั้งหมด)', target: 'Near miss > Miss',
      value: pct(nm(cur), cur.length), unit: '%', detail: nm(cur) + ' : ' + (cur.length - nm(cur)),
      pass: cur.length ? nm(cur) > cur.length - nm(cur) : null },
    { no: 3, name: 'จำนวนอุบัติการณ์ความเสี่ยงระดับ G, H, I', target: 'ลดลง ' + tDec + '%',
      value: gi, detail: 'ปีก่อน ' + giPrev, pass: giPrev ? gi <= giPrev * (1 - tDec / 100) : gi === 0 },
    { no: 4, name: 'ความเสี่ยงทั่วไป (General Risk): Near miss > Miss', target: 'Near miss > Miss',
      value: pct(nm(gen), gen.length), unit: '%', detail: 'ทั้งหมด ' + gen.length + ' | ' + nm(gen) + ' : ' + (gen.length - nm(gen)),
      pass: gen.length ? nm(gen) > gen.length - nm(gen) : null },
    { no: 5, name: 'จำนวนอุบัติการณ์ความเสี่ยงทั่วไประดับ 3, 4, 5', target: 'ลดลง ' + tDec + '%',
      value: g345, detail: 'ปีก่อน ' + g345Prev, pass: g345Prev ? g345 <= g345Prev * (1 - tDec / 100) : g345 === 0 },
    { no: 6, name: 'ความเสี่ยงทางคลินิกทั่วไป (Common Clinical Risk): Near miss > Miss', target: 'Near miss > Miss',
      value: pct(nm(common), common.length), unit: '%', detail: 'ทั้งหมด ' + common.length + ' | ' + nm(common) + ' : ' + (common.length - nm(common)),
      pass: common.length ? nm(common) > common.length - nm(common) : null },
    { no: 7, name: 'ความเสี่ยงทางคลินิกเฉพาะโรค (Specific Clinical Risk): Near miss > Miss', target: 'Near miss > Miss',
      value: pct(nm(specific), specific.length), unit: '%', detail: 'ทั้งหมด ' + specific.length + ' | ' + nm(specific) + ' : ' + (specific.length - nm(specific)),
      pass: specific.length ? nm(specific) > specific.length - nm(specific) : null },
    { no: 8, name: 'ร้อยละของอุบัติการณ์ระดับ E–I ที่ได้ทำ RCA', target: '≥ ' + tRca + '%',
      value: pct(rcaOf(severeClin), severeClin.length), unit: '%', detail: rcaOf(severeClin) + ' / ' + severeClin.length,
      pass: severeClin.length ? pct(rcaOf(severeClin), severeClin.length) >= tRca : null },
    { no: 9, name: 'ร้อยละของอุบัติการณ์ระดับ 3–5 ที่ได้ทำ RCA', target: '≥ ' + tRca + '%',
      value: pct(rcaOf(severeGen), severeGen.length), unit: '%', detail: rcaOf(severeGen) + ' / ' + severeGen.length,
      pass: severeGen.length ? pct(rcaOf(severeGen), severeGen.length) >= tRca : null },
    { no: 10, name: 'ร้อยละการรายงานอุบัติการณ์ระดับรุนแรงภายใน 24 ชม.', target: '≥ 90%',
      value: pct(timely, severeAll.length), unit: '%', detail: timely + ' / ' + severeAll.length,
      pass: severeAll.length ? pct(timely, severeAll.length) >= 90 : null },
    { no: 11, name: 'ร้อยละมาตรการแก้ไข/ป้องกัน (CAPA) เสร็จตามกำหนด', target: '≥ 80%',
      value: pct(capaOnTime, capaYear.length), unit: '%', detail: capaOnTime + ' / ' + capaYear.length,
      pass: capaYear.length ? pct(capaOnTime, capaYear.length) >= 80 : null },
    { no: 12, name: 'ระยะเวลาเฉลี่ยตั้งแต่เกิดเหตุถึงรายงาน (วัน)', target: '≤ 1 วัน',
      value: avgLag, unit: 'วัน', detail: 'จาก ' + lags.length + ' รายงาน', pass: avgLag === null ? null : avgLag <= 1 }
  ];
}

/** เขียนชีต KPI (ทุกปี) และ Monthly (ปีล่าสุด) — เรียกจากเมนูหรือ trigger */
function refreshReports(e) {
  requireOwner_(e);
  refreshReports_();
}
function refreshReports_() {
  const s = settings_();
  const all = readAll_(SH.INC);
  const years = yearsAvailable_(all);
  const rcaSet = rcaDoneSet_();
  const capa = readAll_(SH.CAPA);
  const ss = ss_();

  // KPI sheet
  let sh = ss.getSheetByName(SH.KPI) || ss.insertSheet(SH.KPI);
  sh.clear();
  const head = ['ข้อ', 'ตัวชี้วัด', 'เป้าหมาย'].concat(years.map(y => 'ปี ' + y));
  const perYear = years.map(y => computeKpis_(all, y, rcaSet, capa, s));
  const grid = [head];
  (perYear[0] || []).forEach((k, i) => {
    grid.push([k.no, k.name, k.target].concat(perYear.map(p => {
      const x = p[i]; if (x.value === null) return '-';
      return (x.unit === '%' ? x.value + '%' : x.value) + (x.detail ? '  (' + x.detail + ')' : '');
    })));
  });
  sh.getRange(1, 1, grid.length, head.length).setValues(grid);
  styleHeader_(sh, head.length);
  sh.setColumnWidth(2, 420);
  sh.getRange(1, 1, grid.length, head.length).setWrap(true).setVerticalAlignment('middle');
  sh.getRange(grid.length + 2, 1).setValue('ปรับปรุงล่าสุด: ' + fmtDT_(new Date()));

  // Monthly sheet (ปีล่าสุด) รูปแบบเดียวกับชีต "คำนวนใหม่" เดิม
  const year = years[years.length - 1];
  sh = ss.getSheetByName(SH.MONTHLY) || ss.insertSheet(SH.MONTHLY);
  sh.clear();
  if (!year) return;
  const rows = all.filter(r => yearOf_(r) === year);
  const mNames = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  const out = [['จำนวนอุบัติการณ์ปี ' + year].concat(new Array(13).fill(''))];
  const block = (title, keys, fn) => {
    out.push([title].concat(mNames).concat(['รวม']));
    keys.forEach(k => {
      const arr = new Array(12).fill(0);
      rows.forEach(r => { if (fn(r, k)) arr[monthOf_(r)]++; });
      out.push([k].concat(arr).concat([arr.reduce((a, b) => a + b, 0)]));
    });
    out.push(new Array(14).fill(''));
  };
  block('ประเภทความเสี่ยง/เดือน', lists_()['ประเภทความเสี่ยง'], (r, k) => r.riskCategory === k);
  block('ระดับความรุนแรง/เดือน', SEVERITY.clinical.concat(SEVERITY.general).map(x => x.label),
    (r, k) => String(r.severity).toUpperCase() === k.split(' ')[0]);
  block('ประเภทเหตุการณ์/เดือน', lists_()['ประเภทเหตุการณ์'], (r, k) => splitList_(r.eventTypes).indexOf(k) >= 0);
  block('แผนกที่ต้องแก้ไข/เดือน', lists_()['แผนก'], (r, k) => splitList_(r.respDepts).indexOf(k) >= 0);
  const tot = new Array(12).fill(0); rows.forEach(r => tot[monthOf_(r)]++);
  out.push(['รวมทั้งหมด'].concat(tot).concat([rows.length]));
  sh.getRange(1, 1, out.length, 14).setValues(out);
  sh.setFrozenColumns(1); sh.setColumnWidth(1, 330);
  out.forEach((r, i) => { if (/\/เดือน$/.test(String(r[0]))) sh.getRange(i + 1, 1, 1, 14).setFontWeight('bold').setBackground('#e6f2f0'); });
}

/* =========================================================================
 * 8) การแจ้งเตือน
 * ========================================================================= */
function notifyNewIncident_(rec, s) {
  if (rec.rcaRequired !== 'ใช่' && rec.isSentinel !== 'ใช่') return;
  const to = recipients_(s, splitList_(rec.respDepts));
  if (!to.length) return;
  const sevLabel = sevLabel_(rec.severity);
  const subj = (rec.isSentinel === 'ใช่' ? '[ด่วนมาก - Sentinel] ' : '[ต้องทำ RCA] ') + rec.irNo + ' ' + rec.riskCategory + ' ระดับ ' + rec.severity;
  const url = webUrl_();
  const body = s.HOSPITAL_NAME + '\nมีรายงานอุบัติการณ์ระดับรุนแรง\n\n' +
    'IR: ' + rec.irNo + '\nวันที่เกิดเหตุ: ' + fmtD_(rec.incidentDate) + ' ' + (rec.incidentTime || '') +
    '\nแผนกที่รายงาน: ' + rec.reportDept + '\nแผนกที่ต้องแก้ไข: ' + rec.respDepts +
    '\nประเภทความเสี่ยง: ' + rec.riskCategory + '\nระดับความรุนแรง: ' + sevLabel +
    '\nกำหนดทำ RCA ให้เสร็จ: ' + fmtD_(rec.dueDate) +
    '\n\n(รายละเอียดผู้ป่วยไม่แสดงในอีเมลเพื่อคุ้มครองข้อมูลส่วนบุคคล — กรุณาเข้าดูในระบบ)\n' + (url || '');
  MailApp.sendEmail({ to: to.join(','), subject: subj, body: body });
}

function recipients_(s, depts) {
  const set = {};
  splitList_(s.NOTIFY_EMAILS).forEach(e => set[e] = 1);
  readAll_(SH.USERS).forEach(u => {
    if (!u.email || String(u.active).toUpperCase() === 'FALSE') return;
    const role = String(u.role).toUpperCase();
    if (role === 'ADMIN' || role === 'RM' || (role === 'DEPT' && depts.some(d => inDepts_(u, d)))) set[u.email] = 1;
  });
  return Object.keys(set).filter(e => /@/.test(e));
}

/** สรุปงานค้างรายวัน: IR ใหม่ที่ยังไม่รับเรื่อง, RCA ค้าง, IR/CAPA เกินกำหนด */
function dailyDigest(e) {
  requireOwner_(e);
  dailyDigest_();
}
function dailyDigest_() {
  const s = settings_();
  const today = startOfDay_(new Date());
  const inc = readAll_(SH.INC);
  const rcaSet = rcaDoneSet_();
  const pendingNew = inc.filter(r => r.status === 'ใหม่');
  const rcaPending = inc.filter(r => r.rcaRequired === 'ใช่' && !rcaSet[normIr_(r.irNo)] && r.status !== 'ปิดเรื่อง');
  const overdue = inc.filter(r => r.status !== 'ปิดเรื่อง' && r.dueDate instanceof Date && r.dueDate < today && r.source !== 'Legacy');
  const capaAll = readAll_(SH.CAPA);
  const capaOver = capaAll.filter(a => a.status !== 'เสร็จสิ้น' && a.status !== 'ยกเลิก' && a.dueDate instanceof Date && a.dueDate < today);
  const evalDays = Number(s.EFFECT_REVIEW_DAYS) || 60;
  const capaEval = capaAll.filter(a => needEval_(a, today, evalDays));
  try { rcaReminders_(s, rcaPending, today); } catch (e) { log_('system', 'RCA_REMIND_ERROR', '', e.message); }
  try { if (Utilities.formatDate(today, TZ, 'u') === '1') weeklySummary_(s, inc, rcaSet, today); } catch (e) { log_('system', 'WEEKLY_ERROR', '', e.message); }
  if (!pendingNew.length && !rcaPending.length && !overdue.length && !capaOver.length && !capaEval.length) return;
  try { pushDigest_(s, pendingNew, rcaPending, overdue, capaOver, capaEval); } catch (e) { log_('system', 'PUSH_ERROR', 'digest', e.message); }
  const to = recipients_(s, []);
  if (!to.length) return;
  const line = r => '  - ' + r.irNo + ' | ' + r.riskCategory + ' | ระดับ ' + r.severity + ' | ' + (r.respDepts || '');
  const body = [s.HOSPITAL_NAME + ' — สรุปงานบริหารความเสี่ยงประจำวัน ' + fmtD_(today), '',
    'IR ใหม่ที่ยังไม่รับเรื่อง: ' + pendingNew.length].concat(pendingNew.slice(0, 30).map(line))
    .concat(['', 'ต้องทำ RCA แต่ยังไม่บันทึก: ' + rcaPending.length]).concat(rcaPending.slice(0, 30).map(line))
    .concat(['', 'IR เกินกำหนดแก้ไข: ' + overdue.length]).concat(overdue.slice(0, 30).map(line))
    .concat(['', 'มาตรการ (CAPA) เกินกำหนด: ' + capaOver.length])
    .concat(capaOver.slice(0, 30).map(a => '  - ' + a.actionId + ' | ' + a.ownerDept + ' | ' + a.action.slice(0, 60) + ' | กำหนด ' + fmtD_(a.dueDate)))
    .concat(['', 'CAPA ที่ทำเสร็จเกิน ' + evalDays + ' วัน แต่ยังไม่ประเมินประสิทธิผล: ' + capaEval.length])
    .concat(capaEval.slice(0, 30).map(a => '  - ' + a.actionId + ' | ' + a.ownerDept + ' | ' + String(a.action).slice(0, 60) + ' | เสร็จ ' + fmtD_(a.completedAt)))
    .concat(['', webUrl_() || '']).join('\n');
  MailApp.sendEmail({ to: to.join(','), subject: '[สรุปความเสี่ยงรายวัน] ' + fmtD_(today), body: body });
}

function installTriggers() {
  requireOwner_();
  ScriptApp.getProjectTriggers().forEach(t => {
    if (['dailyDigest', 'refreshReports', 'weeklyMaintenance'].indexOf(t.getHandlerFunction()) >= 0) ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('weeklyMaintenance').timeBased().onWeekDay(ScriptApp.WeekDay.SUNDAY).atHour(2).inTimezone(TZ).create();
  ScriptApp.newTrigger('dailyDigest').timeBased().everyDays(1).atHour(7).inTimezone(TZ).create();
  ScriptApp.newTrigger('refreshReports').timeBased().everyDays(1).atHour(1).inTimezone(TZ).create();
  safeAlert_('ตั้งค่าเรียบร้อย:\n- สรุปงานค้างทางอีเมลทุกวัน 07:00 น.\n- ประมวลผล KPI/สรุปรายเดือนทุกวัน 01:00 น.\n- สำรองข้อมูล + ลบข้อมูลระบุตัวตนที่ครบระยะเก็บ (PDPA) ทุกวันอาทิตย์ 02:00 น.');
}

/* =========================================================================
 * 9) นำเข้าข้อมูลเดิม (ชีต "data" จาก Google Form เดิม)
 * ========================================================================= */
function migrateLegacy() {
  requireOwner_();
  const s = settings_();
  const src = ss_().getSheetByName('data');
  if (!src) { safeAlert_('ไม่พบชีตชื่อ "data"'); return; }
  const vals = src.getDataRange().getValues();
  const existing = {};
  readAll_(SH.INC).forEach(r => existing[normIr_(r.irNo)] = 1);
  const recs = [];
  let skipped = 0;
  for (let i = 1; i < vals.length; i++) {
    const rec = parseLegacyRow_(vals[i], s);
    if (!rec) continue;
    if (existing[normIr_(rec.irNo)]) { skipped++; continue; }
    existing[normIr_(rec.irNo)] = 1;
    recs.push(rec);
  }
  if (recs.length) {
    const sh = sheet_(SH.INC);
    sh.getRange(sh.getLastRow() + 1, 1, recs.length, SCHEMA.Incidents.length)
      .setValues(recs.map(r => toRow_('Incidents', r)));
    dirty_(SH.INC);
  }
  log_('admin', 'MIGRATE', '', recs.length + ' rows');
  refreshReports_();
  safeAlert_('นำเข้าข้อมูลเดิม ' + recs.length + ' รายการ (ข้ามรายการซ้ำ ' + skipped + ')\n' +
    'รายการที่เกิดเหตุเกิน 30 วันถูกตั้งสถานะ "ปิดเรื่อง" — รายการล่าสุดตั้งเป็น "รับเรื่องแล้ว" เพื่อให้ทีมติดตามต่อ');
}

/** แปลงแถวจาก Google Form เดิม → โครงสร้างใหม่ (pure function, ทดสอบได้) */
function parseLegacyRow_(row, s) {
  if (!row || !row[0] || !row[11]) return null;
  const createdAt = row[0] instanceof Date ? row[0] : parseDate_(row[0]);
  const incDate = row[1] instanceof Date ? row[1] : parseDate_(row[1]);
  const desc = String(row[2] || '');
  const sevRaw = String(row[7] || '').trim();
  const sev = sevRaw.split(/\s*=\s*/)[0].trim().toUpperCase();
  const eventTypes = [row[5], row[10]].filter(Boolean).map(String).join(', ');
  const hnM = desc.match(/HN\s*[:.]?\s*(\d{5,})/i);
  let ptype = '';
  if (/ผู้ป่วยนอก|OPD/i.test(desc)) ptype = 'ผู้ป่วยนอก (OPD)';
  else if (/ผู้ป่วยใน|IPD|วอร์ด|ward/i.test(desc)) ptype = 'ผู้ป่วยใน (IPD)';
  else if (/ฉุกเฉิน|\bER\b/i.test(desc)) ptype = 'ผู้ป่วยฉุกเฉิน (ER)';
  const shiftM = desc.match(/เวร(เช้า|บ่าย|ดึก)/);
  const timeM = desc.match(/(\d{1,2})[.:](\d{2})\s*น\./);
  const rec = {
    irNo: String(row[11]).trim(),
    createdAt: createdAt || '',
    incidentDate: incDate || createdAt || '',
    incidentTime: timeM ? ('0' + timeM[1]).slice(-2) + ':' + timeM[2] : '',
    shift: shiftM ? shiftM[0] : '',
    reportDept: String(row[8] || '').trim(),
    reporterName: String(row[9] || '').trim(),
    location: '',
    patientType: ptype,
    hn: hnM ? hnM[1] : '',
    description: desc,
    immediateAction: String(row[3] || ''),
    respDepts: String(row[4] || ''),
    eventTypes: eventTypes,
    riskCategory: String(row[6] || '').trim(),
    severity: sevGroup_(sev) ? sev : '',
    safetyGoal: suggestSafetyGoal_(eventTypes),
    reviewer: '', reviewNote: '',
    updatedAt: new Date(),
    source: 'Legacy'
  };
  derive_(rec, s);
  const ageDays = rec.incidentDate instanceof Date ? (Date.now() - rec.incidentDate.getTime()) / 86400000 : 999;
  rec.status = ageDays > 30 ? 'ปิดเรื่อง' : 'รับเรื่องแล้ว';
  rec.closedAt = rec.status === 'ปิดเรื่อง' ? (rec.createdAt || '') : '';
  return rec;
}

/* =========================================================================
 * 10) ตรรกะการจัดระดับ
 * ========================================================================= */
/** คำนวณฟิลด์อัตโนมัติ: กลุ่มความเสี่ยง, Near miss/Miss, Sentinel, ต้องทำ RCA, กำหนดเสร็จ */
function derive_(r, s) {
  const sev = String(r.severity || '').toUpperCase();
  const grp = sevGroup_(sev);
  r.riskGroup = grp === 'clinical' ? 'คลินิก' : grp === 'general' ? 'ทั่วไป' : '';
  r.harmClass = grp ? (isNoHarm_(sev, s) ? 'Near miss' : 'Miss') : '';
  r.isSentinel = splitList_(s.SENTINEL_LEVELS).indexOf(sev) >= 0 ? 'ใช่' : '';
  r.rcaRequired = splitList_(s.RCA_LEVELS).indexOf(sev) >= 0 ? 'ใช่' : '';
  if (!(r.dueDate instanceof Date)) {
    const base = r.createdAt instanceof Date ? r.createdAt : r.incidentDate instanceof Date ? r.incidentDate : new Date();
    const days = r.rcaRequired ? Number(s.RCA_DUE_DAYS) || 30 : Number(s.ACTION_DUE_DAYS) || 14;
    r.dueDate = new Date(startOfDay_(base).getTime() + days * 86400000);
  }
  return r;
}

function sevGroup_(sev) {
  sev = String(sev || '').trim().toUpperCase();
  if (/^[A-I]$/.test(sev)) return 'clinical';
  if (/^[1-5]$/.test(sev)) return 'general';
  return '';
}
function isNoHarm_(sev, s) {
  sev = String(sev || '').toUpperCase();
  return splitList_(s.NO_HARM_CLINICAL).concat(splitList_(s.NO_HARM_GENERAL)).indexOf(sev) >= 0;
}
function sevLabel_(code) {
  const x = SEVERITY.clinical.concat(SEVERITY.general).find(v => v.code === String(code).toUpperCase());
  return x ? x.label : String(code);
}
function suggestSafetyGoal_(eventTypes) {
  const t = String(eventTypes || '');
  if (/(^|,\s*)3[.\s]/.test(t)) return 'M - Medication & Blood Safety';
  if (/(^|,\s*)2\./.test(t)) return 'I - Infection Control';
  if (/(^|,\s*)1\./.test(t)) return 'P - Patient Care Processes';
  return '';
}

/* =========================================================================
 * 11) Utilities
 * ========================================================================= */
/* ===== ชั้นแคชข้อมูล (เพิ่มความเร็ว) =====
 * 1) MEMO_ : จำผลอ่านชีตไว้ภายในคำขอเดียว (Apps Script เริ่มใหม่ทุกคำขอ จึงไม่ค้างข้ามคำขอ)
 * 2) CacheService : เก็บข้อมูลชีตแบบแบ่งก้อน ≤25,000 ตัวอักษร ใช้ร่วมทุกคำขอ อายุ 30 นาที
 *    - ทุกชีตมี "เลขรุ่น" (dv_<ชีต>) เปลี่ยนทุกครั้งที่เขียนผ่าน append_/writeRow_ หรือแก้ในชีตด้วยมือ (onEdit)
 *    - อ่านเลขรุ่นก่อนอ่านชีตเสมอ → ข้อมูลที่ได้ระหว่างมีคนเขียนพร้อมกันจะถูกเก็บใต้รุ่นเก่า ไม่ถูกนำมาใช้
 *    - ถ้าแคชหาย/ถูกล้าง ระบบอ่านจากชีตตามปกติ (ช้าลงแต่ถูกต้อง) */
const DC_TTL = 1800, DC_CHUNK = 25000;
const DC_SKIP = ['AuditLog'];                       // ชีตที่เขียนบ่อยแต่แทบไม่อ่าน → ไม่แคช
const MEMO_ = { sheets: {}, data: {}, vers: null, settings: null, lists: null };
function ss_() { return MEMO_.ss || (MEMO_.ss = SpreadsheetApp.getActiveSpreadsheet()); }
function sheet_(name) {
  if (MEMO_.sheets[name]) return MEMO_.sheets[name];
  const sh = ss_().getSheetByName(name);
  if (!sh) throw new Error('ไม่พบชีต ' + name + ' — กรุณารัน setup() ก่อน');
  return (MEMO_.sheets[name] = sh);
}
function newVer_() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
function dcVer_(name) {
  const c = CacheService.getScriptCache();
  if (!MEMO_.vers) { try { MEMO_.vers = c.getAll(Object.keys(SH).map(k => 'dv_' + SH[k])) || {}; } catch (e) { MEMO_.vers = {}; } }
  let v = MEMO_.vers['dv_' + name];
  if (!v) { v = newVer_(); try { c.put('dv_' + name, v, 21600); } catch (e) { /* ignore */ } MEMO_.vers['dv_' + name] = v; }
  return v;
}
function dirty_(name) {
  delete MEMO_.data[name];
  if (name === SH.SET) MEMO_.settings = null;
  if (name === SH.LISTS) MEMO_.lists = null;
  if (DC_SKIP.indexOf(name) >= 0) return;
  const v = newVer_();
  if (MEMO_.vers) MEMO_.vers['dv_' + name] = v;
  try { CacheService.getScriptCache().put('dv_' + name, v, 21600); } catch (e) { /* ignore */ }
}
function dirtyAll_() { Object.keys(SH).forEach(k => dirty_(SH[k])); MEMO_.sheets = {}; }
/** simple trigger: แก้ข้อมูลในชีตด้วยมือ → ล้างแคชของชีตนั้นทันที */
function onEdit(e) { try { dirty_(e.range.getSheet().getName()); } catch (x) { /* ignore */ } }
function encCell_(v) { return v instanceof Date ? '\u0001' + v.getTime() : v; }
function decCell_(v) { return typeof v === 'string' && v.charCodeAt(0) === 1 ? new Date(Number(v.slice(1))) : v; }
function cacheGetBig_(key) {
  try {
    const c = CacheService.getScriptCache(), n = Number(c.get(key) || 0);
    if (!n) return null;
    const keys = []; for (let i = 0; i < n; i++) keys.push(key + '_' + i);
    const m = c.getAll(keys); let s = '';
    for (let i = 0; i < keys.length; i++) { if (m[keys[i]] == null) return null; s += m[keys[i]]; }
    return JSON.parse(s);
  } catch (e) { return null; }
}
function cachePutBig_(key, obj) {
  try {
    const s = JSON.stringify(obj), parts = {}; let n = 0;
    for (let i = 0; i < s.length; i += DC_CHUNK) parts[key + '_' + (n++)] = s.slice(i, i + DC_CHUNK);
    if (n > 300) return;                               // ใหญ่เกิน (≈7.5 ล้านตัวอักษร) → ไม่แคช
    const c = CacheService.getScriptCache();
    c.putAll(parts, DC_TTL); c.put(key, String(n), DC_TTL);
  } catch (e) { /* ignore: แคชเต็ม/ผิดพลาด → อ่านจากชีตครั้งหน้า */ }
}
function readMatrix_(name) {
  const sh = sheet_(name), last = sh.getLastRow(), w = SCHEMA[name].length, v = [], r = [];
  if (last >= 2) sh.getRange(2, 1, last - 1, w).getValues().forEach((row, i) => { if (row[0] !== '' && row[0] !== null) { v.push(row); r.push(i + 2); } });
  return { v: v, r: r };
}
function sheetMatrix_(name) {
  if (MEMO_.data[name]) return MEMO_.data[name];
  let m = null;
  if (DC_SKIP.indexOf(name) < 0) {
    const key = 'dc_' + name + '_' + SCHEMA[name].length + '_' + dcVer_(name);
    const hit = cacheGetBig_(key);
    if (hit && hit.v && hit.r) m = { v: hit.v.map(row => row.map(decCell_)), r: hit.r };
    else { m = readMatrix_(name); cachePutBig_(key, { v: m.v.map(row => row.map(encCell_)), r: m.r }); }
  } else m = readMatrix_(name);
  return (MEMO_.data[name] = m);
}
function col_(schema, key) { return SCHEMA[schema].findIndex(c => c[0] === key) + 1; }

/** แคชผลลัพธ์ทั้งก้อนของ API ที่เรียกบ่อย (ภาพรวม/ทะเบียน/ติดตาม) — คีย์ผูกกับเลขรุ่นของทุกชีตข้อมูล + วันนี้
 *  ข้อมูลชีตใดเปลี่ยน → คีย์เปลี่ยน → คำนวณใหม่อัตโนมัติ */
const RC_DEPS = ['Incidents', 'RCA', 'CAPA', 'RiskRegister', 'Settings', 'Lists', 'Lessons', 'Census', 'Complaints', 'Rounds', 'AiSummaries'];
function cachedResult_(name, parts, fn) {
  let key;
  try {
    const sig = RC_DEPS.map(dcVer_).join('.') + '|' + Utilities.formatDate(new Date(), TZ, 'yyyyMMdd') + '|' + JSON.stringify(parts);
    key = 'rc_' + name + '_' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, sig, Utilities.Charset.UTF_8));
  } catch (e) { return fn(); }
  const hit = cacheGetBig_(key);
  if (hit && Object.prototype.hasOwnProperty.call(hit, 'v')) return hit.v;
  let v = fn(); v = v === undefined ? null : JSON.parse(JSON.stringify(v));
  cachePutBig_(key, { v: v });
  return v;
}

/** อ่านทั้งชีตเป็นอ็อบเจกต์ (ผ่านแคช) — fresh=true อ่านจากชีตโดยตรง • สร้างอ็อบเจกต์ใหม่ทุกครั้ง ผู้เรียกแก้ไขได้ไม่กระทบแคช */
function readAll_(name, fresh) {
  const keys = SCHEMA[name].map(c => c[0]);
  const m = fresh ? readMatrix_(name) : sheetMatrix_(name);
  return m.v.map((r, i) => { const o = { _row: m.r[i] }; keys.forEach((k, j) => o[k] = r[j] === undefined ? '' : r[j]); return o; });
}
const TEXT_KEYS = ['hn', 'incidentTime', 'severity', 'irNo', 'month'];
function toRow_(name, obj) {
  return SCHEMA[name].map(c => {
    let v = obj[c[0]];
    if (v === undefined || v === null) return '';
    if (typeof v === 'string' && v !== '' && v.charAt(0) !== "'") {
      // บังคับเป็นข้อความ (กัน HN เลข 0 นำหน้าหาย / เวลา 08:30 ถูกแปลงเป็นวันที่) และกัน formula injection
      if (TEXT_KEYS.indexOf(c[0]) >= 0 || /^[=+\-@]/.test(v)) v = "'" + v;
    }
    return v;
  });
}
function append_(name, obj) { sheet_(name).appendRow(toRow_(name, obj)); dirty_(name); }
function writeRow_(name, row, obj) {
  const keys = SCHEMA[name];
  sheet_(name).getRange(row, 1, 1, keys.length).setValues([toRow_(name, obj)]);
  dirty_(name);
}

function settings_() {
  if (!MEMO_.settings) {
    const key = 'st_' + DEFAULT_SETTINGS.length + '_' + dcVer_(SH.SET);
    let out = cacheGetBig_(key);
    if (!out) {
      out = {};
      DEFAULT_SETTINGS.forEach(r => out[r[0]] = r[1]);
      const sh = ss_().getSheetByName(SH.SET);
      if (sh && sh.getLastRow() > 1) {
        sh.getRange(2, 1, sh.getLastRow() - 1, 2).getValues().forEach(r => { if (r[0]) out[String(r[0]).trim()] = String(r[1]); });
      }
      cachePutBig_(key, out);
    }
    MEMO_.settings = out;
  }
  return Object.assign({}, MEMO_.settings);
}
function lists_() {
  if (!MEMO_.lists) {
    const key = 'ls_' + dcVer_(SH.LISTS);
    let out = cacheGetBig_(key);
    if (!out) {
      const sh = ss_().getSheetByName(SH.LISTS);
      if (!sh || sh.getLastRow() < 2) out = DEFAULT_LISTS;
      else {
        const v = sh.getDataRange().getValues();
        out = {};
        v[0].forEach((h, j) => { if (h) out[h] = v.slice(1).map(r => String(r[j]).trim()).filter(Boolean); });
        Object.keys(DEFAULT_LISTS).forEach(k => { if (!out[k] || !out[k].length) out[k] = DEFAULT_LISTS[k]; });
      }
      cachePutBig_(key, out);
    }
    MEMO_.lists = out;
  }
  return JSON.parse(JSON.stringify(MEMO_.lists));
}

function nextIrNo_() {
  const s = settings_();
  // อ่านจากชีตโดยตรงเสมอ (ไม่ผ่านแคช) และอ่านเฉพาะคอลัมน์เลข IR — กันเลขซ้ำ
  const sh = sheet_(SH.INC), last = sh.getLastRow();
  const max = last < 2 ? 0 : sh.getRange(2, 1, last - 1, 1).getValues().reduce((m, r) => Math.max(m, irNum_(r[0])), 0);
  const n = Math.max(max + 1, Number(s.IR_START) || 1001);
  return (s.IR_PREFIX || 'No.') + n;
}
function irNum_(ir) { return Number(String(ir || '').replace(/\D/g, '')) || 0; }
function normIr_(ir) { return String(irNum_(ir)); }

function rcaDoneSet_() {
  const set = {};
  readAll_(SH.RCA).forEach(r => { if (String(r.rootCauses).trim()) set[normIr_(r.irNo)] = true; });
  return set;
}

function yearOf_(r) {
  const d = r.incidentDate instanceof Date ? r.incidentDate : r.createdAt instanceof Date ? r.createdAt : null;
  return d ? Number(Utilities.formatDate(d, TZ, 'yyyy')) + 543 : 0;
}
function monthOf_(r) {
  const d = r.incidentDate instanceof Date ? r.incidentDate : r.createdAt;
  return d instanceof Date ? Number(Utilities.formatDate(d, TZ, 'M')) - 1 : 0;
}
function yearsAvailable_(rows) {
  rows = rows || readAll_(SH.INC);
  const set = {};
  rows.forEach(r => { const y = yearOf_(r); if (y) set[y] = 1; });
  const ys = Object.keys(set).map(Number).sort();
  const cur = new Date().getFullYear() + 543;
  if (ys.indexOf(cur) < 0) ys.push(cur);
  return ys;
}

function parseDate_(v) {
  if (!v) return null;
  if (v instanceof Date) return isNaN(v) ? null : v;
  const s = String(v).trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (m) {
    let y = Number(m[1]); if (y > 2400) y -= 543;
    return new Date(y, Number(m[2]) - 1, Number(m[3]), Number(m[4] || 0), Number(m[5] || 0), Number(m[6] || 0));
  }
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
  if (m) {
    let y = Number(m[3]); if (y < 100) y += 2500; if (y > 2400) y -= 543;
    return new Date(y, Number(m[2]) - 1, Number(m[1]));
  }
  return null;
}
function startOfDay_(d) { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; }
function fmtD_(d) { return d instanceof Date ? Utilities.formatDate(d, TZ, 'yyyy-MM-dd') : (d ? String(d) : ''); }
function fmtDT_(d) { return d instanceof Date ? Utilities.formatDate(d, TZ, 'yyyy-MM-dd HH:mm') : (d ? String(d) : ''); }
function ser_(o) {
  const out = {};
  Object.keys(o).forEach(k => {
    if (k === '_row') return;
    const v = o[k];
    out[k] = v instanceof Date ? (k === 'createdAt' || k === 'updatedAt' ? fmtDT_(v) : fmtD_(v)) : v;
  });
  return out;
}
/** ตัดช่องว่าง/จำกัดความยาว (การกัน formula injection ทำใน toRow_) */
function clean_(v) {
  if (v === undefined || v === null) return '';
  return String(v).trim().slice(0, 5000);
}
function joinList_(v) { return (Array.isArray(v) ? v : splitList_(v)).map(clean_).filter(Boolean).join(', '); }
function splitList_(v) { return String(v || '').split(/\s*,\s*/).map(x => x.trim()).filter(Boolean); }
function inc_(o, k) { o[k] = (o[k] || 0) + 1; }

function hash_(pw) {
  const props = PropertiesService.getScriptProperties();
  let salt = props.getProperty('PW_SALT');
  if (!salt) { salt = Utilities.getUuid(); props.setProperty('PW_SALT', salt); }
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + '|' + String(pw), Utilities.Charset.UTF_8);
  return bytes.map(b => ('0' + (b & 0xff).toString(16)).slice(-2)).join('');
}

function log_(user, action, ref, detail) {
  try { append_(SH.LOG, { ts: new Date(), user: user, action: action, ref: ref, detail: detail }); } catch (e) { /* ignore */ }
}
function webUrl_() { try { return ScriptApp.getService().getUrl(); } catch (e) { return ''; } }
function safeAlert_(msg) { try { SpreadsheetApp.getUi().alert(msg); } catch (e) { Logger.log(msg); } }

/** เมนู: เพิ่มผู้ใช้ใหม่ หรือรีเซ็ตรหัสผ่าน */
function uiSetPassword() {
  requireOwner_();
  const ui = SpreadsheetApp.getUi();
  const u = ui.prompt('ชื่อผู้ใช้ (ถ้ายังไม่มี ระบบจะสร้างใหม่เป็นบทบาท DEPT — แก้บทบาท/แผนกได้ในชีต Users)', ui.ButtonSet.OK_CANCEL);
  if (u.getSelectedButton() !== ui.Button.OK) return;
  const username = u.getResponseText().trim();
  if (!username) return;
  const p = ui.prompt('รหัสผ่านใหม่สำหรับ ' + username + ' (อย่างน้อย 8 ตัวอักษร)', ui.ButtonSet.OK_CANCEL);
  if (p.getSelectedButton() !== ui.Button.OK) return;
  const pw = p.getResponseText();
  if (pw.length < 8) { ui.alert('รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร'); return; }
  const users = readAll_(SH.USERS);
  const ex = users.find(x => String(x.username).toLowerCase() === username.toLowerCase());
  if (ex) { ex.passwordHash = hash_(pw); writeRow_(SH.USERS, ex._row, ex); }
  else append_(SH.USERS, { username: username, passwordHash: hash_(pw), displayName: username, role: 'DEPT', dept: '', email: '', active: true });
  ui.alert('บันทึกรหัสผ่านของ ' + username + ' แล้ว' + (ex ? '' : '\nอย่าลืมกำหนด role/dept ในชีต Users'));
}

/* =========================================================================
 * 12) AI ช่วยวิเคราะห์ RCA ด้วย Claude API
 *     - ลบข้อมูลระบุตัวตน (HN/ชื่อ/เบอร์โทร/เลขบัตร) ก่อนส่งทุกครั้ง
 *     - ผลลัพธ์เป็น "ร่าง" ให้ทีมทบทวน ระบบไม่บันทึกเองจนกว่าผู้ใช้กดบันทึก
 *     - API key เก็บใน Script Properties (CLAUDE_API_KEY) ไม่อยู่ในชีต
 * ========================================================================= */
const CLAUDE_URL = 'https://api.anthropic.com/v1/messages';
const CLAUDE_VERSION = '2023-06-01';

function aiKey_() { return PropertiesService.getScriptProperties().getProperty('CLAUDE_API_KEY') || ''; }
function aiReady_(s) { return String(s.AI_ENABLED).toUpperCase() === 'TRUE' && !!aiKey_(); }

/** ลบข้อมูลที่ระบุตัวบุคคล (ตั้งใจลบเกินดีกว่าหลุด) */
function deidentify_(text) {
  let t = String(text || '');
  t = t.replace(/\b(HN|AN|VN)\s*[:.]?\s*\d+/gi, '$1 [ลบ]');
  t = t.replace(/\b\d{13}\b/g, '[เลขบัตรถูกลบ]');
  t = t.replace(/\b0\d{1,2}[-\s]?\d{3}[-\s]?\d{3,4}\b/g, '[เบอร์โทรถูกลบ]');
  t = t.replace(/\b\d{6,}\b/g, '[เลขถูกลบ]');
  // คำนำหน้าชื่อผู้ป่วย/บุคคล + ชื่อ (+ นามสกุล)
  t = t.replace(/(นางสาว|น\.ส\.|นาง|นาย|ด\.ช\.|ด\.ญ\.|เด็กชาย|เด็กหญิง|Mrs\.|Mr\.|Dr\.)\s*[^\s,()\/]+(?:\s+[^\s,()\/0-9]+)?/g, '$1 [ชื่อถูกลบ]');
  // คำนำหน้าบุคลากร
  t = t.replace(/(นพ\.|พญ\.|ภก\.|ภญ\.|ทพ\.|ทญ\.|พว\.|ดร\.)\s*[^\s,()\/]+(?:\s+[^\s,()\/0-9]+)?/g, '$1 [ชื่อถูกลบ]');
  t = t.replace(/(พยาบาล|เภสัชกร|แพทย์)\s+([ก-๙]{2,})(?=\s|$)/g, '$1 [ชื่อถูกลบ]');
  t = t.replace(/(?<!ขอบ|ทุน|บุญ|พระ)คุณ(?!ภาพ|ค่า|สมบัติ|ลักษณะ|ธรรม|วุฒิ|ประโยชน์|ครู|ยาย|ตา|แม่|พ่อ)\s?[ก-๙A-Za-z]+(?:[ \t]+[ก-๙]{2,}(?=\s|$))?/g, 'คุณ[ชื่อถูกลบ]');
  return t;
}

function aiSystemPrompt_(lists) {
  return [
    'คุณคือผู้เชี่ยวชาญด้านความปลอดภัยผู้ป่วยและการบริหารความเสี่ยงโรงพยาบาลในประเทศไทย',
    'ทำงานตามมาตรฐานโรงพยาบาลและบริการสุขภาพ ฉบับที่ 5 ของ สรพ. (HA), 2P Safety Goals (SIMPLE), เกณฑ์ระดับความรุนแรง A–I / 1–5 และหลัก Hierarchy of Actions',
    'หน้าที่: ช่วยทีมทำ Root Cause Analysis (RCA) จากรายงานอุบัติการณ์ โดยมองเชิงระบบ ไม่กล่าวโทษบุคคล (no blame / just culture)',
    '',
    'กติกา:',
    '- ใช้เฉพาะข้อเท็จจริงที่ให้มา ห้ามแต่งข้อเท็จจริงเพิ่ม ถ้าข้อมูลไม่พอให้ระบุเป็น "สมมติฐาน" และใส่คำถามที่ทีมควรไปตรวจสอบใน questionsToVerify',
    '- สาเหตุรากต้องเป็นปัจจัยของระบบ/กระบวนการ ไม่ใช่ "บุคคลไม่ระมัดระวัง"',
    '- เสนอมาตรการ 3–6 ข้อ เรียงจาก Strong ก่อน (forcing function, ออกแบบระบบใหม่, ระบบคอมพิวเตอร์ช่วยตรวจ) แล้วจึง Intermediate (checklist, มาตรฐาน, double check) และ Weak (อบรม, เตือน) ไม่ควรมีแต่ Weak',
    '- มาตรการต้องปฏิบัติได้จริงในโรงพยาบาลขนาดกลางของไทย ระบุผู้รับผิดชอบเป็นแผนกจากรายการที่ให้',
    '- แนวทาง/มาตรฐานอ้างอิงเฉพาะที่มีอยู่จริงและเป็นที่รู้จัก (เช่น 2P Safety Goals ของ สรพ., มาตรฐาน HA หมวด II-6 ระบบยา, แนวทาง High Alert Drugs, ISMP, WHO) ห้ามแต่งเลขที่เอกสารหรือ URL ถ้าไม่แน่ใจให้บอกว่าควรตรวจสอบแนวทางของโรงพยาบาล',
    '- ถ้าระดับความรุนแรงที่รายงานดูไม่สอดคล้องกับเหตุการณ์ ให้ระบุใน severityCheck (ถ้าสอดคล้องให้เป็นสตริงว่าง)',
    '- ตอบเป็นภาษาไทย กระชับมาก เขียนเป็นวลีสั้น ไม่เกริ่นนำ ไม่ซ้ำความ: rootCauses ไม่เกิน 4 ข้อ, actions ไม่เกิน 5 ข้อ, timeline ไม่เกิน 6 บรรทัด, fiveWhys 3–5 ระดับ ระดับละ 1 บรรทัด, guidelines ไม่เกิน 3 ข้อ, questionsToVerify ไม่เกิน 4 ข้อ, lessons ไม่เกิน 3 ข้อ, rationale/point แต่ละข้อไม่เกิน 1 ประโยค',
    '- ความยาวรวมของคำตอบไม่ควรเกินประมาณ 1,500 คำ',
    '',
    'ตอบกลับเป็น JSON object เดียวเท่านั้น ไม่มีข้อความอื่นนอก JSON ตามโครงสร้างนี้:',
    '{',
    '  "summary": "สรุปเหตุการณ์ 1-2 ประโยค",',
    '  "rootCategories": ["เลือกจาก: ' + ROOT_CATEGORIES.join(' | ') + '"],',
    '  "rootCauses": [{"cause": "สาเหตุราก", "rationale": "เหตุผล/หลักฐานจากข้อมูล"}],',
    '  "actions": [{"action": "มาตรการ", "actionType": "เลือกจาก: ' + CAPA_TYPES.join(' | ') + '", "strength": "Strong | Intermediate | Weak", "ownerDept": "แผนกจากรายการ", "rationale": "ทำไมมาตรการนี้แก้สาเหตุราก"}],',
    '  "fiveWhys": "ทำไม 1: ... \\nทำไม 2: ... (3-5 ระดับ)",',
    '  "contributing": "ปัจจัยเอื้อ เช่น ภาระงาน เวลา การสื่อสาร สภาพแวดล้อม",',
    '  "timeline": "ลำดับเหตุการณ์ทีละบรรทัด",',
    '  "safetyGoal": "2P Safety Goal ที่เกี่ยวข้อง",',
    '  "guidelines": [{"name": "ชื่อแนวทาง/มาตรฐาน", "point": "ประเด็นที่เกี่ยวข้อง"}],',
    '  "questionsToVerify": ["คำถามที่ทีมควรตรวจสอบเพิ่ม"],',
    '  "lessons": "บทเรียนสำหรับเผยแพร่ในองค์กร 2-3 ข้อ",',
    '  "severityCheck": ""',
    '}',
    '',
    'รายชื่อแผนก: ' + lists['แผนก'].join(', ')
  ].join('\n');
}

function aiBuildPrompt_(inc, all, s, notes) {
  const days = Number(s.AI_SIMILAR_DAYS) || 365;
  const ref = inc.incidentDate instanceof Date ? inc.incidentDate.getTime() : Date.now();
  const types = splitList_(inc.eventTypes);
  const depts = [inc.reportDept].concat(splitList_(inc.respDepts)).filter(Boolean);
  const similar = all.filter(r => normIr_(r.irNo) !== normIr_(inc.irNo) && r.incidentDate instanceof Date &&
      r.incidentDate.getTime() <= ref && r.incidentDate.getTime() >= ref - days * 86400000 &&
      splitList_(r.eventTypes).some(t => types.indexOf(t) >= 0) &&
      [r.reportDept].concat(splitList_(r.respDepts)).some(d => depts.indexOf(d) >= 0))
    .sort((a, b) => b.incidentDate - a.incidentDate);
  const lines = [
    'ข้อมูลอุบัติการณ์ (ลบข้อมูลระบุตัวบุคคลแล้ว)',
    '- เลข IR: ' + inc.irNo,
    '- วันที่เกิดเหตุ: ' + fmtD_(inc.incidentDate) + (inc.incidentTime ? ' เวลา ' + inc.incidentTime : '') + (inc.shift ? ' ' + inc.shift : ''),
    '- ประเภทผู้ป่วย: ' + (inc.patientType || '-') + ' | สถานที่: ' + (inc.location || '-'),
    '- แผนกที่รายงาน: ' + (inc.reportDept || '-') + ' | แผนกที่ต้องแก้ไข: ' + (inc.respDepts || '-'),
    '- ประเภทเหตุการณ์: ' + (inc.eventTypes || '-'),
    '- ประเภทความเสี่ยง: ' + (inc.riskCategory || '-') + ' | ระดับความรุนแรง: ' + sevLabel_(inc.severity) + ' (' + (inc.harmClass || '') + ')',
    '- 2P Safety Goal ที่ระบุ: ' + (inc.safetyGoal || '-'),
    '',
    'รายละเอียดเหตุการณ์:', deidentify_(inc.description),
    '',
    'การแก้ไขเบื้องต้น:', deidentify_(inc.immediateAction) || '-'
  ];
  if (inc.reviewNote) lines.push('', 'ความเห็นทีมความเสี่ยง:', deidentify_(inc.reviewNote));
  notes = notes || {};
  const nt = [['ลำดับเหตุการณ์ที่ทีมบันทึก', notes.timeline], ['5 Whys ที่ทีมบันทึก', notes.fiveWhys],
    ['สาเหตุที่ทีมคิดไว้', notes.rootCauses], ['ปัจจัยเอื้อที่ทีมคิดไว้', notes.contributing]]
    .filter(x => String(x[1] || '').trim());
  if (nt.length) {
    lines.push('', 'ข้อมูลเพิ่มเติมจากทีม (ให้น้ำหนักมาก เพราะมาจากหน้างาน):');
    nt.forEach(x => lines.push('[' + x[0] + ']', deidentify_(String(x[1]).slice(0, 2000))));
  }
  lines.push('', 'เหตุการณ์ประเภทเดียวกันในแผนกที่เกี่ยวข้อง ย้อนหลัง ' + days + ' วัน: ' + similar.length + ' ครั้ง');
  similar.slice(0, 8).forEach((r, i) => lines.push((i + 1) + ') ' + fmtD_(r.incidentDate) + ' | ระดับ ' + r.severity + ' | ' +
    deidentify_(String(r.description).replace(/\s+/g, ' ')).slice(0, 260)));
  if (similar.length >= 3) lines.push('(เกิดซ้ำหลายครั้ง — โปรดพิจารณาสาเหตุเชิงระบบที่ทำให้เกิดซ้ำ)');
  return { prompt: lines.join('\n'), similarCount: similar.length };
}

function callClaude_(system, user, s, maxTokens) {
  const key = aiKey_();
  if (!key) throw new Error('ยังไม่ได้ตั้งค่า Claude API key — เมนู ระบบความเสี่ยง HA → ตั้งค่า Claude API key');
  const res = UrlFetchApp.fetch(CLAUDE_URL, {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { 'x-api-key': key, 'anthropic-version': CLAUDE_VERSION },
    payload: JSON.stringify({
      model: s.AI_MODEL || 'claude-sonnet-5-5',
      max_tokens: maxTokens || Number(s.AI_MAX_TOKENS) || 4000,
      system: system,
      messages: [{ role: 'user', content: user }]
    })
  });
  const code = res.getResponseCode();
  let body = {};
  try { body = JSON.parse(res.getContentText()); } catch (e) { /* ignore */ }
  if (code !== 200) {
    const hint = {
      400: 'คำขอไม่ถูกต้อง หรือเครดิต/วงเงินบัญชี API ไม่พอ', 401: 'API key ไม่ถูกต้อง',
      403: 'API key ไม่มีสิทธิ์ใช้งาน', 404: 'ไม่พบโมเดล — ตรวจค่า AI_MODEL ในชีต Settings',
      429: 'เรียกใช้ถี่เกินไปหรือเกินวงเงิน — รอสักครู่แล้วลองใหม่', 500: 'ระบบ Claude ขัดข้องชั่วคราว', 529: 'ระบบ Claude มีผู้ใช้มาก — ลองใหม่อีกครั้ง'
    }[code] || '';
    const m = (body.error && body.error.message) || res.getContentText().slice(0, 300);
    throw new Error('Claude API (' + code + '): ' + (hint ? hint + ' — ' : '') + m);
  }
  const text = (body.content || []).filter(c => c.type === 'text').map(c => c.text).join('');
  return { text: text, usage: body.usage || {}, model: body.model || s.AI_MODEL, stop: body.stop_reason };
}

function aiParseJson_(text, stop) {
  let t = String(text || '').replace(/```(?:json)?/gi, '');
  const a = t.indexOf('{'), b = t.lastIndexOf('}');
  try {
    if (a < 0 || b <= a) throw new Error('no json');
    return JSON.parse(t.slice(a, b + 1));
  } catch (e) {
    // คำตอบถูกตัดกลางคัน → กู้ส่วนที่สมบูรณ์ (สรุป/สาเหตุราก/มาตรการ อยู่ต้น JSON)
    const fixed = a >= 0 ? aiRepairJson_(t.slice(a)) : null;
    if (fixed && (fixed.summary || fixed.rootCauses || fixed.actions)) { fixed._truncated = stop === 'max_tokens'; return fixed; }
    if (stop === 'max_tokens') throw new Error('คำตอบของ AI ยาวเกินกำหนด — กรุณากดวิเคราะห์ใหม่อีกครั้ง (หรือย่อข้อความในช่องบันทึกเพิ่มเติม)');
    throw new Error('AI ตอบกลับในรูปแบบที่อ่านไม่ได้ — กรุณากดวิเคราะห์ใหม่อีกครั้ง');
  }
}

/** ปิด JSON ที่ถูกตัด: ตัดกลับไปยังจุดที่ค่าสุดท้ายสมบูรณ์ แล้วเติมวงเล็บปิด */
function aiRepairJson_(t) {
  const stack = []; let inStr = false, esc = false, cut = -1, cutStack = null;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (inStr) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') inStr = false; continue; }
    if (c === '"') inStr = true;
    else if (c === '{' || c === '[') stack.push(c === '{' ? '}' : ']');
    else if (c === '}' || c === ']') {
      stack.pop();
      if (!stack.length) { try { return JSON.parse(t.slice(0, i + 1)); } catch (e) { return null; } }
      cut = i + 1; cutStack = stack.slice();
    } else if (c === ',') { cut = i; cutStack = stack.slice(); }
  }
  if (cut < 0) return null;
  try { return JSON.parse(t.slice(0, cut) + cutStack.reverse().join('')); } catch (e) { return null; }
}

function aiNormalize_(o, lists) {
  const str = v => Array.isArray(v) ? v.map(x => typeof x === 'string' ? x : JSON.stringify(x)).join('\n') : String(v == null ? '' : v);
  const arr = v => Array.isArray(v) ? v : (v ? [v] : []);
  const strength = v => {
    const x = String(v || '').toLowerCase();
    return x.indexOf('strong') >= 0 ? CAPA_STRENGTH[0] : x.indexOf('inter') >= 0 ? CAPA_STRENGTH[1] : x.indexOf('weak') >= 0 ? CAPA_STRENGTH[2] : '';
  };
  const actType = v => {
    const x = String(v || '');
    const exact = CAPA_TYPES.find(t => t === x);
    if (exact) return exact;
    if (/corrective|แก้ไข/i.test(x)) return CAPA_TYPES[0];
    if (/preventive|ป้องกัน/i.test(x)) return CAPA_TYPES[1];
    if (/ระบบ|แนวทาง|system/i.test(x)) return CAPA_TYPES[2];
    if (/อบรม|สื่อสาร|train/i.test(x)) return CAPA_TYPES[3];
    return '';
  };
  const depts = lists['แผนก'];
  const rootCauses = arr(o.rootCauses).map(r => typeof r === 'string' ? { cause: r, rationale: '' } :
    { cause: str(r.cause), rationale: str(r.rationale) }).filter(r => r.cause);
  const rank = { Strong: 0, Intermediate: 1, Weak: 2 };
  const actions = arr(o.actions).map(a => ({
    action: str(a.action || a), actionType: actType(a.actionType), strength: strength(a.strength),
    ownerDept: depts.indexOf(String(a.ownerDept || '').trim()) >= 0 ? String(a.ownerDept).trim() : '',
    rationale: str(a.rationale)
  })).filter(a => a.action)
    .sort((x, y) => {
      const rx = rank[x.strength.split(' ')[0]], ry = rank[y.strength.split(' ')[0]];
      return (rx === undefined ? 3 : rx) - (ry === undefined ? 3 : ry);
    });
  return {
    summary: str(o.summary),
    timeline: str(o.timeline),
    rootCategories: arr(o.rootCategories).map(String).filter(c => ROOT_CATEGORIES.indexOf(c) >= 0),
    fiveWhys: str(o.fiveWhys),
    rootCauses: rootCauses,
    rootCausesText: rootCauses.map((r, i) => (i + 1) + '. ' + r.cause + (r.rationale ? ' — ' + r.rationale : '')).join('\n'),
    contributing: str(o.contributing),
    questionsToVerify: arr(o.questionsToVerify).map(str).filter(Boolean),
    actions: actions,
    guidelines: arr(o.guidelines).map(g => typeof g === 'string' ? { name: g, point: '' } : { name: str(g.name), point: str(g.point) }).filter(g => g.name),
    safetyGoal: str(o.safetyGoal),
    lessons: str(o.lessons),
    severityCheck: str(o.severityCheck)
  };
}

function aiQuota_(s) {
  const limit = Number(s.AI_HOURLY_LIMIT) || 30;
  const cache = CacheService.getScriptCache();
  const k = 'ai_cnt_' + Utilities.formatDate(new Date(), TZ, 'yyyyMMddHH');
  const n = Number(cache.get(k) || 0) + 1;
  if (n > limit) throw new Error('เรียกใช้ AI ครบ ' + limit + ' ครั้งในชั่วโมงนี้แล้ว (ปรับได้ที่ AI_HOURLY_LIMIT) — กรุณาลองใหม่ภายหลัง');
  cache.put(k, String(n), 3700);
}

/** เรียกจากหน้าเว็บ: ให้ Claude ร่างการวิเคราะห์ RCA */
function aiAnalyzeRCA(token, irNo, notes) {
  const user = auth_(token, ['ADMIN', 'RM', 'DEPT']);
  const s = settings_();
  if (String(s.AI_ENABLED).toUpperCase() !== 'TRUE') throw new Error('ระบบปิดการใช้ AI อยู่ (ชีต Settings: AI_ENABLED)');
  const all = readAll_(SH.INC);
  const inc = all.find(x => normIr_(x.irNo) === normIr_(irNo));
  if (!inc) throw new Error('ไม่พบ IR ' + irNo);
  if (!canSee_(user, inc)) throw new Error('ไม่มีสิทธิ์');
  aiQuota_(s);
  const lists = lists_();
  const ctx = aiBuildPrompt_(inc, all, s, notes);
  // ภาษาไทยใช้ token มากกว่าอังกฤษ ~2–3 เท่า → RCA ต้องการเพดานสูง (จ่ายตามที่ใช้จริง ไม่ใช่ตามเพดาน)
  const r = callClaude_(aiSystemPrompt_(lists), ctx.prompt, s, Math.max(16000, Number(s.AI_MAX_TOKENS) || 0));
  const raw = aiParseJson_(r.text, r.stop);
  const out = aiNormalize_(raw, lists);
  out.truncated = !!raw._truncated;
  log_(user.username, 'AI_RCA', inc.irNo, r.model + ' in:' + (r.usage.input_tokens || 0) + ' out:' + (r.usage.output_tokens || 0) + (out.truncated ? ' (ตัดท้าย)' : ''));
  out.model = r.model;
  out.sentText = ctx.prompt;
  out.similarCount = ctx.similarCount;
  out.generatedAt = fmtDT_(new Date());
  return out;
}

/** เมนู: บันทึก API key ลง Script Properties */
function uiSetApiKey() {
  requireOwner_();
  const ui = SpreadsheetApp.getUi();
  const has = !!aiKey_();
  const p = ui.prompt('ตั้งค่า Claude API key',
    (has ? 'มี API key อยู่แล้ว — วาง key ใหม่เพื่อแทนที่ หรือพิมพ์ DELETE เพื่อลบ\n\n' : '') +
    'สร้าง key ได้ที่ Claude Console (platform.claude.com) → API Keys\nkey จะเก็บใน Script Properties ไม่แสดงในชีต', ui.ButtonSet.OK_CANCEL);
  if (p.getSelectedButton() !== ui.Button.OK) return;
  const v = p.getResponseText().trim();
  const props = PropertiesService.getScriptProperties();
  if (v.toUpperCase() === 'DELETE') { props.deleteProperty('CLAUDE_API_KEY'); ui.alert('ลบ API key แล้ว'); return; }
  if (!/^sk-ant-/.test(v)) { ui.alert('รูปแบบ key ไม่ถูกต้อง (ควรขึ้นต้นด้วย sk-ant-)'); return; }
  props.setProperty('CLAUDE_API_KEY', v);
  log_('admin', 'SET_AI_KEY', '', 'key ending ' + v.slice(-4));
  ui.alert('บันทึก API key แล้ว\nแนะนำให้กดเมนู "ทดสอบการเชื่อมต่อ Claude" ต่อ');
}

/** เมนู: ทดสอบเรียก Claude */
function aiTest() {
  requireOwner_();
  const s = settings_();
  try {
    const r = callClaude_('ตอบสั้นที่สุด', 'ตอบว่า "เชื่อมต่อสำเร็จ" เท่านั้น', s, 50);
    safeAlert_('✅ ' + r.text.trim() + '\nโมเดล: ' + r.model);
  } catch (e) {
    safeAlert_('❌ เชื่อมต่อไม่สำเร็จ\n' + e.message);
  }
}

/* =========================================================================
 * 13) รายงาน / พิมพ์ / ส่งออก
 *     ผลลัพธ์เป็นโครงสร้างกลาง { title, subtitle, orientation, sections:[...] }
 *     section: {type:'table', title, columns, rows, foot?} | {type:'kv', title, items:[[k,v]]}
 *              | {type:'text', title?, text} | {type:'sign'} | {type:'pagebreak'}
 * ========================================================================= */
const MONTHS_TH = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
const MONTHS_TH_S = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];

function getReport(token, p) {
  const user = auth_(token);
  return buildReport_(user, p || {});
}

/** สร้างรายงานเป็น Google Sheet ใหม่ (สำรองกรณีเบราว์เซอร์บล็อกการดาวน์โหลด) */
function exportReportSheet(token, p) {
  const user = auth_(token, ['ADMIN', 'RM']);
  const rep = buildReport_(user, p || {});
  const ss = SpreadsheetApp.create(rep.title + ' ' + Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HHmm'));
  const sh = ss.getSheets()[0];
  sh.setName('รายงาน');
  const grid = [[rep.title], [rep.subtitle || ''], ['พิมพ์เมื่อ ' + fmtDT_(new Date()) + ' โดย ' + user.displayName], ['']];
  const heads = [];
  rep.sections.forEach(sec => {
    if (sec.type === 'table') {
      if (sec.title) grid.push([sec.title]);
      heads.push(grid.length + 1); grid.push(sec.columns.slice());
      sec.rows.forEach(r => grid.push(r.slice()));
      if (sec.foot) grid.push(sec.foot.slice());
      grid.push(['']);
    } else if (sec.type === 'kv') {
      if (sec.title) grid.push([sec.title]);
      sec.items.forEach(it => grid.push([it[0], it[1]]));
      grid.push(['']);
    } else if (sec.type === 'text') {
      if (sec.title) grid.push([sec.title]);
      grid.push([sec.text]); grid.push(['']);
    }
  });
  const w = Math.max.apply(null, grid.map(r => r.length));
  const vals = grid.map(r => { const x = r.map(v => v === null || v === undefined ? '' : (typeof v === 'number' ? v : "'" + String(v).replace(/^'/, ''))); while (x.length < w) x.push(''); return x; });
  sh.getRange(1, 1, vals.length, w).setValues(vals);
  sh.getRange(1, 1).setFontSize(14).setFontWeight('bold');
  heads.forEach(r => sh.getRange(r, 1, 1, w).setFontWeight('bold').setBackground('#E8EDF8'));
  sh.setFrozenRows(0);
  log_(user.username, 'EXPORT_SHEET', p.type || '', ss.getId());
  return ss.getUrl();
}

function buildReport_(user, p) {
  const s = settings_();
  const type = p.type || 'incidents';
  const year = Number(p.year) || (new Date().getFullYear() + 543);
  const month = p.month === '' || p.month === undefined || p.month === null ? null : Number(p.month); // 1-12
  const mask = p.mask !== false && p.mask !== 'false';
  const allInc = readAll_(SH.INC).filter(r => canSee_(user, r));
  const rcaMap = {}; readAll_(SH.RCA).forEach(r => rcaMap[normIr_(r.irNo)] = r);
  const capa = readAll_(SH.CAPA).filter(a => user.role !== 'DEPT' || inDepts_(user, a.ownerDept) || canSeeIr_(user, a.irNo, allInc));
  const periodTxt = 'ปี ' + year + (month ? ' เดือน' + MONTHS_TH[month - 1] : '');
  const inPeriod = r => yearOf_(r) === year && (!month || monthOf_(r) === month - 1);
  const filt = rows => rows.filter(r =>
    (!p.category || r.riskCategory === p.category) &&
    (!p.group || r.riskGroup === p.group) &&
    (!p.dept || r.reportDept === p.dept || splitList_(r.respDepts).indexOf(p.dept) >= 0) &&
    (!p.status || (p.status === 'OPEN' ? r.status !== 'ปิดเรื่อง' : r.status === p.status)) &&
    (!p.harm || r.harmClass === p.harm) &&
    (!p.severe || (splitList_(s.RCA_LEVELS).indexOf(String(r.severity).toUpperCase()) >= 0)));
  const filtTxt = () => [p.category && 'ประเภท ' + p.category, p.group && 'กลุ่ม' + p.group, p.dept && 'แผนก ' + p.dept,
    p.status && 'สถานะ ' + (p.status === 'OPEN' ? 'ยังไม่ปิดเรื่อง' : p.status), p.harm && p.harm, p.severe && 'เฉพาะระดับรุนแรง'].filter(Boolean).join(' • ');
  const desc = r => mask ? deidentify_(r.description) : String(r.description);
  const mtxt = v => mask ? deidentify_(v) : String(v || '');
  const sortIr = (a, b) => (a.incidentDate - b.incidentDate) || (irNum_(a.irNo) - irNum_(b.irNo));
  const sum = arr => arr.reduce((a, b) => a + b, 0);
  const pct = (a, b) => b ? Math.round(a * 1000 / b) / 10 + '%' : '-';
  const crossTab = (title, keys, rows, fn) => {
    const data = keys.map(k => { const m = new Array(12).fill(0); rows.forEach(r => { if (fn(r, k)) m[monthOf_(r)]++; }); return [k].concat(m).concat([sum(m)]); })
      .filter(r => r[13] > 0 || p.showZero);
    const foot = ['รวม'].concat(MONTHS_TH_S.map((_, i) => sum(data.map(r => r[i + 1])))).concat([sum(data.map(r => r[13]))]);
    return { type: 'table', title: title, columns: ['รายการ'].concat(MONTHS_TH_S).concat(['รวม']), rows: data, foot: foot, numeric: true };
  };
  const capaRows = list => list.map(a => [a.actionId, a.irNo || a.riskId || '', a.action, a.actionType, String(a.strength || '').split(' ')[0],
    a.ownerDept, a.ownerName, fmtD_(a.dueDate), a.status, fmtD_(a.completedAt), a.effectiveness]);
  const CAPA_COLS = ['ID', 'IR/Risk', 'มาตรการ', 'ประเภท', 'ระดับ', 'แผนก', 'ผู้รับผิดชอบ', 'กำหนด', 'สถานะ', 'วันที่เสร็จ', 'ประสิทธิผล'];
  const CAPA_W = [6.5, 6.5, 27, 8, 7.5, 8.5, 8, 6.5, 7, 6.5, 8];            // % ความกว้างคอลัมน์ (รวม 100)
  const CAPA_W12 = [6, 6, 25, 7.5, 7, 8, 7.5, 6.5, 7, 6.5, 7.5, 5.5];
  // หน้าจอรุ่นใหม่: คอลัมน์สั้นไม่ตัดบรรทัด คอลัมน์ "มาตรการ" ขยายรับพื้นที่ที่เหลือ (widths ใช้กับหน้าจอรุ่นเก่า)
  const CAPA_FMT = { grow: 2, growMin: 170, nowrap: [0, 1, 4, 7, 9] };
  const CAPA_FMT12 = { grow: 2, growMin: 170, nowrap: [0, 1, 4, 7, 9, 11] };
  const today = startOfDay_(new Date());

  /* ---------- 1) ทะเบียนอุบัติการณ์ (ทั้งหมด / แยกเดือน / แยกประเภท) ---------- */
  if (type === 'incidents') {
    const rows = filt(allInc.filter(inPeriod)).sort(sortIr);
    const compact = p.compact === true || p.compact === 'true';
    const cut = (t, n) => { t = String(t || ''); return compact && t.length > n ? t.slice(0, n) + '…' : t; };
    const cols = ['IR', 'วันที่', 'เวร', 'แผนกที่รายงาน', 'รายละเอียดเหตุการณ์'].concat(compact ? [] : ['การแก้ไขเบื้องต้น'])
      .concat(['ประเภทเหตุการณ์', 'ประเภทความเสี่ยง', 'ระดับ', 'Near miss/Miss', 'แผนกที่ต้องแก้ไข', 'สถานะ', 'RCA']).concat(mask ? [] : ['HN']);
    const widths = [7, 8, 5, 7, compact ? 28 : 20].concat(compact ? [] : [11]).concat([compact ? 10 : 8, 7, 5, 5, 8, 6, 4]).concat(mask ? [] : [6]);
    const toRow = r => [r.irNo, fmtD_(r.incidentDate), r.shift, r.reportDept, cut(desc(r), 220)].concat(compact ? [] : [mtxt(r.immediateAction)])
      .concat([cut(r.eventTypes, 60), r.riskCategory, String(r.severity), r.harmClass, r.respDepts, r.status,
      r.rcaRequired ? (rcaMap[normIr_(r.irNo)] ? 'ทำแล้ว' : 'ค้าง') : '-']).concat(mask ? [] : [r.hn]);
    const nm = rows.filter(r => r.harmClass === 'Near miss').length;
    const sections = [{ type: 'kv', title: 'สรุป', items: [['จำนวนรายงาน', rows.length + ' รายการ'],
      ['ความเสี่ยงทางคลินิก / ทั่วไป', rows.filter(r => r.riskGroup === 'คลินิก').length + ' / ' + rows.filter(r => r.riskGroup === 'ทั่วไป').length],
      ['Near miss : Miss', nm + ' : ' + (rows.length - nm) + ' (Near miss ' + pct(nm, rows.length) + ')'],
      ['ยังไม่ปิดเรื่อง', rows.filter(r => r.status !== 'ปิดเรื่อง').length + ' รายการ']] }];
    const by = p.groupBy || '';
    const keyFn = {
      month: r => [monthOf_(r), 'เดือน' + MONTHS_TH[monthOf_(r)] + ' ' + yearOf_(r)],
      category: r => [r.riskCategory || 'ไม่ระบุ', 'ประเภทความเสี่ยง: ' + (r.riskCategory || 'ไม่ระบุ')],
      severity: r => [String(r.severity), 'ระดับความรุนแรง ' + sevLabel_(r.severity)],
      dept: r => [r.reportDept || 'ไม่ระบุ', 'แผนกที่รายงาน: ' + (r.reportDept || 'ไม่ระบุ')],
      eventType: null
    }[by];
    if (by === 'eventType') {
      const types = {}; rows.forEach(r => (splitList_(r.eventTypes).length ? splitList_(r.eventTypes) : ['ไม่ระบุ']).forEach(t => (types[t] = types[t] || []).push(r)));
      Object.keys(types).sort().forEach(t => sections.push({ type: 'table', title: 'ประเภทเหตุการณ์: ' + t + ' (' + types[t].length + ' รายการ)', columns: cols, widths: widths, rows: types[t].map(toRow) }));
    } else if (keyFn) {
      const g = {}, order = [];
      rows.forEach(r => { const k = keyFn(r); if (!g[k[0]]) { g[k[0]] = { label: k[1], rows: [] }; order.push(k[0]); } g[k[0]].rows.push(r); });
      order.sort((a, b) => (typeof a === 'number' ? a - b : String(a).localeCompare(String(b), 'th')));
      order.forEach(k => sections.push({ type: 'table', title: g[k].label + ' (' + g[k].rows.length + ' รายการ)', columns: cols, widths: widths, rows: g[k].rows.map(toRow) }));
    } else {
      sections.push({ type: 'table', title: 'รายการอุบัติการณ์', columns: cols, widths: widths, rows: rows.map(toRow) });
    }
    return { title: 'ทะเบียนรายงานอุบัติการณ์', subtitle: [periodTxt, filtTxt()].filter(Boolean).join(' • '), orientation: 'landscape', sections: sections, hospital: s.HOSPITAL_NAME };
  }

  /* ---------- 2) สรุปสถิติ แยกเดือน × ประเภท ---------- */
  if (type === 'summary') {
    const rows = filt(allInc.filter(r => yearOf_(r) === year));
    const L = lists_();
    const nmM = new Array(12).fill(0), msM = new Array(12).fill(0);
    rows.forEach(r => { if (r.harmClass === 'Near miss') nmM[monthOf_(r)]++; else if (r.harmClass === 'Miss') msM[monthOf_(r)]++; });
    return { title: 'สรุปสถิติอุบัติการณ์ แยกรายเดือนและประเภท', subtitle: ['ปี ' + year, filtTxt()].filter(Boolean).join(' • '), orientation: 'landscape', hospital: s.HOSPITAL_NAME,
      sections: [
        crossTab('1. กลุ่มความเสี่ยง', ['คลินิก', 'ทั่วไป'], rows, (r, k) => r.riskGroup === k),
        { type: 'table', title: '2. Near miss / Miss', columns: ['รายการ'].concat(MONTHS_TH_S).concat(['รวม']), numeric: true,
          rows: [['Near miss'].concat(nmM).concat([sum(nmM)]), ['Miss'].concat(msM).concat([sum(msM)])],
          foot: ['% Near miss'].concat(nmM.map((v, i) => pct(v, v + msM[i]))).concat([pct(sum(nmM), sum(nmM) + sum(msM))]) },
        crossTab('3. ประเภทความเสี่ยง', L['ประเภทความเสี่ยง'], rows, (r, k) => r.riskCategory === k),
        crossTab('4. ระดับความรุนแรง', SEVERITY.clinical.concat(SEVERITY.general).map(x => x.label), rows, (r, k) => String(r.severity).toUpperCase() === k.split(' ')[0]),
        crossTab('5. ประเภทเหตุการณ์', L['ประเภทเหตุการณ์'], rows, (r, k) => splitList_(r.eventTypes).indexOf(k) >= 0),
        crossTab('6. 2P Safety Goals', L['2P Safety Goals'], rows, (r, k) => r.safetyGoal === k),
        crossTab('7. แผนกที่ต้องแก้ไข', L['แผนก'], rows, (r, k) => splitList_(r.respDepts).indexOf(k) >= 0),
        crossTab('8. แผนกที่รายงาน', L['แผนก'], rows, (r, k) => r.reportDept === k),
        { type: 'text', text: 'หมายเหตุ: ประเภทเหตุการณ์และแผนกที่ต้องแก้ไขเลือกได้หลายรายการต่อ 1 รายงาน ผลรวมของตาราง 5 และ 7 จึงอาจมากกว่าจำนวนรายงาน' }
      ] };
  }

  /* ---------- 3) แบบรายงานรายฉบับ (เลือกเลข IR) ---------- */
  if (type === 'ir') {
    const wanted = parseIrList_(p.irList);
    if (!wanted.length) throw new Error('กรุณาระบุเลข IR เช่น 1346 หรือ 1300-1310 หรือ No.1301, No.1305');
    if (wanted.length > 60) throw new Error('เลือกได้ครั้งละไม่เกิน 60 ฉบับ');
    const map = {}; allInc.forEach(r => map[normIr_(r.irNo)] = r);
    const sections = [], missing = [];
    wanted.forEach((n, idx) => {
      const r = map[String(n)];
      if (!r) { missing.push(n); return; }
      const rca = rcaMap[normIr_(r.irNo)];
      const acts = capa.filter(a => normIr_(a.irNo) === normIr_(r.irNo));
      if (sections.length) sections.push({ type: 'pagebreak' });
      sections.push({ type: 'kv', title: 'แบบรายงานอุบัติการณ์ ' + r.irNo, items: [
        ['วันที่/เวลาเกิดเหตุ', [fmtD_(r.incidentDate), r.incidentTime, r.shift].filter(Boolean).join(' ')],
        ['วันที่รายงาน', fmtDT_(r.createdAt)], ['แผนกที่รายงาน', r.reportDept], ['ผู้รายงาน', (mask ? '' : r.reporterName) || (mask ? '(ปิดบัง)' : '-')],
        ['สถานที่', r.location || '-'], ['ผู้ป่วย', [r.patientType, !mask && r.hn ? 'HN ' + r.hn : ''].filter(Boolean).join(' • ') || '-'],
        ['รายละเอียดเหตุการณ์', desc(r)], ['การแก้ไขเบื้องต้น', mtxt(r.immediateAction) || '-'],
        ['ประเภทเหตุการณ์', r.eventTypes], ['ประเภทความเสี่ยง', r.riskCategory + ' (' + r.riskGroup + ')'],
        ['ระดับความรุนแรง', sevLabel_(r.severity) + ' • ' + r.harmClass + (r.isSentinel ? ' • Sentinel event' : '')],
        ['2P Safety Goals', r.safetyGoal || '-'], ['แผนกที่ต้องแก้ไข', r.respDepts]] });
      sections.push({ type: 'kv', title: 'การทบทวนโดยทีมความเสี่ยง', items: [['สถานะ', r.status], ['ผู้ทบทวน', r.reviewer || '-'],
        ['ความเห็น/ข้อเสนอแนะ', mtxt(r.reviewNote) || '-'], ['กำหนดแล้วเสร็จ', fmtD_(r.dueDate)], ['วันที่ปิดเรื่อง', fmtD_(r.closedAt) || '-']] });
      if (rca) sections.push(rcaKv_(rca, mask));
      else if (r.rcaRequired) sections.push({ type: 'text', title: 'การวิเคราะห์หาสาเหตุราก (RCA)', text: 'ระดับนี้ต้องทำ RCA — ยังไม่ได้บันทึก' });
      if (acts.length) sections.push({ type: 'table', title: 'มาตรการแก้ไข/ป้องกัน (CAPA)', columns: CAPA_COLS, widths: CAPA_W, grow: CAPA_FMT.grow, growMin: CAPA_FMT.growMin, nowrap: CAPA_FMT.nowrap, rows: capaRows(acts) });
      sections.push({ type: 'sign' });
    });
    if (missing.length) sections.unshift({ type: 'text', text: 'ไม่พบหรือไม่มีสิทธิ์ดู: ' + missing.map(n => 'No.' + n).join(', ') });
    return { title: 'แบบรายงานอุบัติการณ์รายฉบับ', subtitle: (wanted.length - missing.length) + ' ฉบับ', orientation: 'portrait', sections: sections, hospital: s.HOSPITAL_NAME };
  }

  /* ---------- 4) รายงาน RCA ---------- */
  if (type === 'rca') {
    let rows = filt(allInc.filter(inPeriod)).filter(r => p.rcaScope === 'all' ? (r.rcaRequired || rcaMap[normIr_(r.irNo)]) : r.rcaRequired);
    if (p.rcaState === 'done') rows = rows.filter(r => rcaMap[normIr_(r.irNo)]);
    if (p.rcaState === 'pending') rows = rows.filter(r => !rcaMap[normIr_(r.irNo)]);
    rows.sort(sortIr);
    const req = rows.filter(r => r.rcaRequired), done = req.filter(r => rcaMap[normIr_(r.irNo)]);
    const sections = [{ type: 'kv', title: 'สรุป', items: [['ต้องทำ RCA (E–I, 3–5)', req.length + ' รายการ'], ['ทำแล้ว', done.length + ' รายการ (' + pct(done.length, req.length) + ')'],
      ['ค้าง', (req.length - done.length) + ' รายการ'], ['ใช้ AI ช่วยร่าง', rows.filter(r => rcaMap[normIr_(r.irNo)] && rcaMap[normIr_(r.irNo)].aiAssisted).length + ' รายการ']] },
    { type: 'table', title: 'รายการ', columns: ['IR', 'วันที่เกิดเหตุ', 'ระดับ', 'ประเภทความเสี่ยง', 'แผนกที่ต้องแก้ไข', 'สถานะ IR', 'RCA', 'วันที่ทำ RCA', 'สาเหตุราก (ย่อ)', 'CAPA เสร็จ/ทั้งหมด'],
      rows: rows.map(r => { const x = rcaMap[normIr_(r.irNo)]; const acts = capa.filter(a => normIr_(a.irNo) === normIr_(r.irNo));
        return [r.irNo, fmtD_(r.incidentDate), String(r.severity), r.riskCategory, r.respDepts, r.status, x ? 'ทำแล้ว' : 'ค้าง', x ? fmtD_(x.rcaDate) : '-',
          x ? String(x.rootCauses).slice(0, 160) : '-', acts.filter(a => a.status === 'เสร็จสิ้น').length + '/' + acts.length]; }) }];
    if (p.detail !== false && p.detail !== 'false') {
      rows.filter(r => rcaMap[normIr_(r.irNo)]).forEach(r => {
        sections.push({ type: 'pagebreak' });
        sections.push({ type: 'kv', title: 'RCA ' + r.irNo + ' — ' + r.riskCategory + ' ระดับ ' + r.severity, items: [['วันที่เกิดเหตุ', fmtD_(r.incidentDate)],
          ['แผนกที่ต้องแก้ไข', r.respDepts], ['สรุปเหตุการณ์', desc(r)]] });
        sections.push(rcaKv_(rcaMap[normIr_(r.irNo)], mask));
        const acts = capa.filter(a => normIr_(a.irNo) === normIr_(r.irNo));
        if (acts.length) sections.push({ type: 'table', title: 'มาตรการแก้ไข/ป้องกัน', columns: CAPA_COLS, widths: CAPA_W, grow: CAPA_FMT.grow, growMin: CAPA_FMT.growMin, nowrap: CAPA_FMT.nowrap, rows: capaRows(acts) });
      });
    }
    return { title: 'รายงานการวิเคราะห์หาสาเหตุราก (RCA)', subtitle: [periodTxt, filtTxt()].filter(Boolean).join(' • '), orientation: 'landscape', sections: sections, hospital: s.HOSPITAL_NAME };
  }

  /* ---------- 5) ติดตามมาตรการ CAPA ---------- */
  if (type === 'capa') {
    const over = a => a.status !== 'เสร็จสิ้น' && a.status !== 'ยกเลิก' && a.dueDate instanceof Date && a.dueDate < today;
    let rows = capa.filter(a => !p.dept || a.ownerDept === p.dept);
    if (p.capaState === 'open') rows = rows.filter(a => a.status !== 'เสร็จสิ้น' && a.status !== 'ยกเลิก');
    if (p.capaState === 'overdue') rows = rows.filter(over);
    if (p.capaState === 'done') rows = rows.filter(a => a.status === 'เสร็จสิ้น');
    rows.sort((a, b) => (a.dueDate || 0) - (b.dueDate || 0));
    const depts = {}; capa.filter(a => !p.dept || a.ownerDept === p.dept).forEach(a => { const d = a.ownerDept || 'ไม่ระบุ'; depts[d] = depts[d] || [0, 0, 0, 0]; depts[d][0]++;
      if (a.status === 'เสร็จสิ้น') depts[d][1]++; else if (a.status !== 'ยกเลิก') depts[d][2]++; if (over(a)) depts[d][3]++; });
    const dr = Object.keys(depts).sort().map(d => [d].concat(depts[d]).concat([pct(depts[d][1], depts[d][0])]));
    return { title: 'รายงานติดตามมาตรการแก้ไข/ป้องกัน (CAPA)', subtitle: [{ open: 'ยังไม่เสร็จ', overdue: 'เกินกำหนด', done: 'เสร็จแล้ว' }[p.capaState] || 'ทั้งหมด', p.dept].filter(Boolean).join(' • '),
      orientation: 'landscape', hospital: s.HOSPITAL_NAME, sections: [
        { type: 'table', title: 'สรุปรายแผนก', columns: ['แผนก', 'ทั้งหมด', 'เสร็จ', 'ยังไม่เสร็จ', 'เกินกำหนด', '% เสร็จ'], rows: dr, numeric: true,
          foot: ['รวม', sum(dr.map(r => r[1])), sum(dr.map(r => r[2])), sum(dr.map(r => r[3])), sum(dr.map(r => r[4])), pct(sum(dr.map(r => r[2])), sum(dr.map(r => r[1])))] },
        { type: 'table', title: 'รายการมาตรการ (' + rows.length + ')', columns: CAPA_COLS.concat(['เกินกำหนด']), widths: CAPA_W12, grow: CAPA_FMT12.grow, growMin: CAPA_FMT12.growMin, nowrap: CAPA_FMT12.nowrap, rows: capaRows(rows).map((x, i) => x.concat([over(rows[i]) ? 'เกิน' : ''])) }] };
  }

  /* ---------- 6) ตัวชี้วัด ---------- */
  if (type === 'kpi') {
    const rcaSet = rcaDoneSet_();
    const allForKpi = user.role === 'DEPT' ? allInc : readAll_(SH.INC);
    const cur = computeKpis_(allForKpi, year, rcaSet, capa, s), prev = computeKpis_(allForKpi, year - 1, rcaSet, capa, s);
    const v = k => k.value === null ? '-' : k.value + (k.unit === '%' ? '%' : k.unit ? ' ' + k.unit : '');
    return { title: 'รายงานตัวชี้วัดระบบบริหารความเสี่ยง', subtitle: 'ปี ' + year + ' เทียบกับปี ' + (year - 1) + (user.role === 'DEPT' ? ' • เฉพาะ ' + user.dept : ''), orientation: 'portrait', hospital: s.HOSPITAL_NAME,
      sections: [{ type: 'table', columns: ['ข้อ', 'ตัวชี้วัด', 'เป้าหมาย', 'ปี ' + (year - 1), 'ปี ' + year, 'รายละเอียด', 'ผล'],
        rows: cur.map((k, i) => [k.no, k.name, k.target, v(prev[i]), v(k), k.detail, k.pass === null ? 'ไม่มีข้อมูล' : k.pass ? 'ผ่าน' : 'ไม่ผ่าน']) }] };
  }

  /* ---------- 7) ทะเบียนความเสี่ยง ---------- */
  if (type === 'register') {
    const reg = readAll_(SH.REG).filter(r => (user.role !== 'DEPT' || inDepts_(user, r.dept)) && (!p.dept || r.dept === p.dept) && r.status !== 'ยกเลิก')
      .sort((a, b) => Number(b.score) - Number(a.score));
    const grid = [5, 4, 3, 2, 1].map(I => ['ผลกระทบ ' + I].concat([1, 2, 3, 4, 5].map(L => reg.filter(r => Number(r.likelihood) === L && Number(r.impact) === I).length || '')));
    return { title: 'ทะเบียนความเสี่ยง (Risk Register)', subtitle: p.dept || 'ทุกแผนก', orientation: 'landscape', hospital: s.HOSPITAL_NAME, sections: [
      { type: 'table', title: 'Risk Matrix (จำนวนความเสี่ยง)', columns: ['', 'โอกาสเกิด 1', '2', '3', '4', '5'], rows: grid, numeric: true },
      { type: 'table', title: 'รายการความเสี่ยง (' + reg.length + ')', columns: ['ID', 'แผนก', 'ความเสี่ยง', 'ประเภท', 'สาเหตุ/ปัจจัยเสี่ยง', 'L', 'I', 'คะแนน', 'ระดับ', 'มาตรการควบคุมที่มี', 'มาตรการป้องกันเพิ่มเติม', 'ผู้รับผิดชอบ', 'ทบทวนถัดไป', 'สถานะ'],
        rows: reg.map(r => [r.riskId, r.dept, r.riskName, r.category, r.cause, r.likelihood, r.impact, r.score, r.level, r.controls, r.prevention, r.owner, fmtD_(r.reviewDate), r.status]) }] };
  }

  /* ---------- 8) สรุปรายแผนก ---------- */
  if (type === 'dept') {
    const rows = allInc.filter(inPeriod);
    const L = lists_()['แผนก'];
    const rcaReq = splitList_(s.RCA_LEVELS);
    const data = L.map(d => {
      const rep = rows.filter(r => r.reportDept === d), resp = rows.filter(r => splitList_(r.respDepts).indexOf(d) >= 0);
      const ca = capa.filter(a => a.ownerDept === d && a.status !== 'เสร็จสิ้น' && a.status !== 'ยกเลิก');
      return [d, rep.length, resp.length, resp.filter(r => r.riskGroup === 'คลินิก').length, resp.filter(r => r.riskGroup === 'ทั่วไป').length,
        resp.filter(r => rcaReq.indexOf(String(r.severity).toUpperCase()) >= 0).length, resp.filter(r => r.status !== 'ปิดเรื่อง').length,
        resp.filter(r => r.status !== 'ปิดเรื่อง' && r.dueDate instanceof Date && r.dueDate < today).length, ca.length];
    }).filter(r => r.slice(1).some(x => x > 0));
    const foot = ['รวม'].concat([1, 2, 3, 4, 5, 6, 7, 8].map(i => sum(data.map(r => r[i]))));
    return { title: 'สรุปอุบัติการณ์รายแผนก', subtitle: periodTxt, orientation: 'landscape', hospital: s.HOSPITAL_NAME, sections: [
      { type: 'table', columns: ['แผนก', 'เป็นผู้รายงาน', 'ต้องแก้ไข', 'คลินิก', 'ทั่วไป', 'ระดับรุนแรง', 'ยังไม่ปิด', 'เกินกำหนด', 'CAPA ค้าง'], rows: data, foot: foot, numeric: true },
      { type: 'text', text: 'หมายเหตุ: 1 รายงานอาจมีหลายแผนกที่ต้องแก้ไข "ระดับรุนแรง" = ระดับที่ต้องทำ RCA (' + rcaReq.join(', ') + ')' }] };
  }
  if (type === 'meeting') return meetingPack_(user, year, month || (new Date().getMonth() + 1), mask, s);
  throw new Error('ไม่รู้จักประเภทรายงาน ' + type);
}

function canSeeIr_(user, irNo, allInc) {
  if (!irNo) return false;
  return allInc.some(r => normIr_(r.irNo) === normIr_(irNo));
}

function rcaKv_(x, mask) {
  const t = v => mask ? deidentify_(v) : String(v || '');
  return { type: 'kv', title: 'การวิเคราะห์หาสาเหตุราก (RCA)', items: [['วันที่ทำ RCA', fmtD_(x.rcaDate)], ['ทีมวิเคราะห์', x.team || '-'],
    ['ลำดับเหตุการณ์', t(x.timeline) || '-'], ['หมวดสาเหตุ (Fishbone)', x.rootCategories || '-'], ['5 Whys', t(x.fiveWhys) || '-'],
    ['สาเหตุราก', t(x.rootCauses)], ['ปัจจัยเอื้อ', t(x.contributing) || '-'], ['บทเรียน', t(x.lessons) || '-'],
    ['ผู้บันทึก', (x.createdBy || '-') + (x.aiAssisted ? ' • AI ช่วยร่าง: ' + x.aiAssisted : '')]] };
}

/** "1346", "No.1300-No.1310", "1301, 1305 1307" → [1346, 1300..1310, ...] */
function parseIrList_(txt) {
  const out = [], seen = {};
  String(txt || '').split(/[,\s]+/).filter(Boolean).forEach(tok => {
    const m = tok.match(/^(?:no\.?)?(\d+)(?:-(?:no\.?)?(\d+))?$/i);
    if (!m) return;
    let a = Number(m[1]), b = m[2] ? Number(m[2]) : a;
    if (b < a) { const t = a; a = b; b = t; }
    if (b - a > 200) b = a + 200;
    for (let n = a; n <= b; n++) if (!seen[n]) { seen[n] = 1; out.push(n); }
  });
  return out;
}

/* =========================================================================
 * 14) ทะเบียนอุบัติการณ์สาธารณะ (พนักงานดูได้โดยไม่ต้องล็อกอิน)
 *     - ไม่แสดงผู้รายงาน, HN, ความเห็นทีม, RCA
 *     - ปิดบังชื่อบุคคล/HN ในข้อความ (PUBLIC_MASK) และค้นหาได้เฉพาะข้อความที่ปิดบังแล้ว
 * ========================================================================= */
function publicGuard_(s) {
  if (String(s.PUBLIC_REGISTER).toUpperCase() === 'FALSE') throw new Error('ระบบปิดการแสดงทะเบียนอุบัติการณ์สำหรับพนักงาน');
  return String(s.PUBLIC_MASK).toUpperCase() !== 'FALSE';
}

function getPublicIncidents(f) {
  publicGuard_(settings_());
  return cachedResult_('pub', [f || {}], () => getPublicIncidentsCore_(f));
}
function getPublicIncidentsCore_(f) {
  const s = settings_();
  const mask = publicGuard_(s);
  f = f || {};
  const txt = v => mask ? deidentify_(v) : String(v || '');
  let rows = readAll_(SH.INC);
  if (f.year) rows = rows.filter(r => yearOf_(r) === Number(f.year));
  if (f.month) rows = rows.filter(r => monthOf_(r) === Number(f.month) - 1);
  if (f.category) rows = rows.filter(r => r.riskCategory === f.category);
  if (f.status === 'OPEN') rows = rows.filter(r => r.status !== 'ปิดเรื่อง');
  else if (f.status === 'CLOSED') rows = rows.filter(r => r.status === 'ปิดเรื่อง');
  if (f.dept) rows = rows.filter(r => r.reportDept === f.dept || splitList_(r.respDepts).indexOf(f.dept) >= 0);
  const q = String(f.q || '').trim().toLowerCase();
  let list = rows.map(r => ({ r: r, d: txt(r.description) }));
  if (q) list = list.filter(x => [x.r.irNo, x.d, x.r.riskCategory, x.r.eventTypes, x.r.respDepts, x.r.reportDept].join(' ').toLowerCase().indexOf(q) >= 0);
  list.sort((a, b) => irNum_(b.r.irNo) - irNum_(a.r.irNo));
  const offset = Number(f.offset) || 0, limit = Math.min(Number(f.limit) || 50, 100);
  return {
    total: list.length,
    rows: list.slice(offset, offset + limit).map(x => ({
      irNo: x.r.irNo, incidentDate: fmtD_(x.r.incidentDate), riskCategory: x.r.riskCategory, severity: String(x.r.severity),
      status: x.r.status, respDepts: x.r.respDepts, harmClass: x.r.harmClass,
      summary: x.d.replace(/\s+/g, ' ').slice(0, 160)
    }))
  };
}

function getPublicIncident(irNo) {
  const s = settings_();
  const mask = publicGuard_(s);
  const txt = v => mask ? deidentify_(v) : String(v || '');
  const r = readAll_(SH.INC).find(x => normIr_(x.irNo) === normIr_(irNo));
  if (!r) throw new Error('ไม่พบ IR ' + irNo);
  return {
    irNo: r.irNo, incidentDate: fmtD_(r.incidentDate), incidentTime: r.incidentTime, shift: r.shift, createdAt: fmtDT_(r.createdAt),
    reportDept: r.reportDept, location: r.location, patientType: r.patientType,
    description: txt(r.description), immediateAction: txt(r.immediateAction),
    eventTypes: r.eventTypes, respDepts: r.respDepts, riskCategory: r.riskCategory, riskGroup: r.riskGroup,
    severity: String(r.severity), harmClass: r.harmClass, safetyGoal: r.safetyGoal, status: r.status, masked: mask
  };
}

/* =========================================================================
 * 15) Web Push แจ้งเตือนผ่าน Firebase Cloud Messaging (FCM HTTP v1)
 *     - หน้าเว็บ (GitHub Pages) ขอ token จาก Firebase แล้วส่งมาเก็บในชีต PushTokens
 *     - ฝั่งนี้ส่งข้อความผ่าน FCM โดยใช้กุญแจบัญชีบริการ (service account)
 *       ที่เก็บใน Script Properties (FCM_SERVICE_ACCOUNT) — ไม่อยู่ในชีต/ไม่อยู่บน GitHub
 *     - ข้อความแจ้งเตือนไม่มี HN ชื่อบุคคล หรือรายละเอียดเหตุการณ์ (แสดงบนหน้าจอล็อกได้)
 * ========================================================================= */
const FCM_SCOPE = 'https://www.googleapis.com/auth/firebase.messaging';
const FCM_TOKEN_URL = 'https://oauth2.googleapis.com/token';

function fcmCred_() {
  const raw = PropertiesService.getScriptProperties().getProperty('FCM_SERVICE_ACCOUNT');
  if (!raw) return null;
  try {
    const j = JSON.parse(raw);
    return (j.client_email && j.private_key && j.project_id) ? j : null;
  } catch (e) { return null; }
}
function pushReady_(s) { return String((s || settings_()).PUSH_ENABLED).toUpperCase() !== 'FALSE' && !!fcmCred_(); }
function pushOn_(s, key) { return pushReady_(s) && String(s[key]).toUpperCase() !== 'FALSE'; }
function b64url_(x) { return Utilities.base64EncodeWebSafe(x).replace(/=+$/, ''); }

/** ขอ OAuth access token ด้วย JWT ที่ลงนามด้วยกุญแจบัญชีบริการ (RS256) — เก็บในแคช 50 นาที */
function fcmAccessToken_() {
  const cache = CacheService.getScriptCache();
  const hit = cache.get('fcm_at');
  if (hit) return hit;
  const c = fcmCred_();
  if (!c) throw new Error('ยังไม่ได้ตั้งค่ากุญแจ Firebase (เมนู ตั้งค่า Web Push)');
  const now = Math.floor(Date.now() / 1000);
  const head = b64url_(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = b64url_(JSON.stringify({ iss: c.client_email, scope: FCM_SCOPE, aud: FCM_TOKEN_URL, iat: now, exp: now + 3600 }));
  const sig = b64url_(Utilities.computeRsaSha256Signature(head + '.' + claim, c.private_key));
  const res = UrlFetchApp.fetch(FCM_TOKEN_URL, {
    method: 'post', muteHttpExceptions: true,
    payload: { grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: head + '.' + claim + '.' + sig }
  });
  if (res.getResponseCode() !== 200) throw new Error('ขอสิทธิ์ Firebase ไม่สำเร็จ (' + res.getResponseCode() + '): ' + res.getContentText().slice(0, 200));
  const at = JSON.parse(res.getContentText()).access_token;
  cache.put('fcm_at', at, 3000);
  return at;
}

/** อุปกรณ์ที่รับแจ้งเตือน + ข้อมูลผู้ใช้ปัจจุบัน (บทบาท/แผนกอ่านจากชีต Users ทุกครั้ง) */
function pushTargets_(filter) {
  const users = {};
  readAll_(SH.USERS).forEach(u => {
    if (String(u.active).toUpperCase() === 'FALSE') return;
    users[String(u.username).trim().toLowerCase()] = { username: u.username, role: String(u.role).toUpperCase(), dept: String(u.dept || '').trim() };
  });
  const seen = {};
  return readAll_(SH.PUSH).filter(t => {
    if (String(t.active).toUpperCase() === 'FALSE' || !t.token || seen[t.token]) return false;
    const u = users[String(t.username).trim().toLowerCase()];
    if (!u || !filter(u)) return false;
    t.user = u; seen[t.token] = 1;
    return true;
  });
}
function isRmRole_(u) { return u.role === 'ADMIN' || u.role === 'RM'; }

/**
 * ส่งข้อความถึงหลายอุปกรณ์ — msg: {title, body, link?, tag?, urgent?, irNo?}
 * ใช้ข้อความแบบ data แล้วให้ service worker แสดงเอง (ควบคุมการกด/ไอคอนได้ทุกเบราว์เซอร์)
 * token ที่ FCM แจ้งว่าใช้ไม่ได้แล้วจะถูกปิดอัตโนมัติ
 */
function sendPush_(targets, msg, s) {
  const out = { sent: 0, failed: 0, removed: 0 };
  if (!targets.length) return out;
  s = s || settings_();
  const c = fcmCred_();
  const at = fcmAccessToken_();
  const url = 'https://fcm.googleapis.com/v1/projects/' + encodeURIComponent(c.project_id) + '/messages:send';
  const site = String(s.PUSH_SITE_URL || '').trim();
  const link = msg.link || (site ? site + (msg.irNo ? '#ir=' + encodeURIComponent(msg.irNo) : '') : '');
  const data = {
    title: String(msg.title || '').slice(0, 80), body: String(msg.body || '').slice(0, 240), link: link,
    tag: String(msg.tag || msg.irNo || 'rm'), urgent: msg.urgent ? '1' : '0', irNo: String(msg.irNo || '')
  };
  const reqs = targets.map(t => ({
    url: url, method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { Authorization: 'Bearer ' + at },
    payload: JSON.stringify({ message: { token: t.token, data: data,
      webpush: { headers: { Urgency: msg.urgent ? 'high' : 'normal', TTL: msg.urgent ? '172800' : '86400' } } } })
  }));
  const dead = [];
  for (let i = 0; i < reqs.length; i += 50) {
    UrlFetchApp.fetchAll(reqs.slice(i, i + 50)).forEach((res, j) => {
      const code = res.getResponseCode();
      if (code === 200) { out.sent++; return; }
      out.failed++;
      const t = targets[i + j];
      let reason = 'HTTP ' + code;
      try {
        const e = JSON.parse(res.getContentText()).error || {};
        reason = (e.status || '') + ' ' + ((e.details || []).map(d => d.errorCode).filter(Boolean).join(',') || '') + ' ' + String(e.message || '').slice(0, 80);
        const codes = (e.details || []).map(d => d.errorCode);
        if (code === 404 || codes.indexOf('UNREGISTERED') >= 0 || codes.indexOf('SENDER_ID_MISMATCH') >= 0 ||
            (code === 400 && /registration token/i.test(e.message || ''))) dead.push(t);
      } catch (x) { /* ignore */ }
      t.lastError = reason.trim().slice(0, 200);
    });
  }
  if (dead.length) {
    dead.forEach(t => { t.active = false; writeRow_(SH.PUSH, t._row, t); });
    out.removed = dead.length;
  }
  return out;
}

/** เหตุการณ์: มีรายงานใหม่ → ทีม RM/ADMIN ทุกคน + หัวหน้าแผนกที่ต้องแก้ไข */
function pushNewIncident_(rec, s) {
  if (!rec || !pushOn_(s, 'PUSH_NEW_IR')) return;
  const depts = splitList_(rec.respDepts);
  const targets = pushTargets_(u => isRmRole_(u) || (u.role === 'DEPT' && depts.some(d => inDepts_(u, d))));
  const sentinel = rec.isSentinel === 'ใช่', rca = rec.rcaRequired === 'ใช่';
  const title = (sentinel ? '🚨 Sentinel ' : rca ? '⚠️ IR ใหม่ ' : '🆕 IR ใหม่ ') + rec.irNo + ' · ระดับ ' + rec.severity;
  const body = rec.riskCategory + ' • ' + (rec.harmClass || '') + '\nแผนกที่ต้องแก้ไข: ' + (rec.respDepts || '-') +
    (sentinel ? '\nเหตุการณ์ร้ายแรง — โปรดตรวจสอบทันที และดูแลบุคลากรที่เกี่ยวข้อง (Second victim)' : rca ? '\nต้องทำ RCA ภายใน ' + fmtD_(rec.dueDate) : '');
  const r = sendPush_(targets, { title: title, body: body, irNo: rec.irNo, urgent: sentinel || rca }, s);
  log_('system', 'PUSH_NEW', rec.irNo, JSON.stringify(r));
}

/** เหตุการณ์: สถานะเปลี่ยน → หัวหน้าแผนกที่ต้องแก้ไข (ไม่ส่งถึงผู้ที่เปลี่ยนเอง) */
function pushStatusChange_(r, oldStatus, actor, s) {
  if (!pushOn_(s, 'PUSH_STATUS')) return;
  const depts = splitList_(r.respDepts);
  const me = String(actor.username).toLowerCase();
  const targets = pushTargets_(u => u.role === 'DEPT' && depts.some(d => inDepts_(u, d)) && String(u.username).toLowerCase() !== me);
  if (!targets.length) return;
  const res = sendPush_(targets, {
    title: 'อัปเดต ' + r.irNo + ': ' + r.status,
    body: oldStatus + ' → ' + r.status + '\nโดย ' + (actor.displayName || actor.username) + ' • ' + r.riskCategory,
    irNo: r.irNo, tag: r.irNo + '-status'
  }, s);
  log_('system', 'PUSH_STATUS', r.irNo, JSON.stringify(res));
}

/** สรุปงานค้างทุกเช้า — ทีม RM เห็นทั้ง รพ. หัวหน้าแผนกเห็นเฉพาะแผนกตน */
function pushDigest_(s, pendingNew, rcaPending, overdue, capaOver, capaEval) {
  capaEval = capaEval || [];
  if (!pushOn_(s, 'PUSH_DIGEST')) return;
  const targets = pushTargets_(u => isRmRole_(u) || u.role === 'DEPT');
  const byUser = {};
  targets.forEach(t => { const k = t.user.username; (byUser[k] = byUser[k] || { u: t.user, list: [] }).list.push(t); });
  const inDept = (u) => (r) => anyDept_(u, r.respDepts);
  let total = { sent: 0, failed: 0, removed: 0 };
  Object.keys(byUser).forEach(k => {
    const u = byUser[k].u;
    const f = isRmRole_(u) ? (() => true) : inDept(u);
    const n = [pendingNew.filter(f).length, rcaPending.filter(f).length, overdue.filter(f).length,
      capaOver.filter(a => isRmRole_(u) || inDepts_(u, a.ownerDept)).length,
      capaEval.filter(a => isRmRole_(u) || inDepts_(u, a.ownerDept)).length];
    if (!n.some(x => x > 0)) return;
    const parts = [];
    if (n[0]) parts.push('IR ใหม่ยังไม่รับเรื่อง ' + n[0]);
    if (n[1]) parts.push('RCA ค้าง ' + n[1]);
    if (n[2]) parts.push('IR เกินกำหนด ' + n[2]);
    if (n[3]) parts.push('CAPA เกินกำหนด ' + n[3]);
    if (n[4]) parts.push('CAPA รอประเมินผล ' + n[4]);
    const r = sendPush_(byUser[k].list, {
      title: '☀️ งานความเสี่ยงวันนี้' + (isRmRole_(u) ? '' : ' • ' + u.dept), body: parts.join(' • '), tag: 'digest'
    }, s);
    Object.keys(total).forEach(x => total[x] += r[x]);
  });
  log_('system', 'PUSH_DIGEST', '', JSON.stringify(total));
}

/* ---------- API สำหรับหน้าเว็บ ---------- */

/** ลงทะเบียนอุปกรณ์นี้ให้รับแจ้งเตือนของผู้ใช้ที่ล็อกอินอยู่ */
function pushSubscribe(token, d) {
  const user = auth_(token, ['ADMIN', 'RM', 'DEPT']);
  d = d || {};
  const t = String(d.token || '').trim();
  if (!/^[\w:\-.]{20,4096}$/.test(t)) throw new Error('token การแจ้งเตือนไม่ถูกต้อง');
  const device = clean_(d.device).slice(0, 120);
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const now = new Date();
    const ex = readAll_(SH.PUSH).find(x => x.token === t);
    if (ex) {
      Object.assign(ex, { username: user.username, device: device || ex.device, lastSeen: now, active: true, lastError: '' });
      writeRow_(SH.PUSH, ex._row, ex);
    } else {
      append_(SH.PUSH, { token: t, username: user.username, device: device, createdAt: now, lastSeen: now, active: true, lastError: '' });
    }
    log_(user.username, 'PUSH_SUBSCRIBE', '', device);
  } finally { lock.releaseLock(); }
  return { ok: true, ready: pushReady_() };
}

/** ยกเลิกแจ้งเตือนบนอุปกรณ์นี้ (ใช้ได้แม้หมดเวลาเข้าสู่ระบบแล้ว — ผู้ถือ token เท่านั้นที่รู้ค่า) */
function pushUnsubscribe(fcmToken) {
  const t = String(fcmToken || '').trim();
  if (!t) return { ok: true };
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    readAll_(SH.PUSH).filter(x => x.token === t).forEach(x => { x.active = false; writeRow_(SH.PUSH, x._row, x); });
  } finally { lock.releaseLock(); }
  return { ok: true };
}

/** ส่งข้อความทดสอบถึงอุปกรณ์ของผู้ใช้เอง */
function pushTest(token, fcmToken) {
  const user = auth_(token, ['ADMIN', 'RM', 'DEPT']);
  const me = String(user.username).toLowerCase();
  const targets = pushTargets_(u => String(u.username).toLowerCase() === me)
    .filter(t => !fcmToken || t.token === fcmToken);
  if (!targets.length) throw new Error('อุปกรณ์นี้ยังไม่ได้ลงทะเบียนรับแจ้งเตือน');
  if (!pushReady_()) throw new Error('ผู้ดูแลระบบยังไม่ได้ตั้งค่ากุญแจ Firebase ในระบบ');
  return sendPush_(targets, { title: '🔔 ทดสอบการแจ้งเตือน', body: 'อุปกรณ์นี้รับแจ้งเตือนจากระบบบริหารความเสี่ยงได้แล้ว', tag: 'test' });
}

/** ประกาศจากคณะกรรมการ (ADMIN/RM) — target: ALL | DEPT | RM */
function pushBroadcast(token, d) {
  const user = auth_(token, ['ADMIN', 'RM']);
  d = d || {};
  const title = clean_(d.title).slice(0, 60), body = clean_(d.body).slice(0, 200);
  if (!title || !body) throw new Error('กรุณากรอกหัวข้อและข้อความ');
  const tg = String(d.target || 'ALL').toUpperCase();
  const targets = pushTargets_(u => tg === 'ALL' || (tg === 'DEPT' && u.role === 'DEPT') || (tg === 'RM' && isRmRole_(u)));
  if (!targets.length) throw new Error('ยังไม่มีอุปกรณ์ในกลุ่มนี้ที่เปิดรับแจ้งเตือน');
  const r = sendPush_(targets, { title: '📢 ' + title, body: body, tag: 'news-' + Date.now() });
  log_(user.username, 'PUSH_BROADCAST', tg, title + ' → ' + JSON.stringify(r));
  return r;
}

/* ---------- เมนูผู้ดูแล ---------- */
function uiSetFcmKey() {
  requireOwner_();
  const ui = SpreadsheetApp.getUi();
  const has = !!fcmCred_();
  const p = ui.prompt('ตั้งค่า Web Push (กุญแจบัญชีบริการ Firebase)',
    (has ? 'มีกุญแจอยู่แล้ว — วางกุญแจใหม่เพื่อแทนที่ หรือพิมพ์ DELETE เพื่อลบ\n\n' : '') +
    'Firebase Console → ⚙️ Project settings → Service accounts → Generate new private key\n' +
    'เปิดไฟล์ .json ที่ได้ แล้วคัดลอกข้อความทั้งหมดมาวางที่นี่ (กุญแจเก็บใน Script Properties ไม่แสดงในชีต)', ui.ButtonSet.OK_CANCEL);
  if (p.getSelectedButton() !== ui.Button.OK) return;
  const v = p.getResponseText().trim();
  const props = PropertiesService.getScriptProperties();
  if (v.toUpperCase() === 'DELETE') { props.deleteProperty('FCM_SERVICE_ACCOUNT'); CacheService.getScriptCache().remove('fcm_at'); ui.alert('ลบกุญแจแล้ว'); return; }
  let j;
  try { j = JSON.parse(v); } catch (e) { ui.alert('อ่านกุญแจไม่ได้ — ต้องคัดลอกข้อความทั้งไฟล์ .json ตั้งแต่ { ถึง }'); return; }
  if (j.type !== 'service_account' || !j.private_key || !j.client_email || !j.project_id) { ui.alert('ไฟล์นี้ไม่ใช่กุญแจบัญชีบริการ (service account) ของ Firebase'); return; }
  props.setProperty('FCM_SERVICE_ACCOUNT', JSON.stringify({ type: j.type, project_id: j.project_id, client_email: j.client_email, private_key: j.private_key }));
  CacheService.getScriptCache().remove('fcm_at');
  try { fcmAccessToken_(); } catch (e) { ui.alert('บันทึกแล้ว แต่ขอสิทธิ์ Firebase ไม่สำเร็จ:\n' + e.message); return; }
  log_('admin', 'SET_FCM_KEY', j.project_id, j.client_email);
  ui.alert('✅ บันทึกกุญแจ Firebase แล้ว (โปรเจกต์ ' + j.project_id + ')\nให้ผู้ใช้กดปุ่ม 🔔 บนหน้าเว็บเพื่อเปิดรับแจ้งเตือน');
}

function pushTestAdmins() {
  requireOwner_();
  try {
    const t = pushTargets_(u => u.role === 'ADMIN');
    if (!t.length) { safeAlert_('ยังไม่มีอุปกรณ์ของ ADMIN ที่เปิดรับแจ้งเตือน — เข้าสู่ระบบบนหน้าเว็บแล้วกดปุ่ม 🔔 ก่อน'); return; }
    const r = sendPush_(t, { title: '🔔 ทดสอบจากเมนูผู้ดูแล', body: 'Web Push ทำงานปกติ', tag: 'test' });
    safeAlert_('ส่งสำเร็จ ' + r.sent + ' เครื่อง • ไม่สำเร็จ ' + r.failed + ' • ปิด token ที่หมดอายุ ' + r.removed);
  } catch (e) { safeAlert_('❌ ' + e.message); }
}

/* =========================================================================
 * 16) จัดการผู้ใช้จากหน้าเว็บ (ADMIN)
 *     - แผนกต้องตรงกับรายการในชีต Lists (กันพิมพ์ผิด) — หัวหน้า 1 คนเลือกได้หลายแผนก
 *     - แก้สิทธิ์/รหัสผ่านแล้ว ผู้ใช้คนนั้นต้องเข้าสู่ระบบใหม่ทันที
 *     - กันล็อกตัวเองออก: ลดสิทธิ์/ปิดบัญชีตัวเองไม่ได้ และต้องมี ADMIN ที่ใช้งานอย่างน้อย 1 คน
 * ========================================================================= */
function isActive_(u) { return String(u.active).toUpperCase() !== 'FALSE'; }

function getUsers(token) {
  auth_(token, ['ADMIN']);
  const devices = {}, last = {};
  readAll_(SH.PUSH).forEach(t => { if (isActive_(t)) inc_(devices, String(t.username).toLowerCase()); });
  readAll_(SH.LOG).forEach(l => { if (l.action === 'LOGIN') last[String(l.user).toLowerCase()] = l.ts; });
  return readAll_(SH.USERS).map(u => {
    const k = String(u.username).toLowerCase();
    return { username: u.username, displayName: u.displayName || u.username, role: String(u.role).toUpperCase(),
      depts: splitList_(u.dept), email: u.email || '', active: isActive_(u), devices: devices[k] || 0, lastLogin: fmtDT_(last[k]) };
  }).sort((a, b) => (b.active - a.active) || a.role.localeCompare(b.role) || a.username.localeCompare(b.username));
}

function saveUser(token, d) {
  const me = auth_(token, ['ADMIN']);
  d = d || {};
  const username = String(d.username || '').trim();
  if (!/^[A-Za-z0-9._-]{3,30}$/.test(username)) throw new Error('ชื่อผู้ใช้ต้องเป็นภาษาอังกฤษ/ตัวเลข/จุด/ขีด 3–30 ตัว ไม่มีเว้นวรรค');
  const role = String(d.role || '').toUpperCase();
  if (['ADMIN', 'RM', 'DEPT'].indexOf(role) < 0) throw new Error('บทบาทต้องเป็น ADMIN, RM หรือ DEPT');
  const known = lists_()['แผนก'] || [];
  const depts = (Array.isArray(d.depts) ? d.depts : splitList_(d.depts)).map(clean_).filter(Boolean);
  const bad = depts.filter(x => known.indexOf(x) < 0);
  if (bad.length) throw new Error('ไม่พบแผนก "' + bad.join('", "') + '" ในชีต Lists');
  if (role === 'DEPT' && !depts.length) throw new Error('หัวหน้าแผนก (DEPT) ต้องเลือกอย่างน้อย 1 แผนก');
  const email = clean_(d.email);
  if (email && !splitList_(email).every(e => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e))) throw new Error('รูปแบบอีเมลไม่ถูกต้อง');
  const active = d.active !== false && String(d.active).toUpperCase() !== 'FALSE';
  const pw = d.password ? String(d.password) : '';
  if (pw && pw.length < 8) throw new Error('รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร');
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const users = readAll_(SH.USERS);
    const key = username.toLowerCase();
    const ex = users.find(u => String(u.username).trim().toLowerCase() === key);
    if (!ex && d.isNew === false) throw new Error('ไม่พบผู้ใช้ ' + username);
    if (ex && d.isNew === true) throw new Error('มีชื่อผู้ใช้ ' + username + ' อยู่แล้ว');
    if (!ex && !pw) throw new Error('ผู้ใช้ใหม่ต้องตั้งรหัสผ่าน');
    if (key === String(me.username).toLowerCase() && (role !== 'ADMIN' || !active)) throw new Error('ไม่สามารถลดสิทธิ์หรือปิดบัญชีของตัวเองได้');
    if (ex && String(ex.role).toUpperCase() === 'ADMIN' && isActive_(ex) && (role !== 'ADMIN' || !active) &&
        !users.some(u => u !== ex && String(u.role).toUpperCase() === 'ADMIN' && isActive_(u))) throw new Error('ต้องมี ADMIN ที่ใช้งานอยู่อย่างน้อย 1 คน');
    const rec = { username: ex ? ex.username : username, passwordHash: pw ? hash_(pw) : ex.passwordHash,
      displayName: clean_(d.displayName).slice(0, 80) || username, role: role, dept: depts.join(', '), email: email, active: active };
    if (ex) writeRow_(SH.USERS, ex._row, rec); else append_(SH.USERS, rec);
    if (ex) CacheService.getScriptCache().put('urev_' + key, String(Date.now()), 21600);
    log_(me.username, ex ? (pw ? 'UPDATE_USER+PW' : 'UPDATE_USER') : 'CREATE_USER', rec.username, role + ' ' + rec.dept + (active ? '' : ' (ปิดใช้งาน)'));
  } finally { lock.releaseLock(); }
  return getUsers(token);
}

/* =========================================================================
 * 17) ติดตาม RCA เชิงรุก + สรุปประจำสัปดาห์
 * ========================================================================= */
const DAY_MS = 86400000;
function sameDay_(a, b) { return a instanceof Date && b instanceof Date && fmtD_(a) === fmtD_(b); }

/** เตือนตามจำนวนวันที่ผ่านไป (ค่าตั้ง RCA_REMIND_DAYS) + เกินกำหนดเตือนทุก 7 วัน + วันก่อนนัดประชุม */
function rcaReminders_(s, pending, today) {
  const marks = splitList_(s.RCA_REMIND_DAYS || '7,20,28').map(Number);
  const total = Number(s.RCA_DUE_DAYS) || 30;
  const tomorrow = new Date(today.getTime() + DAY_MS);
  const out = [];
  pending.forEach(r => {
    if (r.source === 'Legacy' || !(r.dueDate instanceof Date)) return;
    const left = Math.round((startOfDay_(r.dueDate) - today) / DAY_MS);
    const elapsed = total - left;
    const why = [];
    if (marks.indexOf(elapsed) >= 0) why.push(left > 0 ? 'เหลือ ' + left + ' วัน' : 'ครบกำหนดวันนี้');
    else if (left === 0) why.push('ครบกำหนดวันนี้');
    else if (left < 0 && (-left) % 7 === 0) why.push('เกินกำหนด ' + (-left) + ' วัน');
    if (sameDay_(r.rcaMeeting, tomorrow)) why.push('นัดประชุม RCA พรุ่งนี้');
    if (!why.length) return;
    out.push(r.irNo);
    const depts = splitList_(r.respDepts);
    const title = '⏰ RCA ' + r.irNo + ' · ' + why.join(' • ');
    const body = r.riskCategory + ' • ระดับ ' + r.severity + '\nแผนกที่ต้องแก้ไข: ' + (r.respDepts || '-') + '\nกำหนดส่ง RCA: ' + fmtD_(r.dueDate) +
      (r.rcaMeeting instanceof Date ? '\nนัดประชุม: ' + fmtD_(r.rcaMeeting) : '');
    try {
      if (pushOn_(s, 'PUSH_DIGEST')) sendPush_(pushTargets_(u => isRmRole_(u) || (u.role === 'DEPT' && depts.some(d => inDepts_(u, d)))),
        { title: title, body: body, irNo: r.irNo, urgent: left <= 0, tag: r.irNo + '-rca' }, s);
    } catch (e) { log_('system', 'PUSH_ERROR', r.irNo, e.message); }
    const to = recipients_(s, depts);
    if (to.length) MailApp.sendEmail({ to: to.join(','), subject: '[เตือน RCA] ' + r.irNo + ' — ' + why.join(' • '),
      body: s.HOSPITAL_NAME + '\n\n' + title.replace('⏰ ', '') + '\n' + body + '\n\n(ไม่มีข้อมูลผู้ป่วยในอีเมล — เข้าดูในระบบ)\n' + (s.PUSH_SITE_URL || webUrl_() || '') });
  });
  if (out.length) log_('system', 'RCA_REMIND', out.join(','), out.length + ' เรื่อง');
  return out;
}

/** แจ้งเมื่อมีการนัดประชุม RCA */
function notifyRcaMeeting_(r, actor, s) {
  if (!pushOn_(s, 'PUSH_STATUS')) return;
  const depts = splitList_(r.respDepts), me = String(actor.username).toLowerCase();
  const t = pushTargets_(u => (isRmRole_(u) || (u.role === 'DEPT' && depts.some(d => inDepts_(u, d)))) && String(u.username).toLowerCase() !== me);
  if (t.length) sendPush_(t, { title: '📅 นัดประชุม RCA ' + r.irNo, body: 'วันที่ ' + fmtD_(r.rcaMeeting) + ' • ' + r.riskCategory + '\nแผนก: ' + (r.respDepts || '-') + '\nนัดโดย ' + (actor.displayName || actor.username), irNo: r.irNo, tag: r.irNo + '-meet' }, s);
}

/** สรุปประจำสัปดาห์ (วันจันทร์) ถึงประธาน/เลขาคณะกรรมการ และทีม RM */
function weeklySummary_(s, inc, rcaSet, today) {
  if (String(s.WEEKLY_SUMMARY).toUpperCase() === 'FALSE') return null;
  const year = today.getFullYear() + 543;
  const k = computeKpis_(inc, year, rcaSet, readAll_(SH.CAPA), s);
  const kv = no => k.find(x => x.no === no) || {};
  const weekAgo = new Date(today.getTime() - 7 * DAY_MS);
  const newWeek = inc.filter(r => r.createdAt instanceof Date && r.createdAt >= weekAgo && r.source !== 'Legacy');
  const pend = inc.filter(r => r.rcaRequired === 'ใช่' && !rcaSet[normIr_(r.irNo)] && r.status !== 'ปิดเรื่อง')
    .map(r => ({ r: r, left: r.dueDate instanceof Date ? Math.round((startOfDay_(r.dueDate) - today) / DAY_MS) : 0 }))
    .sort((a, b) => a.left - b.left);
  const capaOver = readAll_(SH.CAPA).filter(a => a.status !== 'เสร็จสิ้น' && a.status !== 'ยกเลิก' && a.dueDate instanceof Date && a.dueDate < today);
  const fmtK = x => (x.value === null || x.value === undefined ? '-' : x.value + (x.unit && x.unit !== '%' ? ' ' + x.unit : x.unit || '')) + ' (' + (x.detail || '') + ')' + (x.pass === false ? ' ✗' : x.pass ? ' ✓' : '');
  const lines = [s.HOSPITAL_NAME + ' — สรุปงานบริหารความเสี่ยงประจำสัปดาห์ ' + fmtD_(today), '',
    'รายงานใหม่ 7 วันที่ผ่านมา: ' + newWeek.length + ' เรื่อง (Sentinel ' + newWeek.filter(r => r.isSentinel === 'ใช่').length + ')',
    'RCA ค้าง: ' + pend.length + ' เรื่อง (เกินกำหนด ' + pend.filter(x => x.left < 0).length + ')',
    'CAPA เกินกำหนด: ' + capaOver.length + ' มาตรการ', '',
    'ตัวชี้วัดปี ' + year + ':',
    '  ข้อ 8  RCA ระดับ E–I: ' + fmtK(kv(8)), '  ข้อ 9  RCA ระดับ 3–5: ' + fmtK(kv(9)),
    '  ข้อ 10 รายงานรุนแรงภายใน 24 ชม.: ' + fmtK(kv(10)), '  ข้อ 12 เกิดเหตุ→รายงานเฉลี่ย: ' + fmtK(kv(12)), '',
    'RCA ที่ต้องเร่ง (เรียงตามกำหนด):'].concat(pend.slice(0, 25).map(x => '  - ' + x.r.irNo + ' | ' + x.r.riskCategory + ' | ระดับ ' + x.r.severity + ' | ' +
      (x.r.respDepts || '-') + ' | ' + (x.left < 0 ? 'เกิน ' + (-x.left) + ' วัน' : 'เหลือ ' + x.left + ' วัน') + (x.r.rcaMeeting instanceof Date ? ' | นัด ' + fmtD_(x.r.rcaMeeting) : '')))
    .concat(pend.length > 25 ? ['  … และอีก ' + (pend.length - 25) + ' เรื่อง'] : []).concat(['', s.PUSH_SITE_URL || webUrl_() || '']);
  const to = {};
  splitList_(s.CHAIR_EMAILS).concat(recipients_(s, [])).forEach(e => { if (/@/.test(e)) to[e] = 1; });
  if (Object.keys(to).length) MailApp.sendEmail({ to: Object.keys(to).join(','), subject: '[สรุปความเสี่ยงประจำสัปดาห์] ' + fmtD_(today), body: lines.join('\n') });
  try {
    if (pushOn_(s, 'PUSH_DIGEST')) sendPush_(pushTargets_(isRmRole_), { title: '📊 สรุปประจำสัปดาห์', tag: 'weekly',
      body: 'IR ใหม่ ' + newWeek.length + ' • RCA ค้าง ' + pend.length + ' (เกิน ' + pend.filter(x => x.left < 0).length + ') • CAPA เกินกำหนด ' + capaOver.length }, s);
  } catch (e) { log_('system', 'PUSH_ERROR', 'weekly', e.message); }
  log_('system', 'WEEKLY_SUMMARY', '', Object.keys(to).length + ' อีเมล');
  return lines;
}

/* =========================================================================
 * 18) วิเคราะห์เชิงลึก (ทีม RM/ADMIN)
 *     - อัตราต่อ 1,000 วันนอน / 1,000 ครั้งผู้ป่วยนอก (ตัวหารจากชีต Census)
 *     - กราฟควบคุม SPC: u-chart เมื่อมีวันนอน ≥ 6 เดือนและเกือบครบช่วง ไม่เช่นนั้นใช้ c-chart (นับจำนวน) ย้อนหลังสูงสุด 24 เดือน
 *     - สัญญาณเหตุการณ์ซ้ำ: ประเภทเหตุการณ์เดียวกัน แผนกเดียวกัน ≥ REPEAT_N ครั้งใน REPEAT_DAYS วัน
 *     - แผนที่ความร้อน แผนก × ประเภทความเสี่ยง
 * ========================================================================= */
function likelihoodFromCount_(n) { return n >= 52 ? 5 : n >= 7 ? 4 : n >= 3 ? 3 : n >= 1 ? 2 : 1; }
function needEval_(a, today, days) {
  const eff = String(a.effectiveness || '').trim();
  return a.status === 'เสร็จสิ้น' && (!eff || eff === 'รอประเมิน') && a.completedAt instanceof Date &&
    (today - startOfDay_(a.completedAt)) / 86400000 >= days;
}
function monthKey_(d) { return Utilities.formatDate(d, TZ, 'yyyy-MM'); }
function incDate_(r) { return r.incidentDate instanceof Date ? r.incidentDate : r.createdAt instanceof Date ? r.createdAt : null; }
function isMed_(r) { return splitList_(r.eventTypes).some(t => /^3\.[1-5]/.test(t)); }
function isOpd_(r) { return /OPD|ER|ผู้ป่วยนอก|ฉุกเฉิน/i.test(String(r.patientType || '')); }
function r2_(x) { return Math.round(x * 100) / 100; }
function censusMap_() {
  const m = {};
  readAll_(SH.CENSUS).forEach(c => { const k = c.month instanceof Date ? monthKey_(c.month) : String(c.month).trim(); if (/^\d{4}-\d\d$/.test(k)) m[k] = c; });
  return m;
}

function getAnalytics(token, yearBE) {
  auth_(token, ['ADMIN', 'RM']);
  return analyticsCore_(yearBE);
}
function analyticsCore_(yearBE) { return cachedResult_('ana', [String(yearBE || '')], () => analyticsCoreRaw_(yearBE)); }
function analyticsCoreRaw_(yearBE) {
  const s = settings_();
  const all = readAll_(SH.INC);
  const years = yearsAvailable_(all);
  const year = Number(yearBE) || years[years.length - 1];
  const gy = year - 543;
  const census = censusMap_();
  const byMonth = {};
  all.forEach(r => { const d = incDate_(r); if (d) (byMonth[monthKey_(d)] = byMonth[monthKey_(d)] || []).push(r); });
  const num = v => { const n = Number(v); return isFinite(n) && n > 0 ? n : 0; };

  // อัตรารายเดือนของปีที่เลือก
  const months = [];
  for (let m = 1; m <= 12; m++) {
    const key = gy + '-' + ('0' + m).slice(-2), rows = byMonth[key] || [], c = census[key] || {};
    const pd = num(c.patientDays), opd = num(c.opdVisits) + num(c.erVisits);
    const clin = rows.filter(r => r.riskGroup === 'คลินิก').length, med = rows.filter(isMed_).length, op = rows.filter(isOpd_).length;
    months.push({ key: key, m: m, count: rows.length, clinical: clin, med: med, opdCount: op,
      patientDays: pd || null, admissions: num(c.admissions) || null, opdVisits: num(c.opdVisits) || null, erVisits: num(c.erVisits) || null,
      rate: pd ? r2_(rows.length * 1000 / pd) : null, clinRate: pd ? r2_(clin * 1000 / pd) : null,
      medRate: pd ? r2_(med * 1000 / pd) : null, opdRate: opd ? r2_(op * 1000 / opd) : null });
  }

  // SPC ย้อนหลัง 24 เดือน สิ้นสุดเดือนที่ครบเดือนล่าสุด (ไม่รวมเดือนปัจจุบันที่ยังไม่จบ) หรือ ธ.ค. ของปีที่เลือก
  const now = new Date();
  let end = new Date(gy, 11, 1);
  const lastFull = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  if (end > lastFull) end = lastFull;
  const pts = [];
  for (let i = 23; i >= 0; i--) {
    const d = new Date(end.getFullYear(), end.getMonth() - i, 1), key = monthKey_(new Date(d.getTime() + 12 * 3600000));
    pts.push({ key: key, label: MONTHS_TH_S[d.getMonth()] + ' ' + String(d.getFullYear() + 543).slice(-2), n: (byMonth[key] || []).length, pd: num((census[key] || {}).patientDays) });
  }
  // ตัดเดือนต้นช่วงที่ยังไม่มีข้อมูลเลย (ก่อนเริ่มใช้ระบบ)
  while (pts.length > 6 && pts[0].n === 0) pts.shift();
  const withPd = pts.filter(p => p.pd > 0);
  const useU = withPd.length >= 6 && withPd.length >= pts.length * 0.75;  // มีวันนอนเกือบครบทุกเดือน → u-chart
  const base = useU ? withPd : pts;
  let spc;
  if (useU) {
    const sumN = base.reduce((a, p) => a + p.n, 0), sumA = base.reduce((a, p) => a + p.pd / 1000, 0), ub = sumN / sumA;
    spc = { type: 'u', unit: 'ต่อ 1,000 วันนอน', center: r2_(ub), points: base.map(p => {
      const a = p.pd / 1000, sd = Math.sqrt(ub / a);
      return { key: p.key, label: p.label, value: r2_(p.n / a), n: p.n, ucl: r2_(ub + 3 * sd), lcl: r2_(Math.max(0, ub - 3 * sd)) };
    }) };
  } else {
    const cb = base.reduce((a, p) => a + p.n, 0) / (base.length || 1), sd = Math.sqrt(cb);
    spc = { type: 'c', unit: 'จำนวนรายงาน/เดือน', center: r2_(cb), points: base.map(p => ({ key: p.key, label: p.label, value: p.n, n: p.n, ucl: r2_(cb + 3 * sd), lcl: r2_(Math.max(0, cb - 3 * sd)) })) };
  }
  spcRules_(spc);

  // แผนที่ความร้อน แผนก × ประเภทความเสี่ยง (ปีที่เลือก)
  const yr = all.filter(r => yearOf_(r) === year);
  const dc = {}, cats = {};
  yr.forEach(r => { const c = r.riskCategory || 'ไม่ระบุ'; cats[c] = 1; splitList_(r.respDepts || r.reportDept).forEach(d => { dc[d] = dc[d] || {}; inc_(dc[d], c); inc_(dc[d], '__t'); }); });
  const deptList = Object.keys(dc).sort((a, b) => dc[b].__t - dc[a].__t).slice(0, 15);
  const catList = Object.keys(cats).sort();
  const heat = { depts: deptList, cats: catList, cells: deptList.map(d => catList.map(c => dc[d][c] || 0)), totals: deptList.map(d => dc[d].__t) };

  spc.through = pts.length ? pts[pts.length - 1].label : '';
  return { year: year, years: years, months: months, spc: spc, heat: heat, signals: repeatSignals_(all, s, new Date()),
    censusMonths: months.filter(m => m.patientDays).length };
}

/** กฎ special cause: นอกเส้นควบคุม / 8 จุดติดกันด้านเดียวของเส้นกลาง / 6 จุดขึ้นหรือลงต่อเนื่อง */
function spcRules_(spc) {
  const p = spc.points, c = spc.center;
  p.forEach(x => { x.flags = []; if (x.value > x.ucl) x.flags.push('สูงกว่าเส้นควบคุมบน'); if (x.lcl > 0 && x.value < x.lcl) x.flags.push('ต่ำกว่าเส้นควบคุมล่าง'); });
  for (let i = 7; i < p.length; i++) {
    const w = p.slice(i - 7, i + 1);
    if (w.every(x => x.value > c) || w.every(x => x.value < c)) w.forEach(x => { if (x.flags.indexOf('8 จุดติดกันด้านเดียว') < 0) x.flags.push('8 จุดติดกันด้านเดียว'); });
  }
  for (let i = 5; i < p.length; i++) {
    const w = p.slice(i - 5, i + 1);
    let up = true, dn = true;
    for (let j = 1; j < w.length; j++) { if (!(w[j].value > w[j - 1].value)) up = false; if (!(w[j].value < w[j - 1].value)) dn = false; }
    if (up || dn) w.forEach(x => { const t = up ? '6 จุดเพิ่มขึ้นต่อเนื่อง' : '6 จุดลดลงต่อเนื่อง'; if (x.flags.indexOf(t) < 0) x.flags.push(t); });
  }
  spc.signals = p.filter(x => x.flags.length).map(x => ({ label: x.label, value: x.value, flags: x.flags }));
  return spc;
}

/** กลุ่ม (แผนก × ประเภทเหตุการณ์) ที่เกิด ≥ N ครั้งในช่วง REPEAT_DAYS วันล่าสุด */
function repeatSignals_(all, s, asOf) {
  const n = Number(s.REPEAT_N) || 3, days = Number(s.REPEAT_DAYS) || 30;
  const from = new Date(startOfDay_(asOf).getTime() - (days - 1) * 86400000);
  const g = {};
  all.forEach(r => {
    const d = incDate_(r); if (!d || d < from || d > asOf) return;
    const depts = splitList_(r.respDepts).length ? splitList_(r.respDepts) : [r.reportDept];
    depts.forEach(dp => splitList_(r.eventTypes).forEach(t => { const k = dp + '|' + t; (g[k] = g[k] || []).push(r); }));
  });
  return Object.keys(g).filter(k => g[k].length >= n).map(k => {
    const rows = g[k].sort((a, b) => incDate_(a) - incDate_(b));
    return { dept: k.split('|')[0], eventType: k.split('|')[1], count: rows.length, days: days,
      irNos: rows.map(r => r.irNo), first: fmtD_(incDate_(rows[0])), last: fmtD_(incDate_(rows[rows.length - 1])),
      severe: rows.filter(r => r.rcaRequired === 'ใช่').length };
  }).sort((a, b) => b.count - a.count);
}

/** แจ้งเมื่อรายงานใหม่ทำให้กลุ่มใดครบ N, 2N, 3N ... ครั้ง (ไม่แจ้งซ้ำทุกฉบับ) */
function repeatSignalOnSubmit_(rec, s) {
  if (!rec) return [];
  const n = Number(s.REPEAT_N) || 3;
  const hits = repeatSignals_(readAll_(SH.INC), s, new Date())
    .filter(g => g.irNos.indexOf(rec.irNo) >= 0 && g.count % n === 0);
  hits.forEach(g => {
    const title = '🔁 เหตุการณ์ซ้ำ: ' + g.dept;
    const body = g.eventType + ' เกิด ' + g.count + ' ครั้งใน ' + g.days + ' วัน (' + g.irNos.slice(-6).join(', ') + ')\nควรทบทวนเชิงระบบ/ทำ RCA และปรับทะเบียนความเสี่ยง';
    try { if (pushOn_(s, 'PUSH_NEW_IR')) sendPush_(pushTargets_(u => isRmRole_(u) || (u.role === 'DEPT' && inDepts_(u, g.dept))), { title: title, body: body, irNo: rec.irNo, urgent: true, tag: 'repeat-' + g.dept }, s); }
    catch (e) { log_('system', 'PUSH_ERROR', rec.irNo, e.message); }
    const to = recipients_(s, [g.dept]);
    if (to.length) MailApp.sendEmail({ to: to.join(','), subject: '[สัญญาณเหตุการณ์ซ้ำ] ' + g.dept + ' — ' + g.eventType, body: s.HOSPITAL_NAME + '\n\n' + body + '\n\n' + (s.PUSH_SITE_URL || webUrl_() || '') });
    log_('system', 'REPEAT_SIGNAL', rec.irNo, g.dept + ' | ' + g.eventType + ' | ' + g.count);
  });
  return hits;
}

/** บันทึกข้อมูลฐานรายเดือน (วันนอน/ผู้ป่วยนอก) ของปีที่เลือก */
function saveCensus(token, yearBE, rows) {
  const user = auth_(token, ['ADMIN', 'RM']);
  const gy = Number(yearBE) - 543;
  if (!(gy > 2000 && gy < 2200)) throw new Error('ปีไม่ถูกต้อง');
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const cur = readAll_(SH.CENSUS);
    let n = 0;
    (rows || []).forEach(x => {
      const m = Number(x.m); if (!(m >= 1 && m <= 12)) return;
      const key = gy + '-' + ('0' + m).slice(-2);
      const vals = {};
      ['patientDays', 'admissions', 'opdVisits', 'erVisits'].forEach(k => {
        const v = x[k]; if (v === '' || v === null || v === undefined) { vals[k] = ''; return; }
        const num = Number(String(v).replace(/,/g, ''));
        if (!isFinite(num) || num < 0 || num > 10000000) throw new Error('ตัวเลขเดือน ' + m + ' ไม่ถูกต้อง: ' + v);
        vals[k] = Math.round(num);
      });
      const ex = cur.find(c => (c.month instanceof Date ? monthKey_(c.month) : String(c.month).trim()) === key);
      const empty = ['patientDays', 'admissions', 'opdVisits', 'erVisits'].every(k => vals[k] === '');
      if (!ex && empty) return;
      const rec = Object.assign({ month: key }, vals, { updatedBy: user.displayName, updatedAt: new Date() });
      if (ex) writeRow_(SH.CENSUS, ex._row, rec); else append_(SH.CENSUS, rec);
      n++;
    });
    log_(user.username, 'SAVE_CENSUS', String(yearBE), n + ' เดือน');
  } finally { lock.releaseLock(); }
  return getAnalytics(token, yearBE);
}

/* =========================================================================
 * 19) ข้อร้องเรียน (Complaints)
 *     - ทีม RM/ADMIN บันทึกและจัดการทุกเรื่อง หัวหน้าแผนกเห็นเฉพาะเรื่องของแผนกตน (ไม่เห็นช่องทางติดต่อผู้ร้อง)
 *     - กำหนดแจ้งรับเรื่อง COMPLAINT_ACK_DAYS วัน / ตอบกลับ COMPLAINT_DUE_DAYS วัน
 *     - สร้าง IR เชื่อมกับข้อร้องเรียนได้ (ประเภทเหตุการณ์ 4.ด้านสิทธิผู้ป่วย/ข้อร้องเรียน)
 * ========================================================================= */
const CMP_CHANNELS = ['ร้องเรียนด้วยตนเอง', 'โทรศัพท์', 'LINE / สื่อออนไลน์', 'กล่องรับความคิดเห็น', 'จดหมาย/อีเมล', 'สายด่วน สปสช. 1330', 'ศูนย์ดำรงธรรม/หน่วยงานภายนอก', 'อื่น ๆ'];
const CMP_CATEGORIES = ['พฤติกรรมบริการ', 'การรักษาพยาบาล', 'ระยะเวลารอคอย', 'ค่าใช้จ่าย/สิทธิการรักษา', 'สิ่งแวดล้อม/ความสะอาด', 'ความลับ/สิทธิผู้ป่วย', 'ระบบนัด/ผลตรวจ', 'อื่น ๆ'];
const CMP_STATUS = ['รับเรื่อง', 'แจ้งรับเรื่องแล้ว', 'กำลังตรวจสอบ', 'ตอบกลับแล้ว', 'ปิดเรื่อง'];

function cmpView_(c, user, today, s) {
  const o = ser_(c);
  if (user.role === 'DEPT') { delete o.contact; delete o.complainant; }
  const ackDays = Number(s.COMPLAINT_ACK_DAYS) || 1;
  o.ackLate = c.receivedAt instanceof Date && (c.ackAt instanceof Date ? (startOfDay_(c.ackAt) - startOfDay_(c.receivedAt)) / 86400000 > ackDays
    : c.status === 'รับเรื่อง' && (today - startOfDay_(c.receivedAt)) / 86400000 > ackDays);
  o.overdue = ['ตอบกลับแล้ว', 'ปิดเรื่อง'].indexOf(c.status) < 0 && c.dueDate instanceof Date && c.dueDate < today;
  o.daysLeft = c.dueDate instanceof Date && ['ตอบกลับแล้ว', 'ปิดเรื่อง'].indexOf(c.status) < 0 ? Math.round((startOfDay_(c.dueDate) - today) / 86400000) : null;
  return o;
}
function cmpStats_(rows, s) {
  const ackDays = Number(s.COMPLAINT_ACK_DAYS) || 1;
  const acked = rows.filter(c => c.ackAt instanceof Date && c.receivedAt instanceof Date);
  const ackOk = acked.filter(c => (startOfDay_(c.ackAt) - startOfDay_(c.receivedAt)) / 86400000 <= ackDays).length;
  const resp = rows.filter(c => c.respondedAt instanceof Date && c.dueDate instanceof Date);
  const respOk = resp.filter(c => startOfDay_(c.respondedAt) <= startOfDay_(c.dueDate)).length;
  const byCat = {}; rows.forEach(c => inc_(byCat, c.category || 'อื่น ๆ'));
  return { total: rows.length, open: rows.filter(c => c.status !== 'ปิดเรื่อง').length,
    ackPct: acked.length ? Math.round(ackOk * 1000 / acked.length) / 10 : null, ackN: ackOk + '/' + acked.length,
    respPct: resp.length ? Math.round(respOk * 1000 / resp.length) / 10 : null, respN: respOk + '/' + resp.length, byCat: byCat };
}

function getComplaints(token, f) {
  const user = auth_(token, ['ADMIN', 'RM', 'DEPT']);
  const s = settings_(); f = f || {};
  const today = startOfDay_(new Date());
  let rows = readAll_(SH.CMP).filter(c => user.role !== 'DEPT' || anyDept_(user, c.depts));
  const yr = Number(f.year) || 0;
  if (yr) rows = rows.filter(c => c.receivedAt instanceof Date && c.receivedAt.getFullYear() + 543 === yr);
  const stats = cmpStats_(rows, s);
  if (f.open) rows = rows.filter(c => c.status !== 'ปิดเรื่อง');
  rows.sort((a, b) => (b.receivedAt || 0) - (a.receivedAt || 0));
  return { stats: stats, rows: rows.map(c => cmpView_(c, user, today, s)) };
}

function saveComplaint(token, d) {
  const user = auth_(token, ['ADMIN', 'RM', 'DEPT']);
  const s = settings_(); d = d || {};
  let created = null, irMade = null;
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const all = readAll_(SH.CMP);
    let rec = d.cmpId ? all.find(c => c.cmpId === d.cmpId) : null;
    const isNew = !rec;
    if (isNew && user.role === 'DEPT') throw new Error('การบันทึกข้อร้องเรียนใหม่ทำโดยทีมความเสี่ยง');
    if (!isNew && user.role === 'DEPT' && !anyDept_(user, rec.depts)) throw new Error('ไม่มีสิทธิ์');
    if (isNew) {
      const y = new Date().getFullYear() + 543;
      const n = all.filter(c => String(c.cmpId).indexOf('CP' + y) === 0).length + 1;
      rec = { cmpId: 'CP' + y + '-' + ('000' + n).slice(-3), createdBy: user.displayName, status: 'รับเรื่อง' };
    }
    const fields = user.role === 'DEPT' ? ['investigation'] :
      ['channel', 'complainant', 'contact', 'patientType', 'category', 'detail', 'investigation', 'response', 'outcome', 'irNo'];
    fields.forEach(k => { if (d[k] !== undefined) rec[k] = clean_(d[k]); });
    if (user.role !== 'DEPT') {
      if (d.depts !== undefined) rec.depts = joinList_(d.depts);
      if (d.receivedAt !== undefined) rec.receivedAt = parseDate_(d.receivedAt) || rec.receivedAt || new Date();
      if (!(rec.receivedAt instanceof Date)) rec.receivedAt = new Date();
      if (d.severity !== undefined) { const v = String(d.severity).trim(); if (v && ['1', '2', '3', '4', '5'].indexOf(v) < 0) throw new Error('ระดับความรุนแรงต้องเป็น 1–5'); rec.severity = v; }
      if (d.status !== undefined) { if (CMP_STATUS.indexOf(d.status) < 0) throw new Error('สถานะไม่ถูกต้อง'); rec.status = d.status; }
    }
    if (!clean_(rec.detail)) throw new Error('กรุณาระบุรายละเอียดข้อร้องเรียน');
    if (!splitList_(rec.depts).length) throw new Error('กรุณาเลือกหน่วยงานที่เกี่ยวข้อง');
    if (!(rec.dueDate instanceof Date)) rec.dueDate = new Date(startOfDay_(rec.receivedAt).getTime() + (Number(s.COMPLAINT_DUE_DAYS) || 15) * 86400000);
    const idx = CMP_STATUS.indexOf(rec.status);
    if (idx >= 1 && !(rec.ackAt instanceof Date)) rec.ackAt = new Date();
    if (idx >= 3 && !(rec.respondedAt instanceof Date)) rec.respondedAt = new Date();
    if (idx < 3) rec.respondedAt = '';
    if (rec.status === 'ปิดเรื่อง') { if (!(rec.closedAt instanceof Date)) rec.closedAt = new Date(); } else rec.closedAt = '';
    if (idx >= 3 && !clean_(rec.response)) throw new Error('กรุณาบันทึกการตอบกลับผู้ร้องเรียนก่อนเปลี่ยนสถานะเป็น "' + rec.status + '"');
    rec.updatedAt = new Date();
    if (isNew) append_(SH.CMP, rec); else writeRow_(SH.CMP, rec._row, rec);
    log_(user.username, isNew ? 'CREATE_COMPLAINT' : 'UPDATE_COMPLAINT', rec.cmpId, rec.status);
    if (isNew) created = rec;
  } finally { lock.releaseLock(); }
  // สร้าง IR เชื่อมโยง (นอกล็อก เพราะ submitIncident ใช้ล็อกของตัวเอง)
  const rec = created || readAll_(SH.CMP).find(c => c.cmpId === (d.cmpId || ''));
  if (d.createIr && rec && !rec.irNo && user.role !== 'DEPT') {
    const L = lists_();
    const evt = (L['ประเภทเหตุการณ์'] || []).find(t => /^4\./.test(t)) || '4.ด้านสิทธิผู้ป่วย/จริยธรรม/ข้อร้องเรียน';
    const cat = (L['ประเภทความเสี่ยง'] || []).find(t => /บริการ/.test(t)) || '2.4 ด้านบริการ';
    irMade = submitIncident({ incidentDate: fmtD_(rec.receivedAt), reportDept: 'คณะกรรมการความเสี่ยง', reporterName: user.displayName,
      patientType: rec.patientType, description: '[ข้อร้องเรียน ' + rec.cmpId + ' • ' + rec.category + '] ' + rec.detail,
      respDepts: splitList_(rec.depts), eventTypes: [evt], riskCategory: cat, severity: rec.severity || '2' });
    const fresh = readAll_(SH.CMP).find(c => c.cmpId === rec.cmpId);
    fresh.irNo = irMade.irNo; writeRow_(SH.CMP, fresh._row, fresh);
  }
  if (created) {
    try {
      const depts = splitList_(created.depts);
      if (pushOn_(s, 'PUSH_NEW_IR')) sendPush_(pushTargets_(u => isRmRole_(u) || (u.role === 'DEPT' && depts.some(x => inDepts_(u, x)))),
        { title: '📣 ข้อร้องเรียนใหม่ ' + created.cmpId, body: created.category + ' • ' + created.depts + '\nตอบกลับภายใน ' + fmtD_(created.dueDate), tag: created.cmpId }, s);
    } catch (e) { log_('system', 'PUSH_ERROR', created.cmpId, e.message); }
  }
  const today = startOfDay_(new Date());
  const out = readAll_(SH.CMP).find(c => c.cmpId === (created ? created.cmpId : d.cmpId));
  return Object.assign(cmpView_(out, user, today, s), irMade ? { irCreated: irMade.irNo } : {});
}

/* =========================================================================
 * 20) คลังบทเรียน (Lessons learned) — พนักงานทุกคนอ่านได้ ทีม RM เป็นผู้เผยแพร่
 *     ทุกช่องข้อความผ่าน deidentify_ ตอนบันทึก • คำตอบแบบทดสอบตรวจที่เซิร์ฟเวอร์ (ไม่ส่งเฉลยไปหน้าเว็บ)
 * ========================================================================= */
const LESSON_TEXT = ['title', 'whatHappened', 'why', 'whatChanged', 'takeaway'];
function quizParse_(v) { try { const q = JSON.parse(v || '[]'); return Array.isArray(q) ? q : []; } catch (e) { return []; } }
function lessonPublic_(l) {
  return { lessonId: l.lessonId, title: l.title, whatHappened: l.whatHappened, why: l.why, whatChanged: l.whatChanged, takeaway: l.takeaway,
    category: l.category, publishedAt: fmtD_(l.publishedAt), views: Number(l.views) || 0,
    quiz: quizParse_(l.quiz).map(q => ({ q: q.q, options: q.options })) };
}
function getLessons() {
  // บทเรียนผ่านการลบข้อมูลระบุตัวตนตอนบันทึกแล้ว — เปิดให้ทุกคนอ่านได้เสมอ
  return readAll_(SH.LESSON).filter(l => isTrue_(l.published)).sort((a, b) => (b.publishedAt || 0) - (a.publishedAt || 0)).map(lessonPublic_);
}
function isTrue_(v) { return v === true || String(v).toUpperCase() === 'TRUE'; }
function lessonView(id) {
  const lock = LockService.getScriptLock(); if (!lock.tryLock(3000)) return false;
  try { const l = readAll_(SH.LESSON).find(x => x.lessonId === id && isTrue_(x.published)); if (l) { l.views = (Number(l.views) || 0) + 1; writeRow_(SH.LESSON, l._row, l); } return !!l; }
  finally { lock.releaseLock(); }
}
function submitQuiz(id, answers) {
  const l = readAll_(SH.LESSON).find(x => x.lessonId === id && isTrue_(x.published));
  if (!l) throw new Error('ไม่พบบทเรียน');
  const q = quizParse_(l.quiz);
  const res = q.map((x, i) => ({ correct: Number(answers && answers[i]) === Number(x.answer), answer: Number(x.answer), explain: x.explain || '' }));
  const lock = LockService.getScriptLock();
  if (lock.tryLock(3000)) {
    try { const f = readAll_(SH.LESSON).find(x => x.lessonId === id); f.attempts = (Number(f.attempts) || 0) + 1; if (res.every(r => r.correct)) f.correct = (Number(f.correct) || 0) + 1; writeRow_(SH.LESSON, f._row, f); }
    finally { lock.releaseLock(); }
  }
  return { results: res, score: res.filter(r => r.correct).length, total: res.length };
}
function getLessonsAdmin(token) {
  auth_(token, ['ADMIN', 'RM']);
  return readAll_(SH.LESSON).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)).map(l => Object.assign(ser_(l), { quiz: quizParse_(l.quiz), published: isTrue_(l.published) }));
}
function saveLesson(token, d) {
  const user = auth_(token, ['ADMIN', 'RM']);
  const s = settings_(); d = d || {};
  let pushIt = null, out;
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const all = readAll_(SH.LESSON);
    let rec = d.lessonId ? all.find(x => x.lessonId === d.lessonId) : null;
    const isNew = !rec;
    if (isNew) { const n = all.reduce((m, x) => Math.max(m, Number(String(x.lessonId).replace(/\D/g, '')) || 0), 0) + 1; rec = { lessonId: 'LS-' + ('000' + n).slice(-3), views: 0, attempts: 0, correct: 0 }; }
    LESSON_TEXT.forEach(k => { if (d[k] !== undefined) rec[k] = deidentify_(clean_(d[k])).slice(0, k === 'title' ? 120 : 1500); });
    if (d.category !== undefined) rec.category = clean_(d.category);
    if (d.sourceIr !== undefined) rec.sourceIr = clean_(d.sourceIr);
    if (!rec.title) throw new Error('กรุณาระบุหัวข้อบทเรียน');
    if (d.quiz !== undefined) {
      const q = (Array.isArray(d.quiz) ? d.quiz : quizParse_(d.quiz)).slice(0, 5).map(x => ({
        q: deidentify_(clean_(x.q)).slice(0, 300), options: (x.options || []).map(o => deidentify_(clean_(o)).slice(0, 160)).filter(Boolean).slice(0, 5),
        answer: Number(x.answer), explain: deidentify_(clean_(x.explain)).slice(0, 400) })).filter(x => x.q && x.options.length >= 2);
      q.forEach((x, i) => { if (!(x.answer >= 0 && x.answer < x.options.length)) throw new Error('ข้อ ' + (i + 1) + ': กรุณาเลือกคำตอบที่ถูก'); });
      rec.quiz = JSON.stringify(q);
    }
    const wasPub = isTrue_(rec.published);
    if (d.published !== undefined) rec.published = d.published === true || String(d.published).toUpperCase() === 'TRUE';
    if (rec.published && !(rec.publishedAt instanceof Date)) rec.publishedAt = new Date();
    if (rec.published && !wasPub) pushIt = rec;
    rec.author = rec.author || user.displayName; rec.updatedAt = new Date();
    if (isNew) append_(SH.LESSON, rec); else writeRow_(SH.LESSON, rec._row, rec);
    log_(user.username, isNew ? 'CREATE_LESSON' : 'UPDATE_LESSON', rec.lessonId, (rec.published ? '[เผยแพร่] ' : '') + rec.title);
    out = Object.assign(ser_(rec), { quiz: quizParse_(rec.quiz), published: isTrue_(rec.published) });
  } finally { lock.releaseLock(); }
  if (pushIt && String(s.LESSON_PUSH).toUpperCase() !== 'FALSE') {
    try { if (pushReady_(s)) sendPush_(pushTargets_(() => true), { title: '📚 บทเรียนใหม่', body: pushIt.title, tag: 'lesson-' + pushIt.lessonId, link: (s.PUSH_SITE_URL || '') + '#lesson=' + pushIt.lessonId }, s); }
    catch (e) { log_('system', 'PUSH_ERROR', pushIt.lessonId, e.message); }
  }
  return out;
}
/** ร่างบทเรียนจาก IR + RCA (ลบข้อมูลระบุตัวตนแล้ว) — ให้ทีมแก้ไขก่อนเผยแพร่ */
function draftLessonFromIr(token, irNo) {
  auth_(token, ['ADMIN', 'RM']);
  const key = normIr_(irNo);
  const r = readAll_(SH.INC).find(x => normIr_(x.irNo) === key);
  if (!r) throw new Error('ไม่พบ IR ' + irNo);
  const rca = readAll_(SH.RCA).find(x => normIr_(x.irNo) === key) || {};
  const acts = readAll_(SH.CAPA).filter(a => normIr_(a.irNo) === key && a.status !== 'ยกเลิก');
  return { title: deidentify_(r.riskCategory + ' — ' + String(r.eventTypes).split(',')[0]).slice(0, 120), category: r.safetyGoal || r.riskCategory,
    whatHappened: deidentify_(String(r.description)).slice(0, 600), why: deidentify_(String(rca.rootCauses || '')).slice(0, 600),
    whatChanged: deidentify_(acts.map(a => '• ' + a.action).join('\n')).slice(0, 800), takeaway: deidentify_(String(rca.lessons || '')).slice(0, 600), sourceIr: r.irNo };
}

/* =========================================================================
 * 21) ตรวจเยี่ยมความเสี่ยง (Risk round) ตาม 2P Safety Goals + สิ่งแวดล้อม
 *     รายการตรวจแก้ไขได้ในชีต RoundItems • ข้อที่ไม่ผ่านสร้างเป็น CAPA ได้ทันที
 * ========================================================================= */
const DEFAULT_ROUND_ITEMS = [
  ['P - Patient Care Processes', 'ระบุตัวผู้ป่วยด้วย 2 ตัวบ่งชี้ก่อนให้การรักษา/ให้ยา/เจาะเลือด'],
  ['P - Patient Care Processes', 'ประเมินความเสี่ยงพลัดตกหกล้ม และมีสัญลักษณ์แสดงที่เตียงผู้ป่วยเสี่ยง'],
  ['P - Patient Care Processes', 'ราวกั้นเตียง/กริ่งเรียกพยาบาลพร้อมใช้งาน'],
  ['P - Patient Care Processes', 'ส่งต่อข้อมูลระหว่างเวรครบถ้วน (เช่น SBAR)'],
  ['M - Medication & Blood Safety', 'ยา High Alert แยกเก็บ มีสัญลักษณ์ชัดเจน'],
  ['M - Medication & Blood Safety', 'ยาชื่อพ้อง/มองคล้าย (LASA) แยกที่วางและติดป้ายเตือน'],
  ['M - Medication & Blood Safety', 'ตู้เย็นยา/วัคซีน 2–8 °C มีบันทึกอุณหภูมิครบทุกวัน'],
  ['M - Medication & Blood Safety', 'ไม่พบยาหมดอายุหรือยาไม่มีฉลากบนชั้น/รถยา'],
  ['I - Infection Control', 'จุดล้างมือ/แอลกอฮอล์เจลพร้อมใช้ทุกจุดบริการ'],
  ['I - Infection Control', 'สุ่มสังเกตการล้างมือตาม 5 moments ถูกต้อง'],
  ['I - Infection Control', 'แยกขยะติดเชื้อ/ของมีคมถูกต้อง ภาชนะไม่เกิน 3/4'],
  ['I - Infection Control', 'อุปกรณ์ปลอดเชื้อไม่หมดอายุ เก็บถูกวิธี'],
  ['L - Line, Tube, Catheter & Laboratory', 'สายน้ำเกลือ/สายสวนติดฉลากวันที่เปลี่ยน'],
  ['L - Line, Tube, Catheter & Laboratory', 'สิ่งส่งตรวจติดฉลากถูกคน ครบถ้วนก่อนส่ง'],
  ['E - Emergency Response', 'รถ Emergency ตรวจสอบครบตามรายการ มีบันทึกทุกวัน'],
  ['E - Emergency Response', 'เครื่องกระตุกหัวใจ (Defibrillator) ทดสอบพร้อมใช้'],
  ['ENV - สิ่งแวดล้อม/ความปลอดภัย', 'ถังดับเพลิงพร้อมใช้ ไม่มีสิ่งกีดขวาง ทางหนีไฟและป้ายทางออกชัดเจน'],
  ['ENV - สิ่งแวดล้อม/ความปลอดภัย', 'พื้นแห้ง ไม่ลื่น มีป้ายเตือนเมื่อพื้นเปียก'],
  ['ENV - สิ่งแวดล้อม/ความปลอดภัย', 'ปลั๊ก/สายไฟ/อุปกรณ์ไฟฟ้าไม่ชำรุด'],
  ['Personnel - ความปลอดภัยบุคลากร', 'อุปกรณ์ป้องกันส่วนบุคคล (PPE) เพียงพอและใช้ถูกต้อง'],
  ['Personnel - ความปลอดภัยบุคลากร', 'สุ่มถามเจ้าหน้าที่: ทราบวิธีรายงานอุบัติการณ์/สแกน QR ได้']
];
const ROUND_RESULTS = ['ผ่าน', 'ไม่ผ่าน', 'NA'];
function getRoundItems(token) {
  auth_(token, ['ADMIN', 'RM', 'DEPT']);
  return readAll_(SH.RITEM).filter(x => isActive_(x)).map(x => ({ group: x.group, item: x.item }));
}
function getRounds(token, f) {
  const user = auth_(token, ['ADMIN', 'RM', 'DEPT']); f = f || {};
  let rows = readAll_(SH.ROUND).filter(r => user.role !== 'DEPT' || inDepts_(user, r.dept));
  if (f.year) rows = rows.filter(r => r.roundDate instanceof Date && r.roundDate.getFullYear() + 543 === Number(f.year));
  return rows.sort((a, b) => (b.roundDate || 0) - (a.roundDate || 0)).map(r => Object.assign(ser_(r), { results: quizParse_(r.results) }));
}
function saveRound(token, d) {
  const user = auth_(token, ['ADMIN', 'RM', 'DEPT']); d = d || {};
  const dept = clean_(d.dept);
  if ((lists_()['แผนก'] || []).indexOf(dept) < 0) throw new Error('กรุณาเลือกหน่วยงาน');
  if (user.role === 'DEPT' && !inDepts_(user, dept)) throw new Error('หัวหน้าแผนกตรวจเยี่ยม (self-audit) ได้เฉพาะแผนกตนเอง');
  const res = (d.results || []).map(x => ({ group: clean_(x.group), item: clean_(x.item), result: ROUND_RESULTS.indexOf(x.result) >= 0 ? x.result : 'NA', note: deidentify_(clean_(x.note)).slice(0, 300) }))
    .filter(x => x.item);
  if (!res.length) throw new Error('ไม่มีรายการตรวจ');
  const pass = res.filter(x => x.result === 'ผ่าน').length, fail = res.filter(x => x.result === 'ไม่ผ่าน');
  if (!pass && !fail.length) throw new Error('กรุณาบันทึกผลอย่างน้อย 1 ข้อ');
  let rec;
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const all = readAll_(SH.ROUND);
    const n = all.reduce((m, x) => Math.max(m, Number(String(x.roundId).replace(/\D/g, '')) || 0), 0) + 1;
    rec = { roundId: 'RD-' + ('0000' + n).slice(-4), roundDate: parseDate_(d.roundDate) || new Date(), dept: dept, auditors: clean_(d.auditors).slice(0, 200),
      results: JSON.stringify(res), score: Math.round(pass * 1000 / (pass + fail.length)) / 10, findings: fail.length,
      note: deidentify_(clean_(d.note)).slice(0, 1000), createdBy: user.displayName, createdAt: new Date() };
    append_(SH.ROUND, rec);
    log_(user.username, 'SAVE_ROUND', rec.roundId, dept + ' ' + rec.score + '%');
  } finally { lock.releaseLock(); }
  const capas = [];
  if (d.createCapa) fail.forEach(x => {
    const a = saveAction(token, { action: 'แก้ไขจากการตรวจเยี่ยม: ' + x.item + (x.note ? ' — ' + x.note : ''), actionType: 'แก้ไข (Corrective)',
      strength: CAPA_STRENGTH[1], ownerDept: dept, ownerName: '', dueDate: fmtD_(new Date(Date.now() + 14 * 86400000)), source: 'ตรวจเยี่ยม ' + rec.roundId });
    capas.push(a.actionId);
  });
  return Object.assign(ser_(rec), { results: res, capas: capas });
}

/* =========================================================================
 * 22) ดูแลบุคลากรหลังเหตุการณ์ร้ายแรง (Second victim)
 * ========================================================================= */
const STAFF_CARE = ['พูดคุย/ให้กำลังใจผู้เกี่ยวข้องภายใน 24 ชม.', 'ประเมินความพร้อม ปรับเวร/ให้พักตามความเหมาะสม',
  'แนะนำช่องทางช่วยเหลือ (ที่ปรึกษา/นักจิตวิทยา/สายด่วนสุขภาพจิต 1323)', 'สื่อสารแบบไม่กล่าวโทษ และรักษาความลับของผู้เกี่ยวข้อง', 'ติดตามความเป็นอยู่หลัง 1 สัปดาห์'];
function staffCareJson_(v, user) {
  let o = v;
  if (typeof v === 'string') { try { o = JSON.parse(v || '{}'); } catch (e) { o = {}; } }
  o = o || {};
  const done = (o.done || []).filter(x => STAFF_CARE.indexOf(x) >= 0);
  return JSON.stringify({ done: done, note: deidentify_(clean_(o.note)).slice(0, 500), by: user.displayName, at: fmtDT_(new Date()) });
}

/* =========================================================================
 * 23) ชุดเอกสารประชุมคณะกรรมการประจำเดือน (ทีม RM/ADMIN)
 * ========================================================================= */
function meetingPack_(user, year, month, mask, s) {
  if (user.role === 'DEPT') throw new Error('ชุดเอกสารประชุมสำหรับทีมความเสี่ยงเท่านั้น');
  const all = readAll_(SH.INC);
  const rcaSet = rcaDoneSet_();
  const capa = readAll_(SH.CAPA);
  const gy = year - 543;
  const mEnd = new Date(gy, month, 0, 23, 59, 59), mStart = new Date(gy, month - 1, 1);
  const inM = r => { const d = incDate_(r); return d && d >= mStart && d <= mEnd; };
  const prevStart = new Date(gy, month - 2, 1), prevEnd = new Date(gy, month - 1, 0, 23, 59, 59);
  const inP = r => { const d = incDate_(r); return d && d >= prevStart && d <= prevEnd; };
  const cur = all.filter(inM), prev = all.filter(inP);
  const today = startOfDay_(new Date());
  const txt = v => mask ? deidentify_(v) : String(v || '');
  const nm = a => a.filter(r => r.harmClass === 'Near miss').length;
  const pctS = (a, b) => b ? Math.round(a * 1000 / b) / 10 + '%' : '-';
  const delta = (a, b) => b ? ((a - b >= 0 ? '+' : '') + Math.round((a - b) * 1000 / b) / 10 + '%') : '-';
  const census = censusMap_()[gy + '-' + ('0' + month).slice(-2)] || {};
  const pd = Number(census.patientDays) || 0;
  const severe = cur.filter(r => r.rcaRequired === 'ใช่' || r.isSentinel === 'ใช่');
  const cmps = readAll_(SH.CMP).filter(c => c.receivedAt instanceof Date && c.receivedAt >= mStart && c.receivedAt <= mEnd);
  const cst = cmpStats_(cmps, s);
  const rounds = readAll_(SH.ROUND).filter(r => r.roundDate instanceof Date && r.roundDate >= mStart && r.roundDate <= mEnd);
  const lessons = readAll_(SH.LESSON).filter(l => isTrue_(l.published) && l.publishedAt instanceof Date && l.publishedAt >= mStart && l.publishedAt <= mEnd);
  const rcaPend = all.filter(r => r.rcaRequired === 'ใช่' && !rcaSet[normIr_(r.irNo)] && r.status !== 'ปิดเรื่อง').sort((a, b) => (a.dueDate || 0) - (b.dueDate || 0));
  const evalDays = Number(s.EFFECT_REVIEW_DAYS) || 60;
  const capaOver = capa.filter(a => a.status !== 'เสร็จสิ้น' && a.status !== 'ยกเลิก' && a.dueDate instanceof Date && a.dueDate < today);
  const capaEval = capa.filter(a => needEval_(a, today, evalDays));
  const resolutions = capa.filter(a => a.actionType === 'มติที่ประชุม' && a.status !== 'เสร็จสิ้น' && a.status !== 'ยกเลิก');
  const signals = repeatSignals_(all, s, mEnd);
  let spcSig = [];
  try { spcSig = analyticsCore_(year).spc.signals.slice(-6); } catch (e) { /* ignore */ }
  const kpis = computeKpis_(all, year, rcaSet, capa, s);
  const mName = MONTHS_TH[month - 1] + ' ' + year;
  const sections = [
    { type: 'kv', title: '1. ภาพรวมเดือน' + mName + ' (เทียบเดือนก่อน)', items: [
      ['รายงานทั้งหมด', cur.length + ' เรื่อง (เดือนก่อน ' + prev.length + ', ' + delta(cur.length, prev.length) + ')' + (pd ? ' • ' + r2_(cur.length * 1000 / pd) + ' ต่อ 1,000 วันนอน' : '')],
      ['ทางคลินิก / ทั่วไป', cur.filter(r => r.riskGroup === 'คลินิก').length + ' / ' + cur.filter(r => r.riskGroup === 'ทั่วไป').length],
      ['Near miss', pctS(nm(cur), cur.length) + ' (' + nm(cur) + ' : ' + (cur.length - nm(cur)) + ')'],
      ['ระดับรุนแรง (ต้องทำ RCA) / Sentinel', severe.length + ' / ' + cur.filter(r => r.isSentinel === 'ใช่').length],
      ['ข้อร้องเรียน', cst.total + ' เรื่อง • แจ้งรับเรื่องทันเวลา ' + (cst.ackPct === null ? '-' : cst.ackPct + '%') + ' • ตอบกลับทันกำหนด ' + (cst.respPct === null ? '-' : cst.respPct + '%')],
      ['การตรวจเยี่ยมความเสี่ยง', rounds.length + ' ครั้ง' + (rounds.length ? ' • คะแนนเฉลี่ย ' + r2_(rounds.reduce((a, r) => a + Number(r.score || 0), 0) / rounds.length) + '%' : '')],
      ['RCA ค้างทั้งหมด / CAPA เกินกำหนด / รอประเมินผล', rcaPend.length + ' / ' + capaOver.length + ' / ' + capaEval.length]] },
    { type: 'table', title: '2. เหตุการณ์ระดับรุนแรงและ Sentinel ในเดือน', columns: ['IR', 'วันที่', 'ประเภท', 'ระดับ', 'แผนกที่ต้องแก้ไข', 'สรุปเหตุการณ์', 'สถานะ', 'RCA'],
      widths: [8, 9, 12, 6, 14, 33, 10, 8],
      rows: severe.map(r => [r.irNo, fmtD_(r.incidentDate), r.riskCategory, r.severity + (r.isSentinel === 'ใช่' ? ' ⚠' : ''), r.respDepts, txt(r.description).slice(0, 160), r.status, rcaSet[normIr_(r.irNo)] ? 'ทำแล้ว' : 'ค้าง']) },
    { type: 'table', title: '3. RCA ที่ยังค้าง (ทั้งหมด)', columns: ['IR', 'ประเภท', 'ระดับ', 'แผนก', 'กำหนดส่ง', 'สถานะกำหนด', 'นัดประชุม'], widths: [10, 16, 7, 22, 12, 18, 15],
      rows: rcaPend.slice(0, 40).map(r => { const left = r.dueDate instanceof Date ? Math.round((startOfDay_(r.dueDate) - today) / 86400000) : null;
        return [r.irNo, r.riskCategory, r.severity, r.respDepts, fmtD_(r.dueDate), left === null ? '-' : left < 0 ? 'เกิน ' + (-left) + ' วัน' : 'เหลือ ' + left + ' วัน', fmtD_(r.rcaMeeting) || '-']; }) },
    { type: 'table', title: '4. มาตรการ (CAPA) เกินกำหนด และรอประเมินประสิทธิผล', columns: ['ID', 'มาตรการ', 'แผนก', 'ผู้รับผิดชอบ', 'กำหนด/เสร็จ', 'ประเด็น'], widths: [8, 42, 14, 14, 11, 11],
      rows: capaOver.map(a => [a.actionId, txt(a.action).slice(0, 140), a.ownerDept, a.ownerName, fmtD_(a.dueDate), 'เกินกำหนด'])
        .concat(capaEval.map(a => [a.actionId, txt(a.action).slice(0, 140), a.ownerDept, a.ownerName, fmtD_(a.completedAt), 'รอประเมินผล'])) },
    { type: 'table', title: '5. สัญญาณที่ต้องจับตา', columns: ['ชนิด', 'รายละเอียด', 'จำนวน/ค่า', 'ข้อเสนอ'], widths: [16, 46, 14, 24],
      rows: signals.map(g => ['เหตุการณ์ซ้ำ', g.dept + ' • ' + g.eventType + ' (' + g.first + '–' + g.last + ')', g.count + ' ครั้ง/' + g.days + ' วัน', 'ทบทวนเชิงระบบ/RCA'])
        .concat(spcSig.map(x => ['SPC special cause', x.label + ' — ' + x.flags.join(', '), String(x.value), 'หาสาเหตุเฉพาะ'])) },
    { type: 'table', title: '6. ข้อร้องเรียนในเดือน', columns: ['เลขที่', 'วันที่', 'หมวด', 'หน่วยงาน', 'สถานะ', 'IR'], widths: [14, 12, 22, 26, 14, 12],
      rows: cmps.map(c => [c.cmpId, fmtD_(c.receivedAt), c.category, c.depts, c.status, c.irNo || '-']) },
    { type: 'table', title: '7. การตรวจเยี่ยมความเสี่ยงในเดือน', columns: ['รหัส', 'วันที่', 'หน่วยงาน', 'คะแนน', 'ข้อไม่ผ่าน', 'ข้อสังเกต'], widths: [10, 11, 20, 10, 10, 39],
      rows: rounds.map(r => [r.roundId, fmtD_(r.roundDate), r.dept, r.score + '%', r.findings, txt(r.note).slice(0, 140)]) },
    { type: 'table', title: '8. บทเรียนที่เผยแพร่ในเดือน', columns: ['รหัส', 'หัวข้อ', 'เปิดอ่าน', 'ทำแบบทดสอบ', 'ตอบถูกทุกข้อ'], widths: [10, 54, 12, 12, 12],
      rows: lessons.map(l => [l.lessonId, l.title, Number(l.views) || 0, Number(l.attempts) || 0, Number(l.correct) || 0]) },
    { type: 'table', title: '9. ตัวชี้วัดระบบบริหารความเสี่ยง ปี ' + year + ' (สะสม)', columns: ['ข้อ', 'ตัวชี้วัด', 'เป้าหมาย', 'ผล', 'รายละเอียด', 'ผ่าน'], widths: [5, 41, 12, 10, 22, 10],
      rows: kpis.map(k => [k.no, k.name, k.target, k.value === null ? '-' : k.value + (k.unit === '%' ? '%' : k.unit ? ' ' + k.unit : ''), k.detail, k.pass === null ? '-' : k.pass ? '✓' : '✗']) },
    { type: 'table', title: '10. ติดตามมติที่ประชุมครั้งก่อน', columns: ['ID', 'มติ/ข้อสั่งการ', 'ผู้รับผิดชอบ', 'กำหนด', 'สถานะ'], widths: [8, 50, 18, 12, 12],
      rows: resolutions.map(a => [a.actionId, a.action, a.ownerDept + (a.ownerName ? ' • ' + a.ownerName : ''), fmtD_(a.dueDate), a.status]) },
    { type: 'table', title: '11. มติที่ประชุมครั้งนี้ (บันทึกระหว่างประชุม แล้วเพิ่มเป็น CAPA ประเภท "มติที่ประชุม")', columns: ['ลำดับ', 'มติ/ข้อสั่งการ', 'ผู้รับผิดชอบ', 'กำหนด'], widths: [8, 60, 20, 12],
      rows: [1, 2, 3, 4, 5, 6].map(i => [String(i), ' ', ' ', ' ']) }
  ];
  const ai = aiSummaryCached_(gy + '-' + ('0' + month).slice(-2));
  if (ai) {
    sections.push({ type: 'pagebreak' });
    sections.push({ type: 'text', title: '12. สรุปประเด็นประจำเดือนโดย AI (ร่าง — ทีมต้องทบทวน)', text: ai.result.summary || '' });
    if ((ai.result.themes || []).length) sections.push({ type: 'table', columns: ['ประเด็น', 'จำนวน', 'IR', 'ข้อสังเกต'], widths: [24, 8, 20, 48],
      rows: ai.result.themes.map(t => [t.title, t.count, (t.irNos || []).join(', '), t.insight]) });
    if ((ai.result.actions || []).length) sections.push({ type: 'table', title: 'ข้อเสนอเชิงระบบ', columns: ['ข้อเสนอ', 'ระดับความแข็งแรง', 'ผู้รับผิดชอบที่เสนอ'], widths: [60, 18, 22],
      rows: ai.result.actions.map(a => [a.action, a.strength, a.owner]) });
  }
  return { title: 'เอกสารประกอบการประชุมคณะกรรมการบริหารความเสี่ยง', subtitle: 'ประจำเดือน' + mName, orientation: 'landscape', hospital: s.HOSPITAL_NAME, sections: sections };
}

/* =========================================================================
 * 24) AI ช่วยเพิ่มเติม (Claude) — ข้อมูลผ่าน deidentify_ ก่อนส่งทุกครั้ง
 *     - aiSuggestReport: พนักงานกดขอคำแนะนำประเภท/ระดับขณะกรอกรายงาน (จำกัดครั้งต่อชั่วโมง)
 *     - aiMonthlySummary: สรุปประเด็นประจำเดือนให้คณะกรรมการ (เก็บผลไว้ในชีต AiSummaries)
 *   similarCases ไม่ใช้ AI — เทียบความคล้ายของข้อความ (character trigram) + ประเภท ภายในระบบเอง
 * ========================================================================= */
function aiSuggestReport(d) {
  const s = settings_(); d = d || {};
  if (!aiReady_(s)) throw new Error('ระบบยังไม่เปิดใช้ AI');
  const lim = Number(s.AI_PUBLIC_HOURLY);
  if (!(lim > 0)) throw new Error('ปิดการใช้ AI ในแบบรายงานอยู่');
  const text = deidentify_(clean_(d.description)).slice(0, 1500);
  if (text.replace(/\s/g, '').length < 15) throw new Error('กรุณาเขียนรายละเอียดเหตุการณ์ก่อน (อย่างน้อย 1–2 ประโยค)');
  const cache = CacheService.getScriptCache(), k = 'ai_pub_' + Utilities.formatDate(new Date(), TZ, 'yyyyMMddHH');
  const n = Number(cache.get(k) || 0) + 1;
  if (n > lim) throw new Error('มีผู้ใช้ AI ครบโควตาชั่วโมงนี้แล้ว — กรุณาเลือกเองตามคู่มือ');
  cache.put(k, String(n), 3700);
  aiQuota_(s);
  const L = lists_();
  const sev = SEVERITY.clinical.concat(SEVERITY.general).map(x => x.code + ' = ' + x.label).join('\n');
  const system = 'คุณเป็นผู้ช่วยทีมบริหารความเสี่ยงโรงพยาบาลตามมาตรฐาน HA ประเทศไทย ช่วยพนักงานจัดประเภทรายงานอุบัติการณ์ ' +
    'ตอบเป็น JSON เท่านั้น เลือกค่าจากรายการที่ให้แบบตรงตัวอักษร ประเมินระดับความรุนแรงจาก "ผลที่เกิดขึ้นจริง" ไม่ใช่ที่อาจเกิด ' +
    'ความเสี่ยงทางคลินิก (ประเภท 1.x) ใช้ระดับ A–I ความเสี่ยงทั่วไป (2.x) ใช้ระดับ 1–5';
  const prompt = 'ประเภทเหตุการณ์ (เลือก 1–3):\n' + (L['ประเภทเหตุการณ์'] || []).join('\n') +
    '\n\nประเภทความเสี่ยง (เลือก 1):\n' + (L['ประเภทความเสี่ยง'] || []).join('\n') + '\n\n2P Safety Goals (เลือก 1 หรือว่าง):\n' + (L['2P Safety Goals'] || []).join('\n') +
    '\n\nระดับความรุนแรง:\n' + sev + '\n\nประเภทผู้ป่วย: ' + clean_(d.patientType) + '\nสถานที่: ' + clean_(d.location) +
    '\nรายละเอียดเหตุการณ์ (ลบข้อมูลระบุตัวตนแล้ว):\n' + text + (d.immediateAction ? '\nการแก้ไขเบื้องต้น: ' + deidentify_(clean_(d.immediateAction)).slice(0, 500) : '') +
    '\n\nตอบ JSON: {"eventTypes":["..."],"riskCategory":"...","severity":"รหัสระดับ","safetyGoal":"...","reason":"เหตุผลสั้น ๆ 1–2 ประโยคภาษาไทย","needsMoreInfo":"ข้อมูลที่ควรเขียนเพิ่ม (ถ้ามี)"}';
  const r = callClaude_(system, prompt, s, 1500);
  const o = aiParseJson_(r.text, r.stop);
  const pick = (v, list) => list.indexOf(String(v || '').trim()) >= 0 ? String(v).trim() : '';
  const ev = (Array.isArray(o.eventTypes) ? o.eventTypes : [o.eventTypes]).map(v => pick(v, L['ประเภทเหตุการณ์'] || [])).filter(Boolean).slice(0, 3);
  const cat = pick(o.riskCategory, L['ประเภทความเสี่ยง'] || []);
  let sv = String(o.severity || '').trim().toUpperCase().charAt(0);
  const grp = /^1\./.test(cat) ? 'clinical' : /^2\./.test(cat) ? 'general' : '';
  if (!sevGroup_(sv) || (grp && sevGroup_(sv) !== grp)) sv = '';
  log_('public', 'AI_SUGGEST', '', r.model + ' in:' + (r.usage.input_tokens || 0) + ' out:' + (r.usage.output_tokens || 0));
  return { eventTypes: ev, riskCategory: cat, severity: sv, safetyGoal: pick(o.safetyGoal, L['2P Safety Goals'] || []),
    reason: String(o.reason || '').slice(0, 300), needsMoreInfo: String(o.needsMoreInfo || '').slice(0, 300) };
}

function trigrams_(t) {
  const x = deidentify_(String(t || '')).toLowerCase().replace(/\[[^\]]*\]/g, '').replace(/[\s.,:;()\-\/"'!?0-9]+/g, '');
  const set = {}; for (let i = 0; i + 3 <= x.length; i++) set[x.substr(i, 3)] = 1;
  return set;
}
function jaccard_(a, b) {
  const ka = Object.keys(a); if (!ka.length) return 0;
  let inter = 0; ka.forEach(k => { if (b[k]) inter++; });
  return inter / (ka.length + Object.keys(b).length - inter);
}
function similarCases(token, irNo) {
  const user = auth_(token, ['ADMIN', 'RM', 'DEPT']);
  const s = settings_();
  const all = readAll_(SH.INC);
  const me = all.find(x => normIr_(x.irNo) === normIr_(irNo));
  if (!me) throw new Error('ไม่พบ IR ' + irNo);
  if (!canSee_(user, me)) throw new Error('ไม่มีสิทธิ์');
  const openPool = String(s.PUBLIC_REGISTER).toUpperCase() !== 'FALSE';
  const pool = all.filter(r => r !== me && (openPool || canSee_(user, r)));
  const tg = trigrams_(me.description), ev = splitList_(me.eventTypes);
  const rca = {}; readAll_(SH.RCA).forEach(x => rca[normIr_(x.irNo)] = x);
  const acts = {}; readAll_(SH.CAPA).forEach(a => { if (a.irNo) (acts[normIr_(a.irNo)] = acts[normIr_(a.irNo)] || []).push(a); });
  return pool.map(r => {
    let sc = jaccard_(tg, trigrams_(r.description));
    if (r.riskCategory === me.riskCategory) sc += 0.08;
    sc += Math.min(0.16, splitList_(r.eventTypes).filter(t => ev.indexOf(t) >= 0).length * 0.08);
    return { r: r, sc: sc };
  }).filter(x => x.sc >= 0.18).sort((a, b) => b.sc - a.sc).slice(0, 5).map(x => {
    const k = normIr_(x.r.irNo), rc = rca[k];
    return { irNo: x.r.irNo, incidentDate: fmtD_(x.r.incidentDate), riskCategory: x.r.riskCategory, severity: String(x.r.severity), status: x.r.status,
      respDepts: x.r.respDepts, score: Math.round(x.sc * 100), canOpen: canSee_(user, x.r),
      summary: deidentify_(x.r.description).slice(0, 220), rootCause: rc ? deidentify_(rc.rootCauses).slice(0, 240) : '',
      actions: (acts[k] || []).filter(a => a.status !== 'ยกเลิก').map(a => ({ action: deidentify_(a.action).slice(0, 160), strength: String(a.strength || '').split(' ')[0], status: a.status, effectiveness: a.effectiveness || '' })) };
  });
}

function aiSummaryCached_(key) {
  const row = readAll_(SH.AISUM).filter(x => (x.month instanceof Date ? monthKey_(x.month) : String(x.month)) === key).pop();
  if (!row) return null;
  try { return { result: JSON.parse(row.result), model: row.model, createdBy: row.createdBy, createdAt: fmtDT_(row.createdAt) }; } catch (e) { return null; }
}
function aiMonthlySummary(token, yearBE, month, force) {
  const user = auth_(token, ['ADMIN', 'RM']);
  const s = settings_();
  const gy = Number(yearBE) - 543, m = Number(month);
  if (!(m >= 1 && m <= 12) || !(gy > 2000)) throw new Error('เดือน/ปีไม่ถูกต้อง');
  const key = gy + '-' + ('0' + m).slice(-2);
  const hit = aiSummaryCached_(key);
  if (hit && !force) return Object.assign({ cached: true, month: key }, hit);
  if (!aiReady_(s)) throw new Error('ระบบยังไม่เปิดใช้ AI (ตั้งค่า Claude API key ที่เมนูในชีต)');
  const all = readAll_(SH.INC);
  const rows = all.filter(r => { const d = incDate_(r); return d && monthKey_(d) === key; });
  if (!rows.length) throw new Error('ไม่มีรายงานในเดือนนี้');
  aiQuota_(s);
  const mEnd = new Date(gy, m, 0, 23, 59, 59);
  const sig = repeatSignals_(all, s, mEnd);
  const cmps = readAll_(SH.CMP).filter(c => c.receivedAt instanceof Date && monthKey_(c.receivedAt) === key);
  const list = rows.slice(0, 150).map(r => r.irNo + ' | ' + r.riskCategory + ' | ระดับ ' + r.severity + ' | ' + splitList_(r.eventTypes).join('/') + ' | ' + (r.respDepts || '') + ' | ' +
    deidentify_(String(r.description).replace(/\s+/g, ' ')).slice(0, 220)).join('\n');
  const system = 'คุณเป็นที่ปรึกษาด้านความปลอดภัยผู้ป่วยและการบริหารความเสี่ยงโรงพยาบาลตามมาตรฐาน HA ประเทศไทย มุมมองเชิงระบบ ไม่กล่าวโทษบุคคล ' +
    'ตอบเป็นภาษาไทยในรูปแบบ JSON เท่านั้น อ้างอิงเลข IR ที่ให้มาจริงเท่านั้น ห้ามแต่งข้อมูล';
  const prompt = 'สรุปรายงานอุบัติการณ์เดือน ' + MONTHS_TH[m - 1] + ' ' + yearBE + ' (' + rows.length + ' เรื่อง' + (rows.length > 150 ? ' แสดง 150 เรื่องแรก' : '') + ')\n' +
    'รูปแบบ: IR | ประเภทความเสี่ยง | ระดับ | ประเภทเหตุการณ์ | แผนกที่ต้องแก้ไข | รายละเอียด (ลบข้อมูลระบุตัวตนแล้ว)\n' + list +
    '\n\nสัญญาณเหตุการณ์ซ้ำ: ' + (sig.length ? sig.map(g => g.dept + ' • ' + g.eventType + ' ' + g.count + ' ครั้ง').join('; ') : 'ไม่มี') +
    '\nข้อร้องเรียนในเดือน: ' + cmps.length + ' เรื่อง' + (cmps.length ? ' (' + cmps.map(c => c.category).join(', ') + ')' : '') +
    '\n\nตอบ JSON: {"summary":"ภาพรวม 3–5 ประโยค","themes":[{"title":"ประเด็น","count":จำนวน,"irNos":["No.xxxx"],"insight":"ข้อสังเกตเชิงระบบ"}],' +
    '"emerging":["ความเสี่ยงที่เริ่มเห็นแนวโน้ม"],"actions":[{"action":"ข้อเสนอเชิงระบบที่ทำได้จริง","strength":"Strong/Intermediate/Weak","owner":"หน่วยงาน/ทีมที่ควรรับผิดชอบ"}],' +
    '"positive":["สิ่งที่ทำได้ดี เช่น การรายงาน near miss"]} — themes 3–6 ข้อ actions 3–5 ข้อ เน้น Strong/Intermediate';
  const r = callClaude_(system, prompt, s, Math.max(8000, Number(s.AI_MAX_TOKENS) || 0));
  const o = aiParseJson_(r.text, r.stop);
  const valid = {}; rows.forEach(x => valid[normIr_(x.irNo)] = x.irNo);
  const result = {
    summary: String(o.summary || '').slice(0, 1500),
    themes: (o.themes || []).slice(0, 8).map(t => ({ title: String(t.title || '').slice(0, 120), count: Number(t.count) || 0,
      irNos: (t.irNos || []).map(x => valid[normIr_(x)]).filter(Boolean).slice(0, 12), insight: String(t.insight || '').slice(0, 500) })),
    emerging: (o.emerging || []).slice(0, 6).map(x => String(x).slice(0, 300)),
    actions: (o.actions || []).slice(0, 6).map(a => ({ action: String(a.action || '').slice(0, 400), strength: String(a.strength || '').slice(0, 20), owner: String(a.owner || '').slice(0, 80) })),
    positive: (o.positive || []).slice(0, 5).map(x => String(x).slice(0, 300)), incidents: rows.length
  };
  append_(SH.AISUM, { month: key, result: JSON.stringify(result), model: r.model, createdBy: user.displayName, createdAt: new Date() });
  log_(user.username, 'AI_MONTHLY', key, r.model + ' in:' + (r.usage.input_tokens || 0) + ' out:' + (r.usage.output_tokens || 0));
  return { cached: false, month: key, result: result, model: r.model, createdBy: user.displayName, createdAt: fmtDT_(new Date()) };
}

/* =========================================================================
 * 25) สำรองข้อมูลรายสัปดาห์ + นโยบายระยะเวลาเก็บข้อมูล (PDPA)
 *   - weeklyMaintenance: ทริกเกอร์ทุกวันอาทิตย์ 02:00 น. (ติดตั้งจากเมนู 3)
 *   - สำรอง = ทำสำเนาทั้งไฟล์ไว้ในโฟลเดอร์ "RM Backup" ของเจ้าของระบบ เก็บ BACKUP_KEEP ไฟล์ล่าสุด
 *     ห้ามแชร์โฟลเดอร์นี้ (มีข้อมูลผู้ป่วยและรหัสผ่านที่เข้ารหัสแล้ว)
 *   - PDPA: เรื่องที่ปิดแล้วครบ RETAIN_PHI_YEARS ปี → ลบ HN, ชื่อผู้รายงาน, ชื่อ/ช่องทางติดต่อผู้ร้องเรียน
 *     และลบชื่อ/เลขที่หลุดอยู่ในข้อความ (deidentify_) — สถิติ ประเภท ระดับ RCA/CAPA ยังอยู่ครบ
 *     ไฟล์สำรองเก่าจะหมดอายุตามรอบ จึงไม่มีข้อมูลที่ลบแล้วค้างเกิน BACKUP_KEEP สัปดาห์
 * ========================================================================= */
function weeklyMaintenance(e) {
  requireOwner_(e);
  const s = settings_();
  try { backup_(s); } catch (x) { log_('system', 'BACKUP_ERROR', '', x.message); }
  try { pdpaPurge_(s, new Date()); } catch (x) { log_('system', 'PDPA_ERROR', '', x.message); }
}
function backupNow() {
  requireOwner_();
  const r = backup_(settings_(), true);
  safeAlert_('สำรองข้อมูลแล้ว: ' + r.name + '\nโฟลเดอร์: ' + r.folderUrl + '\nเก็บไว้ ' + r.kept + ' ไฟล์ล่าสุด' + (r.trashed ? ' (ย้ายไฟล์เก่า ' + r.trashed + ' ไฟล์ไปถังขยะ)' : '') +
    '\n\n⚠️ ห้ามแชร์โฟลเดอร์นี้ — มีข้อมูลผู้ป่วย');
}
function backup_(s, force) {
  const keep = Number(s.BACKUP_KEEP);
  if (!(keep > 0) && !force) return null;
  const props = PropertiesService.getScriptProperties();
  const book = ss_();
  let folder = null;
  const fid = props.getProperty('BACKUP_FOLDER_ID');
  if (fid) { try { folder = DriveApp.getFolderById(fid); if (folder.isTrashed && folder.isTrashed()) folder = null; } catch (x) { folder = null; } }
  if (!folder) {
    folder = DriveApp.createFolder('RM Backup — ' + (s.HOSPITAL_NAME || 'โรงพยาบาล'));
    folder.setDescription && folder.setDescription('สำเนาสำรองระบบบริหารความเสี่ยง (อัตโนมัติ) — ห้ามแชร์: มีข้อมูลผู้ป่วย');
    props.setProperty('BACKUP_FOLDER_ID', folder.getId());
  }
  const prefix = 'RM-backup ';
  const name = prefix + Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HHmm');
  DriveApp.getFileById(book.getId()).makeCopy(name, folder);
  const files = [];
  const it = folder.getFiles();
  while (it.hasNext()) { const f = it.next(); if (String(f.getName()).indexOf(prefix) === 0) files.push(f); }
  files.sort((a, b) => String(b.getName()).localeCompare(String(a.getName())));
  const lim = Math.max(1, keep || 12);
  let trashed = 0;
  files.slice(lim).forEach(f => { f.setTrashed(true); trashed++; });
  log_('system', 'BACKUP', name, 'เก็บ ' + Math.min(files.length, lim) + ' ไฟล์, ลบเก่า ' + trashed);
  return { name: name, folderUrl: folder.getUrl(), kept: Math.min(files.length, lim), trashed: trashed };
}

function pdpaPurgeNow() {
  requireOwner_();
  const s = settings_();
  const yrs = Number(s.RETAIN_PHI_YEARS);
  if (!(yrs > 0)) { safeAlert_('ปิดการลบข้อมูลอยู่ (RETAIN_PHI_YEARS = 0 ในชีต Settings)'); return; }
  const prev = pdpaPurge_(s, new Date(), true);
  let go = true;
  try {
    const ui = SpreadsheetApp.getUi();
    go = ui.alert('ลบข้อมูลระบุตัวตน (PDPA)', 'พบเรื่องที่ปิดแล้วเกิน ' + yrs + ' ปี: IR ' + prev.incidents + ' เรื่อง, ข้อร้องเรียน ' + prev.complaints + ' เรื่อง, บันทึกการใช้งานเก่า ' + prev.logs + ' แถว\n' +
      'จะลบ HN / ชื่อ / ช่องทางติดต่อ ออก (สถิติยังอยู่) — ย้อนกลับไม่ได้ ยกเว้นกู้จากไฟล์สำรอง\n\nดำเนินการต่อ?', ui.ButtonSet.YES_NO) === ui.Button.YES;
  } catch (x) { /* ไม่มีหน้าจอ → ดำเนินการ */ }
  if (!go) return;
  const r = pdpaPurge_(s, new Date());
  safeAlert_('ลบข้อมูลระบุตัวตนแล้ว: IR ' + r.incidents + ' เรื่อง, ข้อร้องเรียน ' + r.complaints + ' เรื่อง, บันทึกการใช้งาน ' + r.logs + ' แถว');
}
function pdpaPurge_(s, now, dryRun) {
  const yrs = Number(s.RETAIN_PHI_YEARS), out = { incidents: 0, complaints: 0, logs: 0 };
  if (yrs > 0) {
    const cut = new Date(now); cut.setFullYear(cut.getFullYear() - yrs);
    const old = (d) => d instanceof Date && d < cut;
    readAll_(SH.INC).forEach(r => {
      if (r.purgedAt) return;
      const closed = r.status === 'ปิดเรื่อง' || r.source === 'Legacy';
      if (!closed || !old(r.closedAt instanceof Date ? r.closedAt : r.incidentDate)) return;
      out.incidents++;
      if (dryRun) return;
      r.hn = ''; if (r.reporterName && r.reporterName !== '(ไม่ประสงค์ออกนาม)') r.reporterName = '(ลบตามนโยบาย PDPA)';
      ['description', 'immediateAction', 'reviewNote', 'feedback'].forEach(k => { if (r[k]) r[k] = deidentify_(r[k]); });
      r.purgedAt = now;
      writeRow_(SH.INC, r._row, r);
    });
    readAll_(SH.CMP).forEach(c => {
      if (c.purgedAt || c.status !== 'ปิดเรื่อง' || !old(c.closedAt instanceof Date ? c.closedAt : c.receivedAt)) return;
      out.complaints++;
      if (dryRun) return;
      c.complainant = '(ลบตามนโยบาย PDPA)'; c.contact = '';
      ['detail', 'investigation', 'response', 'outcome'].forEach(k => { if (c[k]) c[k] = deidentify_(c[k]); });
      c.purgedAt = now;
      writeRow_(SH.CMP, c._row, c);
    });
  }
  const ly = Number(s.RETAIN_LOG_YEARS);
  if (ly > 0) {
    const lcut = new Date(now); lcut.setFullYear(lcut.getFullYear() - ly);
    const sh = sheet_(SH.LOG), last = sh.getLastRow();
    if (last > 1) {
      const ts = sh.getRange(2, 1, last - 1, 1).getValues();
      let n = 0; while (n < ts.length && ts[n][0] instanceof Date && ts[n][0] < lcut) n++;   // บันทึกเรียงตามเวลา → ลบจากบนลงล่าง
      out.logs = n;
      if (n && !dryRun) { sh.deleteRows(2, n); dirty_(SH.LOG); }
    }
  }
  if (!dryRun && (out.incidents || out.complaints || out.logs)) log_('system', 'PDPA_PURGE', '', 'IR ' + out.incidents + ', ข้อร้องเรียน ' + out.complaints + ', log ' + out.logs);
  return out;
}
