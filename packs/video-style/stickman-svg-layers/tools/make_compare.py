import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
# usage: make_compare.py <themes dir holding <id>/composites/png/<shot>.png> <out.jpg> [<CJK font file>]
S = Path(sys.argv[1]); out = Path(sys.argv[2])
rows = [("A1-light", "A1 浅"), ("A1-dark", "A1 深"), ("B1", "B1 极简手绘"), ("A2.1", "A2.1 极简科技"),
        ("B3", "B3 复古电视"), ("BP", "BP 蓝图（新）"), ("CB", "CB 黑板粉笔（新）"), ("IT", "IT 图标信息图（新）")]
shots = ["1.1", "2.3", "2.5", "3.4"]
W, H, G, L = 480, 270, 6, 250
FONTS = ["/System/Library/Fonts/STHeiti Medium.ttc", "C:/Windows/Fonts/msyh.ttc"]      # macOS, Windows (Microsoft YaHei)
font_file = sys.argv[3] if len(sys.argv) > 3 else next((f for f in FONTS if Path(f).exists()), None)
if font_file is None:
    sys.exit("no CJK font found: pass a font file as the third argument")
font = ImageFont.truetype(font_file, 22)
img = Image.new("RGB", (L + 4 * (W + G), len(rows) * (H + G)), "white")
d = ImageDraw.Draw(img)
for r, (sid, label) in enumerate(rows):
    y = r * (H + G)
    d.text((10, y + H // 2 - 14), label, fill="#222", font=font)
    for c, sh in enumerate(shots):
        im = Image.open(S / sid / "composites" / "png" / f"{sh}.png").convert("RGB").resize((W, H), Image.LANCZOS)
        img.paste(im, (L + c * (W + G), y))
img.save(out, quality=90)
print(img.size)
