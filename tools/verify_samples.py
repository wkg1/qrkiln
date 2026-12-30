"""Independently check QRKiln's four public release examples, entirely offline.

From the project root, using a clean Python 3.13 environment:
  python -m pip install -r tools/requirements-qa.txt
  node --import tsx tools/sample.ts
  python tools/verify_samples.py [path/to/samples] [--json]

The directory may instead be the unpacked sample download. The verifier reads
only the expected files, never writes a reconstruction or prints QR data, and
exits 1 if any check fails. A digital scan cannot guarantee a physical print.
"""

import argparse
import hashlib
import io
import json
import math
import struct
import sys
import zipfile
from contextlib import contextmanager
from dataclasses import dataclass
from pathlib import Path
from xml.etree import ElementTree as ET

try:
    import manifold3d
    import numpy as np
    import pymupdf as fitz
    import trimesh
    import zxingcpp
    from PIL import Image, ImageDraw
except ImportError:
    sys.exit("Missing QA dependencies. Run python -m pip install -r tools/requirements-qa.txt")


@dataclass(frozen=True)
class Example:
    name: str
    width: float
    height: float
    digest: str

    @property
    def pixels(self):
        return (math.ceil(self.width * PPMM), math.ceil(self.height * PPMM))


# SHA-256 of each public fixture's original UTF-8 bytes, pinned independently
# of the QR generator. Keep the input strings out of the verifier and its logs.
EXAMPLES = (
    Example("keytag", 48, 68.88, "d592aeae1e3f311fb22e155bc5482e64c0b27fd6d4007b5d345851f709f4a0cb"),
    Example("tile", 56, 67.48, "57da98aa4fdf31a8bcfa85abf44199978286d99f2cd1b9a0d87f9efb9e855bac"),
    Example("arch", 56, 85.176, "7df3e47347aed404ace63294eec619f0c3eb71c2e50ad7f93f7c8c45ee779662"),
    Example("disc", 56, 56, "b9ee483bb370420caed44bcf2ebb9bc6f84deb0724b4da3db0f8150424da7790"),
)
PPMM = 18
MM_PER_PT = 25.4 / 72
BASE = 2.4
TOP = 3.0
MODEL = "3D/3dmodel.model"
CORE = {"m": "http://schemas.microsoft.com/3dmanufacturing/core/2015/02"}


class CheckFailed(Exception):
    """A public, non-sensitive diagnostic."""


def require(test, message):
    if not test:
        raise CheckFailed(message)


def near(actual, expected, message, tolerance=0.001):
    require(np.allclose(actual, expected, atol=tolerance, rtol=0), message)


@contextmanager
def sample_file(folder, name, payloads=()):
    """Attach the public fixture name even if a third-party parser fails."""
    try:
        path = folder / name
        require(path.is_file(), "file not found")
        require(path.stat().st_size < 8_000_000, "unexpected file size")
        data = path.read_bytes()
        check_plaintext(data, payloads)
        yield data
    except Exception as error:
        # Third-party exceptions may quote free-form data or absolute paths.
        reason = str(error) if isinstance(error, CheckFailed) else type(error).__name__
        raise CheckFailed(f"{name}: {reason}") from None


def scan(image, examples, angled=False):
    codes = zxingcpp.read_barcodes(image, formats=zxingcpp.BarcodeFormat.QRCode, try_invert=False)
    require(len(codes) == len(examples), "wrong number of readable QR symbols")
    require(all(code.valid and code.ec_level == "M" for code in codes), "invalid QR or wrong ECC")
    require(angled or all(code.rotation == 0 for code in codes), "unexpected QR rotation")
    digests = sorted(hashlib.sha256(code.bytes).hexdigest() for code in codes)
    require(digests == sorted(e.digest for e in examples), "QR content differs from the fixture")
    return [code.bytes for code in codes]


def check_plaintext(data, payloads):
    for payload in payloads:
        # The public Wi-Fi fixture uses an unescaped demo password. Check for
        # this field by itself as well as for the complete network record.
        values = [payload]
        if payload.startswith(b"WIFI:") and b";P:" in payload:
            values.append(payload.partition(b";P:")[2].partition(b";")[0])
        for codec in ("utf-8", "utf-16-le", "utf-16-be"):
            require(all(value.decode("utf-8").encode(codec) not in data for value in values),
                    "raw QR text in export")


def png(data, expected_size):
    with Image.open(io.BytesIO(data)) as image:
        require(image.format == "PNG" and image.size == expected_size, "incorrect PNG dimensions")
        image.load()
        require(not image.text and not image.getexif(), "unexpected PNG metadata")
        require(image.convert("RGBA").getchannel("A").getextrema() == (255, 255), "transparent proof")
        return image.convert("L")


