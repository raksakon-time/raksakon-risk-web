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
