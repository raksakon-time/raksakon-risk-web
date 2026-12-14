# ระบบบริหารความเสี่ยงโรงพยาบาล (RM) — มาตรฐาน HA

หน้าเว็บอยู่บน **GitHub Pages** ข้อมูลอยู่ใน **Google Sheet** โดยมี **Google Apps Script** เป็น API เบื้องหลัง

```
พนักงาน / ทีม RM ──► https://<บัญชี>.github.io/<repo>/  (index.html + config.js)
                              │  fetch (POST)
                              ▼
                    Apps Script Web App (/exec)  ──►  Google Sheet (Incidents, RCA, CAPA, ...)
                              │
                              └──► Claude API (AI ช่วยวิเคราะห์ RCA), Gmail (แจ้งเตือน)
```

## ไฟล์ใน repository

| ไฟล์ | หน้าที่ |
| --- | --- |
| `index.html` | หน้าเว็บทั้งหมด (GitHub Pages เสิร์ฟไฟล์นี้) |
| `config.js` | **ที่อยู่ API** — ใส่ URL ของ Apps Script Web App |
| `.nojekyll` | บอก GitHub Pages ให้เสิร์ฟไฟล์ตามที่เป็น |
| `apps-script/Code.gs` | โค้ดฝั่งเซิร์ฟเวอร์ — **ต้องวางใน Apps Script ของชีต** |
| `apps-script/Index.html` | หน้าเว็บเวอร์ชัน Apps Script (สำรอง ลิงก์เดิมยังใช้ได้) |
| `apps-script/appsscript.json` | ค่าตั้งโปรเจกต์ Apps Script |

## ติดตั้ง (ครั้งแรก)

### 1. อัปเดต Apps Script ให้เป็น API

1. เปิด Google Sheet ของระบบ → **ส่วนขยาย → Apps Script**
2. วาง `apps-script/Code.gs` ทับไฟล์ `Code.gs` เดิม (และ `Index.html` ถ้าต้องการให้ลิงก์เดิมเป็นเวอร์ชันล่าสุดด้วย) → บันทึก
3. **ทำให้ใช้งานได้ → จัดการการทำให้ใช้งานได้ →** กดไอคอนดินสอ (แก้ไข) → **เวอร์ชัน: เวอร์ชันใหม่** → **ทำให้ใช้งานได้**
   - ดำเนินการในฐานะ: **ฉัน**
   - ผู้มีสิทธิ์เข้าถึง: **ทุกคน**
4. คัดลอก **URL ของเว็บแอป** (ลงท้ายด้วย `/exec`) — URL เดิมจะไม่เปลี่ยนถ้าแก้ไขการทำให้ใช้งานได้เดิม

### 2. ใส่ไฟล์ลง GitHub

1. สร้าง repository ใหม่ (เช่น `rm-system`) หรือเปิด repository ที่มีอยู่
2. **Add file → Upload files** → ลากไฟล์ทั้งหมดในโฟลเดอร์นี้ขึ้นไป → **Commit changes**
3. เปิดไฟล์ `config.js` บน GitHub → กดไอคอนดินสอ → วาง URL จากขั้นที่ 1:
   ```js
   window.RM_API = 'https://script.google.com/macros/s/AKfycbx.../exec';
   ```
   → **Commit changes**

### 3. เปิด GitHub Pages

1. repository → **Settings → Pages**
2. Source: **Deploy from a branch** → Branch: **main** / **(root)** → **Save**
3. รอ 1–2 นาที ลิงก์จะขึ้นด้านบน เช่น `https://<บัญชี>.github.io/rm-system/`
4. เปิดลิงก์ → ทดสอบส่งรายงาน 1 ฉบับ และเข้าสู่ระบบทีมความเสี่ยง

> GitHub Pages บนบัญชีฟรีใช้ได้กับ repository แบบ **Public** เท่านั้น ถ้าต้องการ Private ต้องใช้ GitHub Pro/Team
> โค้ดเห็นได้ แต่ **ข้อมูลผู้ป่วยไม่อยู่บน GitHub** (อยู่ใน Google Sheet) และ API key ของ Claude เก็บใน Apps Script

### (ไม่บังคับ) ใช้โดเมนของโรงพยาบาล

Settings → Pages → **Custom domain** เช่น `rm.โรงพยาบาล.go.th` แล้วให้ IT เพิ่ม DNS แบบ `CNAME` ชี้ไปที่ `<บัญชี>.github.io` และติ๊ก **Enforce HTTPS**

## อัปเดตระบบภายหลัง

| แก้อะไร | ทำที่ไหน |
| --- | --- |
| หน้าเว็บ (`index.html`) | อัปโหลดทับบน GitHub → ขึ้นจริงใน 1–2 นาที |
| โค้ดเซิร์ฟเวอร์ (`Code.gs`) | วางใน Apps Script → **จัดการการทำให้ใช้งานได้ → แก้ไข → เวอร์ชันใหม่** (ถ้าไม่ทำ จะยังใช้โค้ดเก่า) |
| ค่าตั้ง / รายชื่อแผนก / ผู้ใช้ | แก้ในชีต `Settings`, `Lists`, `Users` ได้ทันที |

## แก้ปัญหา

