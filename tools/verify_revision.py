r"""Independently inspect the Yarofell sheets and preview. No URL is opened.

After installing tools/requirements-qa.txt, run python tools/verify_revision.py.
To check the packaged files, include the workshop ZIP path as a positional argument.

The default renderer is MuPDF. --poppler adds a second full rendering pass.
"""
import io
from zipfile import ZipFile
import json
import math
import subprocess
import sys
from pathlib import Path

import fitz
import numpy as np
import zxingcpp
from PIL import Image


FOLDER = Path(__file__).resolve().parents[1] / "examples" / "revision"
NAMES = ["Dew Path", "Ember Tor", "Bellflower", "Pine Veil", "Goldwing", "Blue Tarn"]
BASE = [1, 2, 3, 4, 5, 6]
EXPECTED = {"approved": BASE, "reprint": [1, 5, 3, 4, 2, 6], "corrected": BASE}
CENTERS = [(86, 81), (182, 81), (86, 174), (182, 174), (86, 267), (182, 267)]
SAMPLES = (144, 216, 300)


def inspect(path):
    with fitz.open(path) as doc:
        assert len(doc) == 1 and not doc.is_repaired
        assert not doc.needs_pass and not doc.embfile_count()
        assert not doc.is_form_pdf and not doc.get_toc()
        page = doc[0]
        assert not page.rotation and not page.get_images()
        assert not page.get_links() and not list(page.annots() or [])
        assert abs(page.rect.width * 25.4 / 72 - 210) < 0.001
        assert abs(page.rect.height * 25.4 / 72 - 297) < 0.001
        text = page.get_text()
        compact = "".join(text.split())
        assert compact.count("YAROFELL") == 7 and compact.count("BREWNOTES") == 6
        assert "http" not in text and "example.org" not in text
        for i, title in enumerate(NAMES):
            x = 12 + (i % 2) * 96
            y = 12 + (i // 2) * 93
            box = fitz.Rect(x, y, x + 90, y + 87) * (72 / 25.4)
            local = page.get_text(clip=box)
            assert title in local and f"{i + 1:02d}" in local, (path.name, title)
        return text


def render(path, ppi, renderer):
    if renderer == "poppler":
        result = subprocess.run(["pdftoppm", "-singlefile", "-r", str(ppi), str(path)],
                                capture_output=True, check=True)
        return np.asarray(Image.open(io.BytesIO(result.stdout)).convert("RGB"))
    with fitz.open(path) as doc:
        pix = doc[0].get_pixmap(dpi=ppi, colorspace=fitz.csRGB, alpha=False)
        return np.frombuffer(pix.samples, np.uint8).reshape(pix.height, pix.width, 3)


def check_sheet(rgb, name, unit, masks):
    """Read the full page, then check nominal module centres and the four-cell border."""
    codes = zxingcpp.read_barcodes(rgb, formats=zxingcpp.BarcodeFormat.QRCode)
    assert len(codes) == 6, (name, unit, len(codes))
    centers = np.empty((6, 2))
    seen = set()
    for code in codes:
        assert code.valid and code.ec_level == "Q"
        pos = code.position
        corners = [pos.top_left, pos.top_right, pos.bottom_right, pos.bottom_left]
        xy = np.array([(p.x, p.y) for p in corners]) / unit
        x, y = xy.mean(axis=0)
        slot = int(x > 105) + 2 * int(y > 103) + 2 * int(y > 196)
        assert slot not in seen
        seen.add(slot)
        num = EXPECTED[name][slot]
        assert code.bytes == f"https://example.org/tea/{num:02d}".encode()
        xx, yy = CENTERS[slot]
        if name == "reprint" and slot == 5:
            xx -= 6
        assert math.hypot(x - xx, y - yy) < 0.25, (name, slot, xx, yy, x, y)
        centers[slot] = (x, y)
        size = np.ptp(xy, axis=0)
        assert np.max(abs(size - 22 * 29 / 37)) < 0.4, (name, slot, size)
        offsets = (np.arange(37) - 18) * (22 / 37)
        ys = ((offsets + yy) * unit).astype(int)
        xs = ((offsets + xx) * unit).astype(int)
        samples = rgb[np.ix_(ys, xs)]
        assert np.all(samples[:4] > 249) and np.all(samples[-4:] > 249)
        assert np.all(samples[:, :4] > 249) and np.all(samples[:, -4:] > 249)
        matrix = samples[4:-4, 4:-4, 0] < 128
        assert np.array_equal(matrix, masks.setdefault(num, matrix))
    return centers


def check_artwork(original, actual, edition, unit):
    diff = np.any(original != actual, axis=2)
    regions = ([(171, 70, 193, 92), (75, 256, 97, 278), (165, 256, 193, 278)]
               if edition == "reprint" else [(195, 288, 199, 294)])
    for x, y, right, bottom in regions:
        roi = diff[int(y * unit) - 1:math.ceil(bottom * unit) + 1,
                   int(x * unit) - 1:math.ceil(right * unit) + 1]
        assert roi.any(), (edition, x, y)
        roi.fill(False)
    assert not diff.any(), (edition, int(diff.sum()))


def main():
    assert __debug__
    paths = {e: FOLDER / f"{e}.pdf" for e in EXPECTED}
    sizes = {e: p.stat().st_size for e, p in paths.items()}
    assert sum(sizes.values()) < 150 * 1024
    text = {e: inspect(p) for e, p in paths.items()}
    assert text["reprint"] == text["approved"]
    assert text["corrected"] == text["approved"].replace("REV 01", "REV 02")
    results = {}
    masks = {}
    for renderer in ["mupdf"] + (["poppler"] if "--poppler" in sys.argv else []):
        worst_error = 0.
        details = []
        for ppi in SAMPLES:
            unit = ppi / 25.4
            centers = {}
            for edition, path in paths.items():
                rgb = render(path, ppi, renderer)
                assert abs(rgb.shape[0] / unit - 297) < 0.2
                assert abs(rgb.shape[1] / unit - 210) < 0.2
                centers[edition] = check_sheet(rgb, edition, unit, masks)
                target = np.array(CENTERS)
                if edition == "reprint":
                    target[-1, 0] -= 6
                worst_error = max(worst_error, float(np.max(np.linalg.norm(centers[edition] - target, axis=1))))
                if edition == "approved":
                    original = rgb
                else:
                    check_artwork(original, rgb, edition, unit)
            assert np.array_equal(centers["approved"], centers["corrected"])
            delta = centers["reprint"] - centers["approved"]
            assert np.max(abs(delta[:5])) < 0.22
            assert np.max(abs(delta[-1] - [-6, 0])) < 0.22
            details.append({"ppi": ppi, "shift_06_mm": delta[-1].round(3).tolist(),
                            "approved_mm": centers["approved"].round(3).tolist()})
        results[renderer] = {"reads": 54, "max_error_mm": round(worst_error, 4), "details": details}
    for file, label in [("labels.png", "approved"), ("reprint.png", "reprint")]:
        with Image.open(FOLDER / file) as preview:
            assert preview.width == 1200 and abs(preview.height - 1200 * 297 / 210) < 1
            check_sheet(np.asarray(preview.convert("RGB")), label, preview.width / 210, masks)
    if args := [v for v in sys.argv[1:] if v != "--poppler"]:
        assert len(args) == 1
        with ZipFile(args[0]) as package:
            for item in ["approved.pdf", "reprint.pdf", "corrected.pdf", "labels.png", "reprint.png",
                         "comparison.csv", "comparison-en.html", "comparison-zh.html"]:
                assert package.read("workshop/revision-" + item) == (FOLDER / item).read_bytes()
    print(json.dumps({"bytes": sizes, "total": sum(sizes.values()), "order": EXPECTED,
                      "checks": results, "checked_archive": bool(args), "preview_reads": 12, "network_requests": 0}))


if __name__ == "__main__":
    if not __debug__:
        raise SystemExit("Run with assertions enabled")
    main()
