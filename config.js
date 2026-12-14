/*
 * ตั้งค่าที่อยู่ API ของระบบ (URL ของ Apps Script Web App ที่ลงท้ายด้วย /exec)
 * ได้จาก Apps Script → ทำให้ใช้งานได้ → จัดการการทำให้ใช้งานได้ → คัดลอก "URL ของเว็บแอป"
 * ตัวอย่าง: 'https://script.google.com/macros/s/AKfycbx.../exec'
 */
window.RM_API = 'https://script.google.com/macros/s/AKfycbysm_sP6ZeNfiphp_Oje1jz3X5waaFLAU0N4ugoK72cpyjR6vf_mtwZJUgre_ukXue6/exec';

/*
 * Web Push (แจ้งเตือนบนมือถือ/คอมพิวเตอร์) — ค่าจาก Firebase Console
 *   ⚙️ Project settings → General → Your apps (Web) → SDK setup and configuration → Config
 *   และ Cloud Messaging → Web Push certificates → Key pair (ใส่ใน vapidKey)
 * ค่าเหล่านี้เปิดเผยได้ (เป็นค่าสาธารณะของเว็บ) — ห้ามใส่ไฟล์กุญแจ service account ที่นี่เด็ดขาด
 * ปล่อยเป็น null = ปิดการแจ้งเตือน (ปุ่มกระดิ่งจะไม่แสดง)
 */
window.RM_PUSH = null;
/* ตัวอย่างเมื่อได้ค่าแล้ว:
window.RM_PUSH = {
  apiKey: 'AIza...',
  authDomain: 'xxxx.firebaseapp.com',
  projectId: 'xxxx',
  messagingSenderId: '1234567890',
  appId: '1:1234567890:web:abcdef',
  vapidKey: 'B...'
};
*/