def compare_art(image, reference):
    """Compare visible QR ink and lettering separately, allowing edge antialiasing."""
    actual = np.asarray(image) < 110
    expected = np.asarray(reference) < 110
    require(actual.shape == expected.shape, "mismatched rendering dimensions")
    # In every demo the bottom 14 mm contains only the caption.
    split = -14 * PPMM
    for band, name in ((slice(None, split), "QR"), (slice(split, None), "caption")):
        a, b = actual[band], expected[band]
        require(np.count_nonzero(a & b) > 0.9 * np.count_nonzero(a | b), f"{name} artwork misaligned")


def mesh_checks(mesh, levels, example, one_piece):
    require(np.isfinite(mesh.vertices).all(), "invalid mesh coordinates")
    heights = np.unique(mesh.vertices[:, 2])
    require(len(heights) == len(levels), "unexpected layer count")
    near(heights, levels, "wrong layer heights")
    require(mesh.is_watertight and mesh.is_winding_consistent, "open or inconsistently wound mesh")
    require(mesh.is_volume and np.all(mesh.area_faces > 0), "invalid solid or degenerate triangle")
    solid = manifold3d.Manifold(manifold3d.Mesh(
        vert_properties=np.asarray(mesh.vertices, dtype=np.float32),
        tri_verts=np.asarray(mesh.faces, dtype=np.uint32),
    ))
    require(solid.status() == manifold3d.Error.NoError and not solid.is_empty(), "Manifold rejected mesh")
    near(solid.volume(), mesh.volume, "independent volumes disagree")
    shells = solid.decompose()
    require(all(shell.volume() > 0 for shell in shells), "inverted shell")
    if one_piece:
        require(len(shells) == 1, "base must be connected")
        require(mesh.euler_number == (0 if example.name == "keytag" else 2), "unexpected hole count")
        near(mesh.bounds[:, :2], [[0, 0], [example.width, example.height]], "wrong tag dimensions")


def read_stl(data, example):
    count = struct.unpack_from("<I", data, 80)[0]
    require(count and len(data) == 84 + 50 * count, "invalid STL size")
    require(data[:80].rstrip(b"\x00") == b"QRKiln | millimeters", "unexpected STL header")
    records = np.frombuffer(data, offset=84, dtype=[
        ("normal", "<f4", 3), ("points", "<f4", (3, 3)), ("attribute", "<u2"),
    ])
    require(not records["attribute"].any(), "unexpected STL attributes")
    # Only weld vertices that are bit-for-bit coincident. Never repair the mesh.
    vertices, indices = np.unique(records["points"].reshape(-1, 3), axis=0, return_inverse=True)
    mesh = trimesh.Trimesh(vertices=vertices, faces=indices.reshape(-1, 3), process=False)
    mesh_checks(mesh, [0, BASE, TOP], example, True)
    near(mesh.face_normals, records["normal"], "STL normals do not follow winding", 1e-5)
    # Check the caption itself in physical units. Exact glyph outlines vary
    # with the installed fallback fonts, but their reserved band is fixed.
    vertices = mesh.vertices
    caption = vertices[(vertices[:, 2] == TOP) & (vertices[:, 1] < 14)]
    require(len(caption) and 3 <= np.ptp(caption[:, 1]) <= 6.5, "unexpected caption height")
    near(caption[:, 0].min() + caption[:, 0].max(), example.width, "off-center caption")
    return mesh


def project(mesh, example, height):
    """Paint one horizontal layer viewed from +Z, with the manufacturing Y axis up."""
    triangles = mesh.triangles
    faces = triangles[(triangles[:, :, 2] == height).all(axis=1)]
    require(len(faces), "missing horizontal triangles")
    image = Image.new("L", tuple(2 * n for n in example.pixels), 255)
    canvas = ImageDraw.Draw(image)
    for face in faces:
        points = [(round(2 * PPMM * x - .5), round(2 * PPMM * (example.height - y) - .5))
                  for x, y, _ in face]
        canvas.polygon(points, fill=0)
    return image.resize(example.pixels, Image.Resampling.BOX).point(lambda v: 255 if v >= 128 else 0)


def external_faces(mesh):
    # The STL has a shelf where the 3MF has mating surfaces. All other
    # triangles must coincide exactly, regardless of enumeration or vertex IDs.
    tris = np.asarray(mesh.triangles, dtype=np.float32)
    exterior = tris[~(tris[:, :, 2] == np.float32(BASE)).all(axis=1)]
    return sorted(tuple(sorted(v.tobytes() for v in face)) for face in exterior)


