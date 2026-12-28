# Rustudio MCP สำหรับ Cloudflare Workers

แพ็กนี้ใช้กับ rustudio-web.tar.gz ที่คุณส่งมา ย้ายเฉพาะ MCP Relay ไปยัง Worker และ SQLite Durable Object ตัวเว็บ Studio ยังต้องเปิดอยู่ในเบราว์เซอร์ ขณะใช้งานให้เปิดแท็บไว้ด้านหน้า โดยเฉพาะบนมือถือ แพ็กนี้ไม่ได้เปลี่ยนแอป Native หรือเว็บของผู้ให้บริการรายอื่น

## ติดตั้ง

ใช้ Node.js 24 และ npm แตกไฟล์ให้โฟลเดอร์ rustudio-workers และ rustudio-web อยู่ข้างกัน เปิด Terminal ใน rustudio-workers

1. ตั้ง STUDIO_ORIGIN ใน wrangler.toml ให้ตรงกับต้นทางที่คุณเปิดเว็บ Studio จริง รวมโปรโตคอลและพอร์ต ไม่มี / ท้าย ค่าเริ่มต้นคือ http://127.0.0.1:8088 หากใช้เว็บที่โฮสต์เองให้ใช้ HTTPS และใช้เฉพาะเว็บที่ไว้ใจได้ ตรวจชื่อ Worker ว่าไม่ซ้ำกับบริการอื่นในบัญชีคุณก่อน deploy
2. รันทีละบรรทัดแล้วเข้าสู่ระบบบัญชี Cloudflare ของคุณ หากยังไม่มี workers.dev ให้ตั้ง subdomain ใน Workers & Pages ก่อน

```sh
npm ci
npx wrangler login
npm run deploy
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
npx wrangler secret put STUDIO_KEY
```

เก็บเลขฐานสิบหก 64 ตัวที่สร้างไว้ในตัวจัดการรหัสผ่าน แล้ววางเมื่อ Wrangler ขอค่า secret ห้ามใส่คีย์ลงในไฟล์เว็บหรือแชต ก่อนตั้งค่า secret การเปิด WebSocket จะถูกปฏิเสธ

3. ใช้ URL จริงจากผล deploy แทน https://rustudio-mcp.ACCOUNT.workers.dev ในคำสั่งนี้

```sh
node patch.mjs ../rustudio-web https://rustudio-mcp.ACCOUNT.workers.dev
```

ตัวปรับจะเขียน dist/index.html และไฟล์ .gz กับ .br ใหม่ ถ้าโฮสต์เว็บอยู่แล้วให้อัปเดตทั้งสามไฟล์บนโฮสต์และล้างแคช ถ้าเปิดจากเครื่องตนเอง ให้รันจากโฟลเดอร์ rustudio-web ด้วย Bash ตามเดิม เช่น

```sh
MCP_EMBEDDED=0 bash start.sh
```

การเปิดครั้งแรกอาจต้องดาวน์โหลด Studio packs ตามสคริปต์เดิม หากต้องย้อนการปรับเว็บ ให้รัน node patch.mjs ../rustudio-web --undo จากโฟลเดอร์ rustudio-workers และเปิด MCP เดิมอีกครั้งโดยไม่ตั้ง MCP_EMBEDDED=0

## เชื่อมต่อ

เปิดเว็บตาม STUDIO_ORIGIN แล้วเปิด MCP ใน Rustudio เปิดการใช้ Token และใส่ STUDIO_KEY เฉพาะเมื่อเห็นชื่อ Worker ของคุณในกล่องถาม ค่าที่พิมพ์ในกล่องนี้มองเห็นได้ ใช้ในที่ส่วนตัวและโหลดหน้าใหม่ถ้าใส่ผิด คีย์อยู่ในหน่วยความจำหน้าเว็บจนโหลดใหม่

ตรวจ https://rustudio-mcp.ACCOUNT.workers.dev/__mcp_health เมื่อเชื่อมแล้ว active_tabs ควรมากกว่า 0 ใช้ Copy URL ใน MCP → General ตรวจว่าเป็น https://rustudio-mcp.ACCOUNT.workers.dev/__mcp/<session> หากยังเห็นโฮสต์เดิมให้ใช้ URL ที่ขึ้นใน Console ว่า MCP URL หรือเปลี่ยนเฉพาะโฮสต์โดยคง session เดิม

ใส่ URL นี้ในไคลเอนต์ MCP แบบ Streamable HTTP ใช้ OAuth แบบ Dynamic Client Registration และ PKCE หรือใช้ Bearer จาก Copy Token ของ Rustudio สำหรับไคลเอนต์ที่รองรับ ห้ามใช้ STUDIO_KEY แทน Bearer อนุมัติเฉพาะคำขอที่เริ่มเอง ตรวจสอบ URL ของไคลเอนต์ก่อนอนุมัติ ต้องเชื่อมต่อใหม่เมื่อย้ายจากเซิร์ฟเวอร์เก่า เวอร์ชันนี้ไม่รองรับไคลเอนต์ที่ใช้เฉพาะ CIMD

## ข้อจำกัดและการทดสอบ

เหมาะกับการใช้งานส่วนตัว จำกัด 8 เซสชันและ 128 OAuth clients ต่อ origin ระบบเก็บข้อมูลจับคู่และโทเคนใน SQLite ของบัญชีคุณ เลี่ยงการบันทึกส่วนหัว WebSocket เพราะมีคีย์ การเชื่อมต่อใช้ WebSocket แบบมาตรฐานซึ่งนับระยะเวลา Durable Object ขณะเปิดอยู่ ตรวจโควตาที่ https://developers.cloudflare.com/durable-objects/platform/pricing/

ทดสอบด้วย Wrangler local และแท็บจำลองแล้ว รวมถึงการปฏิเสธคีย์ผิด OAuth PKCE Bearer และ SSE ผ่าน dry-run แล้ว ยังไม่ได้ลองบนบัญชีจริงหรือแท็บ Rustudio จริง หากต้องการทดสอบซ้ำ ให้ใช้ค่า STUDIO_ORIGIN เดิมและสร้าง .dev.vars สำหรับทดสอบในเครื่องเท่านั้นด้วยคำสั่งด้านล่างในโฟลเดอร์ใหม่ที่ไม่มี .dev.vars จากนั้นเปิดอีก Terminal รัน npm test ห้ามนำคีย์ทดสอบไปใช้จริง

```sh
node -e "require('node:fs').writeFileSync('.dev.vars','STUDIO_KEY='+'0'.repeat(64),{flag:'wx'})"
npm run dev -- --ip 127.0.0.1 --port 8787
```