| อาการ | สาเหตุที่พบบ่อย |
| --- | --- |
| "ยังไม่ได้ตั้งค่าที่อยู่ API" | ยังไม่ได้ใส่ URL ใน `config.js` |
| "เชื่อมต่อเซิร์ฟเวอร์ไม่ได้" | URL ผิด / ไม่ได้ลงท้าย `/exec` / ผู้มีสิทธิ์เข้าถึงไม่ใช่ "ทุกคน" |
| "ไม่รู้จักคำสั่ง ..." | วาง `Code.gs` ใหม่แล้วแต่ยังไม่ได้ทำ **เวอร์ชันใหม่** |
| แก้ไฟล์แล้วหน้าเว็บไม่เปลี่ยน | GitHub Pages แคชไว้ ~10 นาที → กด Ctrl+F5 |

## ความปลอดภัย

- API เรียกได้เฉพาะฟังก์ชันในรายการที่อนุญาต (`apiFunctions_` ใน `Code.gs`)
- ฟังก์ชันผู้ดูแล (setup, นำเข้าข้อมูล, ตั้งค่า API key, trigger) ใช้ได้เฉพาะเจ้าของระบบจากเมนูในชีต
- ข้อมูลที่ต้องล็อกอิน (ทะเบียนเต็ม, RCA, รายงาน) ตรวจสิทธิ์ด้วย token ทุกคำขอ; ทะเบียนสาธารณะปิดบัง HN/ชื่อบุคคล
- หน้าเว็บตั้ง `noindex` ไม่ให้เครื่องมือค้นหาเก็บเข้าดัชนี

## แจ้งเตือน Web Push (Firebase Cloud Messaging)

ส่งแจ้งเตือนถึงมือถือ/คอมพิวเตอร์ของ ADMIN, ทีม RM และหัวหน้าแผนก — ฟรี ไม่มีค่าใช้จ่าย

| เหตุการณ์ | ADMIN / RM | หัวหน้าแผนกที่ต้องแก้ไข |
| --- | --- | --- |
| รายงานใหม่ | ทุกฉบับ | เฉพาะแผนกตน |
| Sentinel (G–I, 5) | แจ้งด่วน ค้างบนจอ | แจ้งด่วน |
| สรุปงานค้าง 07:00 น. | ทั้ง รพ. | เฉพาะแผนกตน |
| สถานะ IR เปลี่ยน | — | ✅ |
| ประกาศ (ADMIN/RM ส่งจากปุ่ม 🔔) | ✅ | ✅ |

ข้อความแจ้งเตือนไม่มี HN ชื่อบุคคล หรือรายละเอียดเหตุการณ์ เปิด/ปิดแต่ละชนิดได้ในชีต Settings (`PUSH_*`)

### ไฟล์ที่เกี่ยวข้อง

| ไฟล์ | หน้าที่ |
| --- | --- |
| `firebase-messaging-sw.js` | service worker รับแจ้งเตือน (ไม่ต้องแก้) |
| `manifest.webmanifest`, `icon-*.png`, `badge-72.png` | ทำให้เพิ่มเป็นแอปบนหน้าจอโฮมได้ (จำเป็นสำหรับ iPhone) |
| `config.js` → `window.RM_PUSH` | ค่า Firebase ฝั่งเว็บ (เปิดเผยได้) |
| Script Properties → `FCM_SERVICE_ACCOUNT` | กุญแจส่งแจ้งเตือน (ลับ) — ตั้งจากเมนูในชีต ห้ามใส่ใน GitHub |

### ตั้งค่า (ครั้งเดียว)

1. **สร้างโปรเจกต์ Firebase** — [console.firebase.google.com](https://console.firebase.google.com) → Add project (ปิด Google Analytics ได้) → แผน Spark (ฟรี)
2. **เพิ่มเว็บแอป** — ⚙️ Project settings → General → Your apps → `</>` Web → ตั้งชื่อ (ไม่ต้องติ๊ก Hosting) → คัดลอกค่า `firebaseConfig`
3. **สร้าง VAPID key** — Project settings → Cloud Messaging → Web configuration → Web Push certificates → **Generate key pair** → คัดลอก Key pair
4. **ใส่ค่าใน `config.js`** — `window.RM_PUSH = { apiKey, authDomain, projectId, messagingSenderId, appId, vapidKey }`
5. **สร้างกุญแจบัญชีบริการ** — Project settings → Service accounts → **Generate new private key** → ได้ไฟล์ `.json` (เก็บเป็นความลับ)
6. **อัปเดต Apps Script** — วาง `Code.gs` ใหม่ → บันทึก → เมนูในชีต **ระบบความเสี่ยง HA → 1) ติดตั้งระบบ** (สร้างชีต PushTokens + ค่าตั้ง PUSH_*) → **ทำให้ใช้งานได้ → จัดการ → แก้ไข → เวอร์ชันใหม่**
7. **ใส่กุญแจ** — เมนู **ตั้งค่า Web Push (กุญแจ Firebase)** → เปิดไฟล์ `.json` ด้วย Notepad คัดลอกทั้งหมดมาวาง → ระบบทดสอบขอสิทธิ์ให้ทันที แล้วลบไฟล์ `.json` ออกจากเครื่อง
8. **ทดสอบ** — เปิดเว็บ → เข้าสู่ระบบ ADMIN → กด 🔔 → เปิดการแจ้งเตือน → ส่งทดสอบ

**iPhone/iPad (iOS 16.4+)**: ต้องเปิดเว็บใน Safari → แชร์ → เพิ่มไปยังหน้าจอโฮม → เปิดจากไอคอน → เข้าสู่ระบบ → 🔔 จึงจะรับแจ้งเตือนได้