def check_3mf(data, example, stl, payloads):
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        paths = archive.namelist()
        require(sorted(paths) == sorted([MODEL, "_rels/.rels", "[Content_Types].xml"]), "unexpected 3MF entries")
        require(not archive.comment and all(not e.comment and e.file_size < 8_000_000
                                           for e in archive.infolist()), "unexpected ZIP metadata or size")
        parts = {name: archive.read(name) for name in paths}
    for part in parts.values():
        check_plaintext(part, payloads)
    rels = ET.fromstring(parts["_rels/.rels"])
    require(len(rels) == 1 and rels[0].get("Target") == "/" + MODEL, "wrong 3MF relationship")
    model = ET.fromstring(parts[MODEL])
    require(model.get("unit") == "millimeter", "3MF has wrong length unit")
    objects = model.findall("m:resources/m:object", CORE)
    items = model.findall("m:build/m:item", CORE)
    require(len(objects) == 3 and len(items) == 1, "expected one assembly of two parts")
    nodes = {obj.get("id"): obj for obj in objects}
    assembly = nodes[items[0].get("objectid")]
    require(assembly.get("name") == example.name, "unexpected assembly name")
    near([float(v) for v in items[0].get("transform", "").split()],
         [1, 0, 0, 0, 1, 0, 0, 0, 1, 6, 6, 0], "incorrect bed placement")
    refs = assembly.findall("m:components/m:component", CORE)
    require(len(refs) == 2 and all("transform" not in r.attrib for r in refs), "unexpected part placement")
    materials = model.find("m:resources/m:basematerials", CORE)
    require(materials is not None and len(materials) == 2, "expected two materials")
    meshes = []
    for idx, (role, color, levels) in enumerate([("Base", "#FFCF36", [0, BASE]),
                                                ("Relief", "#22231F", [BASE, TOP])]):
        obj = nodes[refs[idx].get("objectid")]
        require(obj.get("name") == f"{example.name} - {role}", "incorrect part name")
        require(obj.get("pid") == materials.get("id") and obj.get("pindex") == str(idx)
                and materials[idx].get("displaycolor") == color, "incorrect material assignment")
        vertices = [[float(p.get(k)) for k in "xyz"] for p in obj.findall("m:mesh/m:vertices/m:vertex", CORE)]
        faces = np.array([[int(t.get(k)) for k in ("v1", "v2", "v3")]
                          for t in obj.findall("m:mesh/m:triangles/m:triangle", CORE)])
        require(0 <= faces.min() and faces.max() < len(vertices), "bad 3MF vertex index")
        mesh = trimesh.Trimesh(vertices=np.array(vertices, dtype=np.float32), faces=faces, process=False)
        mesh_checks(mesh, levels, example, idx == 0)
        meshes.append(mesh)
    near(sum(m.volume for m in meshes), stl.volume, "3MF and STL volumes differ")
    require(sorted(external_faces(meshes[0]) + external_faces(meshes[1])) == external_faces(stl),
            "3MF and STL outer surfaces differ")
    scan(project(meshes[1], example, TOP), [example])


def raster(page, scale):
    pixels = page.get_pixmap(matrix=fitz.Matrix(scale, scale), colorspace=fitz.csGRAY)
    return Image.frombytes("L", (pixels.width, pixels.height), pixels.samples)


def check_svg(data, example, reference):
    root = ET.fromstring(data)
    require(root.tag == "{http://www.w3.org/2000/svg}svg" and len(root) == 2, "unexpected SVG structure")
    require(set(root.attrib) == {"width", "height", "viewBox", "fill-rule"}, "unexpected SVG attributes")
    require(all(p.tag == "{http://www.w3.org/2000/svg}path" and set(p.attrib) == {"fill", "d"}
                and not len(p) for p in root) and not "".join(root.itertext()).strip(), "SVG is not path-only")
    with fitz.open(stream=data, filetype="svg") as svg:
        page = svg[0]
        near(np.array([page.rect.width, page.rect.height]) * MM_PER_PT,
             [example.width, example.height], "incorrect SVG dimensions")
        image = raster(page, MM_PER_PT * PPMM)
        scan(image, [example])
        compare_art(image, reference)


