"""Draw-on versions of the hand-made prop outlines plus the animated marks used in the sample.
Run from anywhere: python -I gen_prop_motion.py <out_dir>   (macOS: python3; Windows: python or py -3)"""
import re, sys
from pathlib import Path
PACK = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(PACK / "engine"))
import linework_fig as F

def draw_on(text, plan):
    """plan: (begin, duration) per <path>, in order. Explicit dash lengths: VN ignores pathLength."""
    out = text
    for m, (b, d) in reversed(list(zip(list(re.finditer(r'<path ([^>]*?)/>', text)), plan))):
        attrs = m.group(1)
        L = F._path_len(re.search(r'd="([^"]+)"', attrs).group(1)) + 2
        new = (f'<path {attrs} stroke-dasharray="{L:.1f} {L+20:.1f}" stroke-dashoffset="{L:.1f}">'
               f'<animate attributeName="stroke-dashoffset" from="{L:.1f}" to="0" begin="{b:.2f}s" dur="{d:.2f}s" fill="freeze"/></path>')
        out = out[:m.start()] + new + out[m.end():]
    return out

out = Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
R = PACK / "reusable/svg"
(out / "mountain_anim.svg").write_text(draw_on((R / "prop-mountain.svg").read_text(encoding='utf-8'), [(0.1, 1.1), (1.1, 0.35)]), encoding='utf-8')
(out / "stairs_anim.svg").write_text(draw_on((R / "prop-stairs.svg").read_text(encoding='utf-8'), [(0.0, 0.4), (0.4, 0.4), (0.8, 0.4)]), encoding='utf-8')
for name, mark in (("arrow", "arrow-curve-right"), ("check", "check"), ("question", "question")):
    (out / f"{name}_anim.svg").write_text(F.make_mark(mark, anim=True)[0], encoding='utf-8')