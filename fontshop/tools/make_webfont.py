"""ตัดฟอนต์ถั่วลันเตาให้เหลือเฉพาะตัวอักษรที่หัวข้อ/ปุ่มบนหน้าร้านใช้ (กันคนโหลดไฟล์เต็มไปใช้ฟรี)
ใช้:  python3 make_webfont.py /path/ThuaLantao-Bold.ttf
ถ้าเพิ่มหัวข้อหรือชื่อฟอนต์ใหม่ ให้เพิ่มคำใน TEXT แล้วรันใหม่"""
import sys, os
from fontTools import subset

TEXT = [
    'ฟอนต์ลายมือไทย', 'เขียนเองทุกตัว', 'ฟอนต์ทั้งหมด', 'ซื้อยังไง', 'คำถามที่พบบ่อย', 'ออเดอร์ของฉัน',
    '1. เลือกฟอนต์และไลเซนส์', '2. สแกนจ่ายพร้อมเพย์', '3. แนบสลิป', '4. กดดาวน์โหลด',
    'ถั่วลันเตา', 'Thua Lantao', 'Mumujuu Studio', 'เร็ว ๆ นี้',
    'เลือกไลเซนส์', 'ใช้เอง', 'ร้านค้า', 'บริษัท', 'ข้อมูลผู้ซื้อ', 'สแกนจ่าย', 'ดาวน์โหลดฟอนต์ (.zip)',
    'ออเดอร์', 'ไม่พบออเดอร์', 'ชำระเงินเรียบร้อย ขอบคุณมากค่ะ', 'ได้รับสลิปแล้ว รอตรวจอีกนิดนะคะ', 'ออเดอร์นี้ถูกยกเลิก',
    'ซื้อเลย', 'ไปหน้าจ่ายเงิน', 'ส่งสลิป รับไฟล์ฟอนต์', 'บันทึกรูป QR', 'ติดต่อ LINE', 'มีปัญหา ทัก LINE (แจ้งเลข )',
    'ร้านปิดรับออเดอร์ชั่วคราว', 'ย้อนกลับ', 'เริ่มต้น', 'ยอดชำระ',
    'ลองพิมพ์ดู', '0123456789', '฿,.-F', 'NEW FONT ฟอนต์ใหม่', '@mmumujuu', 'ถั่วแปบ', 'Thuapaep', 'ถั่วแดง', 'Thua Daeng'
]

src = sys.argv[1]
out = os.path.join(os.path.dirname(__file__), '..', 'fonts', 'lantao-head.woff2')
opts = subset.Options()
opts.flavor = 'woff2'
opts.layout_features = ['*']          # เก็บตำแหน่งวรรณยุกต์/สระไทยไว้
opts.name_IDs = ['*']
opts.notdef_outline = True
font = subset.load_font(src, opts)
s = subset.Subsetter(opts)
s.populate(text=''.join(TEXT) + ' ')
s.subset(font)
subset.save_font(font, out, opts)
print(out, os.path.getsize(out), 'bytes,', len(font.getGlyphOrder()), 'glyphs')
