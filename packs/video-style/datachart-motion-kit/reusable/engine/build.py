#!/usr/bin/env python3
"""python3 -I build.py <16x9|9x16> <dv01..dv06> <orange|custom-theme-name> <dataset: A|B>
Prints the VN build plan (overlays / masks / text / keyframes) and writes the SVG layers next to this file.
Confirmation order for a new video: 1) aspect 2) theme colours 3) topic 4) data."""
import sys,subprocess,os
h=os.path.dirname(os.path.abspath(__file__))
if len(sys.argv)!=5: print(__doc__); sys.exit(1)
ratio,chart,theme,ds=sys.argv[1:]
script={"16x9":"planner.py","9x16":"planner9.py"}[ratio]
sys.exit(subprocess.call([sys.executable,"-I",os.path.join(h,script),chart,theme,ds]))
