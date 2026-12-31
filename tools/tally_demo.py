"""Build the fictional Seafold ticket files. Run after npm ci, from this repo.

Python 3.13 with reportlab 5.2.0, fonttools 4.61.1 and brotli 1.2.0.
Pass --preview for the first sheet and three detail renders via Poppler's pdftoppm.
Use --preview-only to render the existing PDFs without regenerating them.
The two hidden errors affect only the encoded bars, not the human-readable type.
"""
import io
import math
from pathlib import Path
import random
import subprocess
import sys

from fontTools.ttLib import TTFont as SourceFont
from fontTools.varLib.instancer import instantiateVariableFont
from reportlab.graphics.barcode.code128 import Code128
from reportlab.lib.colors import HexColor
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "examples" / "tally"
OUT.mkdir(parents=True, exist_ok=True)


def register(alias, source, weight=None):
    font = SourceFont(ROOT / "node_modules" / source, recalcTimestamp=False)
    if weight is not None:
        font = instantiateVariableFont(font, {"wght": weight}, inplace=True)
    font.flavor = None
    raw = io.BytesIO()
    font.save(raw)
    raw.seek(0)
    pdfmetrics.registerFont(TTFont(alias, raw))


register("Display", "@fontsource-variable/newsreader/files/newsreader-latin-wght-italic.woff2", 540)
register("Sans", "@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2", 760)
register("Mono", "@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff2")

INK, STOCK, BLACK, WHITE = "142939", "faf8ef", "000000", "ffffff"
SKIES = [
    ("184348", "b2ddd0", "f2cb48", "f8f7df", "23747a", "0c343d"),
    ("3b2746", "f9b989", "ff623d", "ffeed2", "8b4162", "281c3d"),
    ("122c64", "9aafec", "f79d45", "fff1d7", "3150a2", "141d52"),
    ("372248", "c7b5e6", "ffce68", "fff4ed", "844e91", "2b173c"),
]


