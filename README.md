# Lab 06 - FET Bias & Q-Point Analyzer (ต่อยอด Lab 5)

ENG29 2121 — FET Bias & Q-Point Analyzer (N-channel DC bias)  
ต่อยอดจากโปรเจกต์ Lab 5 (`B6610555_Lab5`) ให้ครอบคลุม JFET / d-MOSFET / e-MOSFET และวงจรไบอัส EE01–EE09 พร้อมกราฟ Q-point, ตรวจ Operating Region และ Web UI ที่ใช้งานได้จริง

---

## สมาชิกกลุ่ม / Student IDs

- นายธีรศักดิ์ นุขุนทด (B6610555)

---

## Repository / Live Demo

- **▶ Live Demo — เปิด Web UI ได้ทันที (GitHub Pages, ไม่ต้องรันเซิร์ฟเวอร์):** https://teewisak11997-ops.github.io/B6610555_Lab6/
- **GitHub Repository (Lab 6):** https://github.com/teewisak11997-ops/B6610555_Lab6.git
- **ต่อยอดจาก Lab 5:** https://github.com/teewisak11997-ops/B6610555_Lab5.git

> คณาจารย์สามารถเปิด **FET Bias & Q-Point Analyzer - Lab 06** ได้โดยตรงที่ https://teewisak11997-ops.github.io/B6610555_Lab6/ จากเบราว์เซอร์โดยไม่ต้องรันโปรแกรมเพิ่มเติม  
> หากต้องการรันบนเครื่องแทน ให้ใช้ `python web/server.py` แล้วเปิด `http://127.0.0.1:8000/` (ทางเลือกสำรอง ดูหัวข้อ How to Run)

---

## วิธีเปิดใช้งานระบบ Web UI (How to Run)

### Option 1: Live GitHub Pages (แนะนำ — ไม่ต้องติดตั้งหรือรันเซิร์ฟเวอร์)

- เปิดเบราว์เซอร์ไปที่: https://teewisak11997-ops.github.io/B6610555_Lab6/
- หน้าเว็บคำนวณ EE01–EE09 ฝั่งเบราว์เซอร์ด้วย `browser_solver.js` ทันที

### Option 2: Local Python Server (optional fallback)

1. Clone the repository: `git clone https://github.com/teewisak11997-ops/B6610555_Lab6.git`
2. Enter the folder: `cd B6610555_Lab6`
3. Run the server: `python web/server.py`
4. Open in browser: `http://127.0.0.1:8000/`

### Option 3: Static / Browser Mode (no Python required)

- Open `index.html` directly in a web browser (uses `browser_solver.js` to calculate all EE01–EE09 cases client-side).

---

## ภาพรวม (Project Overview)

ระบบคำนวณจุดทำงาน DC (Q-point) ของ FET แบบ N-channel จากพารามิเตอร์ที่ผู้ใช้ป้อน (หน่วย V, kΩ, mA, K=mA/V²) โดยแสดง:
- `I_DQ`, `V_GSQ`, `V_DSQ` และแรงดันโหนด `V_G`, `V_S`, `V_D`
- สมการอุปกรณ์/วงจรไบอัสที่ใช้จริง (Shockley สำหรับ JFET/d-MOSFET, Square-law สำหรับ e-MOSFET)
- สถานะ Operating Region: **Saturation (model-valid)** / **Cutoff** / **Invalid** / **Region fail (ไม่ผ่าน Saturation)**
- กราฟ 2 ชุด: **Transfer Characteristic + Bias Line (จุดตัด = Q)** และ **DC Drain Load Line (Q บนเส้นโหลด)**
- Schematic ที่เปลี่ยนตามชนิดอุปกรณ์ (JFET/d-MOSFET/e-MOSFET) และรูปแบบไบอัสจริง

ผลคำนวณอัปเดตตาม Input ปัจจุบันเสมอ (ไม่ใช้ค่าค้าง) และ **ไม่แสดง PASS/VALID มั่ว** เมื่ออยู่นอกเงื่อนไขโมเดล

---

## ขอบเขตวงจรที่รองรับ (EE01–EE09)

| Case | Device | Bias method |
|---|---|---|
| EE01 | JFET (N) | Fixed Bias |
| EE02 | JFET (N) | Self-Bias |
| EE03 | JFET (N) | Voltage-Divider Bias |
| EE04 | d-MOSFET (N, depletion) | Fixed Bias |
| EE05 | d-MOSFET (N, depletion) | Self-Bias |
| EE06 | d-MOSFET (N, depletion) | Voltage-Divider Bias |
| EE07 | e-MOSFET (N, enhancement) | Fixed Bias |
| EE08 | e-MOSFET (N, enhancement) | Voltage-Divider Bias |
| EE09 | e-MOSFET (N, enhancement) | Drain-to-Gate Feedback Bias |

> Drain-to-Gate Feedback (EE09): gate ต่อ drain ผ่าน `R_G` (`I_G≈0`) ทำให้ `V_G≈V_D` และ `V_GS = V_DD - I_D*(R_D+R_S)` (เมื่อ `R_S=0`).

---

## สมการและการตรวจ Region (Equations & Model Validity)