def check_pdf(data, payloads, references):
    check_plaintext(data, payloads)
    with fitz.open(stream=data, filetype="pdf") as document:
        require(len(document) == 1 and not document.is_repaired, "expected a single intact page")
        require(not document.embfile_count() and not document.get_xml_metadata(), "unexpected embedded PDF data")
        require(not any(value for key, value in document.metadata.items() if key != "format"),
                "unexpected PDF document metadata")
        for index in range(1, document.xref_length()):
            if document.xref_is_stream(index):
                check_plaintext(document.xref_stream(index), payloads)
        page = document[0]
        near(np.array([page.rect.width, page.rect.height]) * MM_PER_PT, [210, 297], "not portrait A4")
        require(not page.get_links() and not list(page.annots()) and not page.get_images(), "unexpected PDF resources")
        require(page.get_text().splitlines() == ["Print at 100%", 'Turn off "Fit to page"', "20 mm", "A4", "Page 1 of 1"],
                "unexpected PDF text")
        drawings = page.get_drawings()
        bodies = [d["rect"] for d in drawings if d["type"] == "fs"]
        require(len(bodies) == len(EXAMPLES), "wrong number of tag outlines")
        require(any(abs(d["rect"].width * MM_PER_PT - 20) < .001 and d["rect"].height == 0
                    for d in drawings if d["type"] == "s"), "wrong calibration rule length")
        # Scan the whole page at print resolution, then check each vector
        # rectangle for real-world size, clipping, position and caption.
        scan(raster(page, 300 / 72), EXAMPLES)
        for example in EXAMPLES:
            matches = [r for r in bodies if abs(r.height * MM_PER_PT - example.height) < .001]
            require(len(matches) == 1, "incorrect tag height on proof sheet")
            rect = matches[0]
            near(rect.width * MM_PER_PT, example.width, "incorrect tag width on proof sheet")
            require(page.rect.contains(rect) and not any(rect.intersects(b) for b in bodies if b is not rect),
                    "clipped or overlapping tags")
            scale = MM_PER_PT * PPMM
            pix = page.get_pixmap(matrix=fitz.Matrix(scale, scale), clip=rect, colorspace=fitz.csGRAY)
            image = Image.frombytes("L", (pix.width, pix.height), pix.samples)
            x, y = round(rect.x0 * scale - pix.x), round(rect.y0 * scale - pix.y)
            w, h = example.pixels
            compare_art(image.crop((x, y, x + w, y + h)), references[example.name])


def verify(folder):
    references, payloads, results = {}, [], []
    png_data = {}
    for example in EXAMPLES:
        name = example.name + ".png"
        with sample_file(folder, name) as data:
            image = png(data, example.pixels)
            payloads.extend(scan(image, [example]))
            references[example.name] = image
            png_data[name] = data
    # Check every file against all four expected QR contents, including
    # cross-file leaks. The contents only live in memory during the run.
    for example in EXAMPLES:
        name = example.name
        reference = references[name]
        check_plaintext(png_data[name + ".png"], payloads)
        with sample_file(folder, name + "-view.png", payloads) as data:
            scan(png(data, (760, 650)), [example], angled=True)
        with sample_file(folder, name + ".svg", payloads) as data:
            check_svg(data, example, reference)
        with sample_file(folder, name + ".stl", payloads) as data:
            mesh = read_stl(data, example)
            top = project(mesh, example, TOP)
            scan(top, [example])
            compare_art(top, reference)
            silhouette = np.asarray(project(mesh, example, 0)) < 128
            mismatch = np.mean(silhouette != (np.asarray(reference) < 235))
            require(mismatch < .002, "base silhouette or hole does not match the PNG")
        with sample_file(folder, name + ".3mf", payloads) as data:
            check_3mf(data, example, mesh, payloads)
        results.append({"shape": example.name, "width_mm": example.width, "height_mm": example.height,
                        "depth_mm": TOP, "triangles": len(mesh.faces), "volume_mm3": round(mesh.volume, 3)})
    with sample_file(folder, "proof.pdf", payloads) as data:
        check_pdf(data, payloads, references)
    return results


def main():
    parser = argparse.ArgumentParser(description="Check the four public QRKiln samples without logging QR data.")
    parser.add_argument("folder", type=Path, nargs="?", default=Path(__file__).resolve().parents[1] / "release/samples")
    parser.add_argument("--json", action="store_true", help="write a machine-readable summary to stdout")
    args = parser.parse_args()
    fitz.TOOLS.mupdf_display_errors(False)
    fitz.TOOLS.mupdf_display_warnings(False)
    try:
        results = verify(args.folder)
    except CheckFailed as error:
        message = str(error)
        if args.json:
            print(json.dumps({"passed": False, "error": message}))
        else:
            print(f"FAIL: {message}. Check the sample folder and required dependencies.", file=sys.stderr)
        return 1
    if args.json:
        print(json.dumps({"passed": True, "examples": results, "a4_dpi": 300, "qr_decodes": 24}, indent=2))
    else:
        for item in results:
            print("PASS {shape:6}  {width_mm} x {height_mm} x {depth_mm} mm  "
                  "{triangles} STL faces  {volume_mm3} mm^3".format(**item))
        print("PASS 24 QR decodes across STL, 3MF, SVG, flat/view PNG and 300 dpi A4 proof.")
        print("PASS No raw fixture text found in the checked files or inflated 3MF/PDF streams.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