class Page:
    def __init__(self, name, sheet, corrected):
        self.sheet = sheet
        self.corrected = corrected
        self.c = canvas.Canvas(str(OUT / name), pagesize=(210*mm, 297*mm),
                               pageCompression=1, invariant=1)
        self.c.setTitle("Seafold Radio  /  Letterpress study  /  " + "ABC"[sheet])
        self.c.setAuthor("QRKiln")
        self.c.setSubject("Fictional scanner test. No admission value.")
        self.c.scale(mm, mm)
        self.c.setLineCap(1)
        self.c.setLineJoin(1)

    def rect(self, x, y, w, h, color):
        self.c.setFillColor(HexColor("#"+color))
        self.c.rect(x, y, w, h, fill=1, stroke=0)

    def line(self, x1, y1, x2, y2, color, weight=0.28):
        self.c.setLineWidth(weight)
        self.c.setStrokeColor(HexColor("#"+color))
        self.c.line(x1, y1, x2, y2)

    def dot(self, x, y, r, color):
        self.c.setFillColor(HexColor("#"+color))
        self.c.circle(x, y, r, fill=1, stroke=0)

    def poly(self, points, color):
        self.c.setFillColor(HexColor("#"+color))
        path = self.c.beginPath()
        path.moveTo(*points[0])
        for xy in points[1:]:
            path.lineTo(*xy)
        path.close()
        self.c.drawPath(path, fill=1, stroke=0)

    def type(self, x, y, label, size, color, face="Sans", align="left", tracking=0):
        self.c.setFillColor(HexColor("#"+color))
        advance = pdfmetrics.stringWidth(label, face, size) + tracking*(len(label)-1)
        start = x - advance * {"left": 0, "center": .5, "right": 1}[align]
        text = self.c.beginText(start, y)
        text.setFont(face, size)
        if tracking:
            text.setCharSpace(tracking)
        text.textOut(label)
        if tracking:
            text.setCharSpace(0)
        self.c.drawText(text)

    def star(self, x, y, r, color):
        self.poly([(x, y+r), (x+.17*r, y+.19*r), (x+r*.79, y),
                   (x+.17*r, y-.19*r), (x, y-r), (x-.17*r, y-.19*r),
                   (x-.79*r, y), (x-.17*r, y+.19*r)], color)

    def seascape(self, row):
        sky, mist, sun, cream, sea, near = SKIES[row]
        rnd = random.Random(7703 + row)
        self.rect(0, 0, 123, 51, sky)
        # Parallel orbital arcs cross a setting sun. Clipping keeps the edge
        # of each ticket clean, with the night water on a separate layer.
        self.c.saveState()
        clip = self.c.beginPath()
        clip.rect(0, 0, 123, 51)
        self.c.clipPath(clip, stroke=0)
        cx, cy = 96+row*1.6, 25.1+row*1.65
        for radius in (18.5, 21, 25.8, 34):
            self.c.setStrokeColor(HexColor("#"+sea))
            self.c.setLineWidth(.31 if radius == 21 else .16)
            self.c.circle(cx, cy, radius, fill=0, stroke=1)
        for _ in range(41):
            x, y = rnd.uniform(61, 121), rnd.uniform(23, 49)
            if math.dist((x, y), (cx, cy)) > 17:
                self.dot(x, y, rnd.uniform(.07, .30), mist)
        for x, y, r in [(69, 36, 1.45), (78, 44, 1.85), (119, 41, .94),
                        (66, 23, .99), (114, 47, .75)]:
            self.star(x, y, r, cream)
        self.dot(cx, cy, 14.6, sun)
        for i in range(9):
            y = cy-2-i*1.33
            width = (14.55**2 - (y-cy)**2)**.5
            self.rect(cx-width-.1, y-.08, 2*width+.2, .23+i*.065, sky)
        for i in range(5):
            x, y = 77+4.9*i, 31+math.sin(i*.6+row)*3.4
            self.line(x-.9, y+.4, x, y, near if i>1 else cream, .25)
            self.line(x, y, x+.8, y+.65, near if i>1 else cream, .25)
        self.poly([(49, 0), (64, 14), (69, 15), (76, 19), (80, 16), (85, 16.4),
                   (94, 12), (108, 17), (113, 19), (123, 21), (123, 0)], mist)
        self.poly([(43, 0), (58, 12), (69, 14), (83, 10.3), (96, 12.7),
                   (110, 11.8), (123, 16.2), (123, 0)], sea)
        for k in range(46):
            x, y = rnd.uniform(76, 120), rnd.uniform(.6, 10.5)
            self.line(x, y, x+rnd.uniform(1.3, 6.8), y, sun if 91<x<102 else mist, .1+k%4*.026)
        self.poly([(48, 0), (52, 3), (62, 4.7), (65, 8.2), (73, 11.6),
                   (80, 10.5), (83, 5.1), (94, 2.2), (96, 0)], near)
        self.poly([(107, 0), (112, 4.5), (114, 4.65), (119, 11),
                   (123, 11.6), (123, 0)], near)
        # Signal station.
        x = 74.3
        self.poly([(x-2.8, 10.2), (x-1.3, 24), (x+1.3, 24), (x+2.8, 10.2)], cream)
        self.poly([(x-2.12, 16.1), (x-1.76, 19.4), (x+1.76, 19.4), (x+2.12, 16.1)], sun)
        self.rect(x-2, 23.45, 4, .8, near)
        self.rect(x-1.25, 24.25, 2.5, 2.3, sun)
        self.poly([(x-2, 26.55), (x, 28.8), (x+2, 26.55)], cream)
        self.line(x, 28.4, x, 30, cream, .2)
        self.dot(x, 30.2, .38, sun)
        self.rect(x-.38, 10.15, .76, 2.6, near)
        self.c.restoreState()

    def ticket(self, row):
        sky, mist, sun, cream, _, _ = SKIES[row]
        n = self.sheet*4 + row + 1
        serial = 480 + n
        code = serial if self.corrected else {487: 482, 491: 493}.get(serial, serial)
        self.rect(0, 0, 182, 51, WHITE)
        self.seascape(row)
        for k, value in enumerate([1.3, 3.2, 5.2, 2.8, 4.3, 2.2, 1.4]):
            self.line(7.8+k*1.04, 43-value/2, 7.8+k*1.04, 43+value/2, sun, .54)
        self.type(17, 42.0, "COASTAL SESSIONS", 2.6, cream, "Mono", tracking=.33)
        self.type(7.25, 25.1, "Seafold", 15, cream, "Display")
        self.type(7.85, 18, "N I G H T   R A D I O", 3.12, mist)
        self.line(7.85, 13.35, 44.5, 13.35, mist, .18)
        self.type(7.85, 7, "SET 0"+str(row+1)+"   /   "+["19:00", "20:15", "21:30", "22:45"][row], 3.08, cream, "Mono")
        self.c.setDash([.6, 1.1], 0)
        self.line(123, 2, 123, 49, "9aa6a6", .23)
        self.c.setDash()
        for y in [0, 51]:
            self.dot(123, y, 2, STOCK)
        self.type(129.8, 42.3, "SPECIMEN", 2.95, sky, tracking=.2)
        self.type(175, 42.1, str(n).zfill(2)+" / 12", 2.85, sky, "Mono", "right")
        self.line(129.8, 38.5, 175, 38.5, "cfd3ce", .23)
        symbol = Code128(f"{code:06d}", barWidth=.59, barHeight=14, quiet=False, humanReadable=False)
        self.c.setFillColor(HexColor("#"+BLACK))
        symbol.drawOn(self.c, 152.5-symbol.width/2, 20.1)
        self.type(152.5, 13.5, f"{serial:06d}", 4.2, BLACK, "Mono", "center", 1.5)
        self.type(152.5, 6.35, "TEST ONLY   /   NO ENTRY", 2.42, sky, "Mono", "center")

    def draw(self):
        self.rect(0, 0, 210, 297, STOCK)
        self.type(14, 281.4, "QRKILN    /    PRESS SAMPLES", 3.05, INK, "Mono", tracking=.25)
        self.type(14, 268.7, "Ticket run", 8, INK)
        self.type(196, 281.4, "CODE 128    +    04 TICKETS", 3.05, INK, "Mono", "right")
        self.type(196, 268.7, "Sheet  "+"ABC"[self.sheet], 8, INK, "Sans", "right")
        for n in range(4):
            y = 208-59*n
            self.c.saveState()
            self.c.translate(14, y)
            self.ticket(n)
            self.c.restoreState()
            for edge in [y, y+51]:
                self.line(9, edge, 11.5, edge, "718384", .15)
                self.line(198.5, edge, 201, edge, "718384", .15)
        self.line(14, 23.5, 196, 23.5, "9ca9a7", .19)
        self.type(14, 15.5, "Compare the bars across all three PDFs with the order list.", 3.26, INK)
        self.type(196, 15.5, "RUN 012    /    "+("FIXED" if self.corrected else "PROOF"), 3.05, INK, "Mono", "right")
        self.c.showPage()
        self.c.save()


if "--preview-only" not in sys.argv:
    for i, letter in enumerate("abc"):
        Page("sheet-"+letter+".pdf", i, False).draw()
        if i:
            Page("fixed-"+letter+".pdf", i, True).draw()
    (OUT / "order.csv").write_bytes(("code,qty\r\n"+"".join(f"{n:06d},1\r\n" for n in range(481, 493))).encode("utf-8-sig"))
if "--preview" in sys.argv or "--preview-only" in sys.argv:
    subprocess.run(["pdftoppm", "-scale-to", "1320", "-singlefile", "-png", str(OUT/"sheet-a.pdf"),
                    str(OUT/"tickets")], check=True)
    for n in (2, 7, 11):
        sheet, row = divmod(n-1, 4)
        def px(distance):
            return str(round(distance*180/25.4))
        subprocess.run(["pdftoppm", "-r", "180", "-x", px(14), "-y", px(38+59*row),
                        "-W", px(182), "-H", px(51), "-singlefile", "-png",
                        str(OUT/("sheet-"+"abc"[sheet]+".pdf")), str(OUT/f"ticket-{n:02d}")], check=True)