### JFET / d-MOSFET — Shockley
`I_D = I_DSS * (1 - V_GS/V_P)^2` (เมื่ออยู่ในช่วงที่โมเดลใช้ได้)
- Cutoff: `V_GS <= V_P` ⇒ `I_D = 0`
- JFET (N): ต้องไม่ใช้ `V_GS > 0` (reverse-biased gate) เป็นจุดทำงานปกติ
- d-MOSFET: อนุญาต `V_GS` เป็นบวกได้ (depletion-mode)

### e-MOSFET — Square-law
`I_D = K (V_GS - V_T)^2` เมื่อ `V_GS > V_T`
- Cutoff: `V_GS <= V_T` ⇒ `I_D = 0` (ไม่ใช้ Shockley กับ e-MOSFET)

### Bias relations
- Fixed Bias: `V_G = V_GG` (fixed), `V_S = I_D*R_S`, `V_GS = V_G - I_D*R_S`
- Self-Bias: `V_G ≈ 0` (ผ่าน `R_G`), `V_GS = -I_D*R_S`
- Voltage-Divider: `V_G = V_DD*R2/(R1+R2)`, `V_GS = V_G - I_D*R_S`
- Drain-to-Gate Feedback: `V_G = V_D` (`I_G≈0`), `V_GS = V_D - V_S = V_DD - I_D*(R_D+R_S)`

### Node/Load & Saturation check (ER-02 / ER-06)
`V_S = I_D*R_S`, `V_D = V_DD - I_D*R_D`, `V_DS = V_D - V_S = V_DD - I_D*(R_D+R_S)`

ตรวจเงื่อนไข Saturation (ideal model):
- JFET/d-MOSFET: `V_DS >= V_GS - V_P`
- e-MOSFET: `V_DS >= V_GS - V_T`

หากไม่ผ่านเงื่อนไข / Cutoff / ไม่มีรากทางฟิสิกส์ที่ใช้ได้ ระบบจะแสดง **WARNING/FAIL** พร้อมเหตุผล และไม่ประกาศว่า VALID

---

## กราฟ (ER-04)

1. **Transfer Characteristic + Bias Line** — แกน `V_GS (V)` vs `I_D (mA)` พล็อตเส้น transfer ของอุปกรณ์และเส้น bias relation ของวงจร แล้วทำเครื่องหมายจุดตัด **Q (`V_GSQ`, `I_DQ`)**
2. **DC Drain Load Line** — แกน `V_DS (V)` vs `I_D (mA)` พล็อตเส้นโหลด `I_D = (V_DD - V_DS)/(R_D+R_S)` และทำเครื่องหมาย **Q (`V_DSQ`, `I_DQ`)**

กราฟคำนวณจาก Input ปัจจุบันและอัปเดตเมื่อเปลี่ยนพารามิเตอร์

---

## Web UI

- เลือกกรณี EE01–EE09 (ชนิด FET + วิธีไบอัส)
- ปรับพารามิเตอร์พร้อมหน่วย (V, kΩ, mA, mA/V²) เฉพาะค่าที่เกี่ยวข้องกับวงจร
- ดู Schematic ที่สอดคล้องกับอุปกรณ์/การต่อวงจร, ผล Q-point, สมการที่ใช้จริง, และกราฟ
- ปุ่มโหลดค่าตัวอย่างตามสเปก และปุ่มตัวอย่าง Cutoff/Warning
- ทำงานแบบ static (GitHub Pages) ด้วย `browser_solver.js` หรือใช้ Python API ภายในเครื่อง

---

## How to run

### 1) Live GitHub Pages (แนะนำ — ไม่ต้องรันเซิร์ฟเวอร์)
เปิดเบราว์เซอร์ที่: https://teewisak11997-ops.github.io/B6610555_Lab6/

### 2) Local web (optional fallback)
```bash
python web/server.py
```
เปิดเบราว์เซอร์ที่: `http://127.0.0.1:8000/`

### 3) Static / Browser Mode
เปิด `index.html` โดยตรง — ใช้ `browser_solver.js` คำนวณในเบราว์เซอร์

### 4) Tests
```bash
python -m unittest discover -s tests -v
node tests/browser_solver.test.js
```

---

## โครงสร้างไฟล์
```text
.
├── index.html              # Web UI (Lab 06)
├── styles.css
├── app.js                  # UI + charts + solver orchestration
├── browser_solver.js       # Browser solver (EE01–EE09) for static hosting
├── web/
│   └── server.py           # Local static server + /api/analyze (uses src/fet_analyzer.py)
├── src/
│   ├── fet_analyzer.py     # Core DC bias/Q-point solver (EE01–EE09)
│   └── jfet_analyzer.py    # (Lab 5 legacy) JFET self-bias analyzer
├── tests/
│   ├── test_fet_analyzer.py
│   ├── test_readme.py
│   ├── test_static_site.py
│   ├── test_schematic_svg.py
│   └── browser_solver.test.js
└── README.md
```

---

## หมายเหตุ

- วิเคราะห์ DC แบบ ideal model (N-channel) เพื่อการเรียนรู้ตามรายวิชา Engineering Electronics
- `R_G` ไม่กระทบสมการ DC เมื่อสมมติ `I_G ≈ 0`
- ทุกคำตอบต้องตรวจ Operating Region และข้อจำกัดโมเดลก่อนสรุปว่าเป็น Q-point ที่ใช้งานได้
