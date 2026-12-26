#!/usr/bin/env python3
"""
Deterministically extract real official embedded images from zno.osvita.ua PDFs
using only Python stdlib + Ghostscript (for per-page text extraction).
Zero LLM re-reading, lossless PNG output, strict chrome filtering.
"""

import argparse
import glob
import hashlib
import json
import os
import re
import struct
import subprocess
import zlib
from collections import Counter

TARGET_TESTS = [
    ('2026_session1', '01_2026'),
    ('2026_session2', '02_2026'),
    ('2026_demo', '03_2026'),
    ('2025_session1', '04_2025'),
    ('2025_session2', '05_2025'),
    ('2024_session1', '06_2024'),
    ('2024_session2', '07_2024'),
    ('2024_demo', '08_2024'),
    ('2023_session1', '09_2023'),
    ('2023_session2', '10_2023'),
    ('2023_demo', '11_2023'),
    ('2022_main', '12_2022'),
    ('2022_demo', '13_2022'),
    ('2021_add', '14_2021'),
    ('2021_main', '15_2021'),
    ('2021_trial', '16_2021'),
    ('2021_demo', '17_2021'),
    ('2020_main', '18_2020'),
    ('2020_add', '19_2020'),
    ('2020_trial', '20_2020'),
    ('2019_main', '21_2019'),
    ('2019_add', '22_2019'),
    ('2019_trial', '23_2019'),
    ('2018_main', '24_2018'),
    ('2018_add', '25_2018'),
    ('2018_trial', '26_2018'),
    ('2017_main', '27_2017'),
    ('2017_add', '28_2017'),
    ('2017_trial', '29_2017'),
    ('2016_main', '30_2016'),
    ('2016_add', '31_2016'),
    ('2016_trial', '32_2016'),
    ('2015_main', '33_2015'),
    ('2015_add', '34_2015'),
    ('2015_trial', '35_2015'),
    ('2014_main', '36_2014'),
    ('2014_add', '37_2014'),
    ('2014_trial', '38_2014'),
    ('2013_session1', '39_2013'),
    ('2013_session2', '40_2013'),
    ('2013_trial', '41_2013'),
    ('2012_session1', '42_2012'),
    ('2012_session2', '43_2012'),
    ('2012_trial', '44_2012'),
    ('2011_main', '45_2011'),
    ('2011_trial', '46_2011'),
    ('2010_session1', '47_2010'),
    ('2010_session2', '48_2010'),
    ('2010_trial1', '49_2010'),
    ('2010_trial2', '50_2010'),
    ('2009_main', '51_2009'),
    ('2008_main', '52_2008'),
    ('2007_main', '53_2007'),
]

PDF_DIR = 'public/assets/aistudio'
OUT_DIR = 'public/diagrams/official'
MANIFEST_PATH = 'scripts/official_images_manifest.json'


def pick_newest_pdf(prefix: str) -> str:
    matches = glob.glob(os.path.join(PDF_DIR, f'{prefix}*.pdf'))
    if not matches:
        raise FileNotFoundError(f'No PDF found for prefix {prefix}')
    matches.sort(key=lambda p: (os.path.getmtime(p), os.path.getsize(p)), reverse=True)
    return matches[0]


def png_chunk(chunk_type: bytes, data: bytes) -> bytes:
    crc = zlib.crc32(chunk_type + data) & 0xFFFFFFFF
    return struct.pack('>I', len(data)) + chunk_type + data + struct.pack('>I', crc)


def encode_png_rgb_or_gray(raw: bytes, width: int, height: int, color_type: int) -> bytes:
    bpp = {0: 1, 2: 3, 4: 2, 6: 4}[color_type]
    stride = width * bpp
    expected = stride * height
    if len(raw) < expected:
        raise ValueError(f'Image stream too short: got {len(raw)}, expected {expected} ({width}x{height} ct={color_type})')
    scanlines = bytearray()
    for y in range(height):
        scanlines.append(0)
        scanlines.extend(raw[y * stride : (y + 1) * stride])
    ihdr = struct.pack('>IIBBBBB', width, height, 8, color_type, 0, 0, 0)
    idat = zlib.compress(bytes(scanlines), level=6)
    return b'\x89PNG\r\n\x1a\n' + png_chunk(b'IHDR', ihdr) + png_chunk(b'IDAT', idat) + png_chunk(b'IEND', b'')


def parse_pdf_objects(data: bytes) -> dict[int, bytes]:
    """Parse PDF indirect objects without prematurely truncating binary streams."""
    objs: dict[int, bytes] = {}
    start_re = re.compile(rb'(?:^|[\r\n])\s*(\d+)\s+(\d+)\s+obj\b')
    pos = 0
    n = len(data)
    while True:
        m = start_re.search(data, pos)
        if not m:
            break
        obj_num = int(m.group(1))
        body_start = m.end()
        # Look for stream or endobj in dictionary window
        endobj_m = re.search(rb'\bendobj\b', data[body_start : body_start + 65536])
        stream_m = re.search(rb'\bstream\r?\n', data[body_start : body_start + 8192])
        if stream_m and (not endobj_m or stream_m.start() < endobj_m.start()):
            hdr = data[body_start : body_start + stream_m.start()]
            sdata_start = body_start + stream_m.end()
            # Prefer explicit literal integer /Length if present
            len_m = re.search(rb'/Length\s+(\d+)(?!\s+\d+\s+R)', hdr)
            if len_m:
                slen = int(len_m.group(1))
                end_search_from = min(n, sdata_start + slen)
            else:
                end_search_from = sdata_start
            es_m = re.search(rb'\r?\n?endstream\s*endobj\b', data[end_search_from:])
            if es_m:
                body_end = end_search_from + es_m.end()
                objs[obj_num] = data[body_start : end_search_from + es_m.start()] + b'\nendstream'
                pos = body_end
                continue
        if endobj_m:
            objs[obj_num] = data[body_start : body_start + endobj_m.start()]
            pos = body_start + endobj_m.end()
        else:
            full_end = re.search(rb'\bendobj\b', data[body_start:])
            if not full_end:
                break
            objs[obj_num] = data[body_start : body_start + full_end.start()]
            pos = body_start + full_end.end()
    return objs


def decode_stream(body: bytes, objs: dict[int, bytes] | None = None) -> tuple[bytes, bytes]:
    m = re.search(rb'\bstream\r?\n', body)
    if not m:
        return body, b''
    hdr = body[: m.start()]
    start = m.end()
    # Try explicit /Length first when available
    len_m = re.search(rb'/Length\s+(\d+)(?!\s+\d+\s+R)', hdr)
    if len_m:
        slen = int(len_m.group(1))
        if start + slen <= len(body):
            return hdr, body[start : start + slen]
    elif objs is not None:
        ref_m = re.search(rb'/Length\s+(\d+)\s+\d+\s+R', hdr)
        if ref_m and int(ref_m.group(1)) in objs:
            try:
                slen = int(objs[int(ref_m.group(1))].strip())
                if start + slen <= len(body):
                    return hdr, body[start : start + slen]
            except Exception:
                pass
    end = body.rfind(b'endstream')
    sdata = body[start:end] if end != -1 else body[start:]
    if sdata.endswith(b'\r\n'):
        sdata = sdata[:-2]
    elif sdata.endswith(b'\n') or sdata.endswith(b'\r'):
        sdata = sdata[:-1]
    return hdr, sdata


def apply_png_predictor(raw: bytes, width: int, channels: int, bpc: int, predictor: int) -> bytes:
    if predictor < 10:
        return raw
    bpp = max(1, (channels * bpc + 7) // 8)
    row_len = (width * channels * bpc + 7) // 8
    stride = row_len + 1
    if len(raw) < stride:
        return raw
    height = len(raw) // stride
    out = bytearray(height * row_len)
    for y in range(height):
        f = raw[y * stride]
        src = raw[y * stride + 1 : (y + 1) * stride]
        dst_off = y * row_len
        for x in range(row_len):
            val = src[x]
            left = out[dst_off + x - bpp] if x >= bpp else 0
            up = out[dst_off - row_len + x] if y > 0 else 0
            up_left = out[dst_off - row_len + x - bpp] if (y > 0 and x >= bpp) else 0
            if f == 0:
                res = val
            elif f == 1:
                res = (val + left) & 0xFF
            elif f == 2:
                res = (val + up) & 0xFF
            elif f == 3:
                res = (val + ((left + up) >> 1)) & 0xFF
            elif f == 4:
                p = left + up - up_left
                pa, pb, pc = abs(p - left), abs(p - up), abs(p - up_left)
                pr = left if (pa <= pb and pa <= pc) else (up if pb <= pc else up_left)
                res = (val + pr) & 0xFF
            else:
                res = val
            out[dst_off + x] = res
    return bytes(out)


def get_page_object_ids(objs: dict[int, bytes]) -> list[int]:
    catalogs = [num for num, body in objs.items() if re.search(rb'/Type\s*/Catalog\b', body.split(b'stream', 1)[0])]
    if not catalogs:
        raise RuntimeError('No PDF Catalog found')
    pages_ref = re.search(rb'/Pages\s+(\d+)', objs[catalogs[0]])
    pages: list[int] = []

    def walk(node_id: int):
        hdr = objs[node_id].split(b'stream', 1)[0]
        if re.search(rb'/Type\s*/Page\b(?!s)', hdr):
            pages.append(node_id)
        else:
            km = re.search(rb'/Kids\s*\[([^\]]+)\]', hdr)
            if km:
                for r in re.findall(rb'(\d+)\s+\d+\s+R', km.group(1)):
                    walk(int(r))

    walk(int(pages_ref.group(1)))
    return pages


def get_xobjects_from_dict(objs: dict[int, bytes], hdr: bytes) -> dict[str, int]:
    res_m = re.search(rb'/Resources\s+(\d+)\s+\d+\s+R', hdr)
    if res_m and int(res_m.group(1)) in objs:
        res_txt = objs[int(res_m.group(1))]
    else:
        res_inline = re.search(rb'/Resources\s*<<(.*?)>>', hdr, re.S)
        res_txt = res_inline.group(1) if res_inline else hdr
    xobj_m = re.search(rb'/XObject\s+(\d+)\s+\d+\s+R', res_txt)
    if xobj_m and int(xobj_m.group(1)) in objs:
        xobj_txt = objs[int(xobj_m.group(1))]
    else:
        inline_m = re.search(rb'/XObject\s*<<(.*?)>>', res_txt, re.S)
        xobj_txt = inline_m.group(1) if inline_m else b''
    return {n.decode('latin1'): int(o) for n, o in re.findall(rb'/([A-Za-z0-9_.\-]+)\s+(\d+)\s+\d+\s+R', xobj_txt)}


def get_page_image_placements(objs: dict[int, bytes], page_id: int) -> list[dict]:
    """Parse content stream CTM stack (including nested Form XObjects) for image placements."""
    hdr = objs[page_id].split(b'stream', 1)[0]
    xobjs = get_xobjects_from_dict(objs, hdr)
    content_ids = []
    cm_arr = re.search(rb'/Contents\s*\[([^\]]+)\]', hdr)
    if cm_arr:
        content_ids = [int(r) for r in re.findall(rb'(\d+)\s+\d+\s+R', cm_arr.group(1))]
    else:
        cm_one = re.search(rb'/Contents\s+(\d+)\s+\d+\s+R', hdr)
        if cm_one:
            content_ids = [int(cm_one.group(1))]

    def read_stream_text(oid: int) -> str:
        chdr, cdata = decode_stream(objs[oid], objs)
        if b'/FlateDecode' in chdr:
            try:
                cdata = zlib.decompress(cdata)
            except Exception:
                pass
        return cdata.decode('latin1', errors='ignore')

    def mul(m1, m2):
        a1, b1, c1, d1, e1, f1 = m1
        a2, b2, c2, d2, e2, f2 = m2
        return (
            a1 * a2 + b1 * c2,
            a1 * b2 + b1 * d2,
            c1 * a2 + d1 * c2,
            c1 * b2 + d1 * d2,
            e1 * a2 + f1 * c2 + e2,
            e1 * b2 + f1 * d2 + f2,
        )

    tok_re = re.compile(
        r'(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+cm\b|/([A-Za-z0-9_.\-]+)\s+Do\b|\b(q|Q)\b'
    )
    placements = []

    def walk_stream(txt: str, cur_xobjs: dict[str, int], init_ctm: tuple[float, float, float, float, float, float], depth: int = 0):
        if depth > 4:
            return
        stack = []
        ctm = init_ctm
        for m in tok_re.finditer(txt):
            if m.group(8) == 'q':
                stack.append(ctm)
            elif m.group(8) == 'Q':
                if stack:
                    ctm = stack.pop()
            elif m.group(7):
                name = m.group(7)
                if name in cur_xobjs:
                    onum = cur_xobjs[name]
                    if onum not in objs:
                        continue
                    ohdr = objs[onum].split(b'stream', 1)[0]
                    if re.search(rb'/Subtype\s*/Image\b', ohdr):
                        a, b, c, d, e, f = ctm
                        placements.append({
                            'name': name,
                            'objNum': onum,
                            'x': round(e, 1),
                            'y': round(f, 1),
                            'wPt': round(abs(a), 1),
                            'hPt': round(abs(d), 1),
                        })
                    elif re.search(rb'/Subtype\s*/Form\b', ohdr):
                        sub_xobjs = get_xobjects_from_dict(objs, ohdr) or cur_xobjs
                        walk_stream(read_stream_text(onum), sub_xobjs, ctm, depth + 1)
            else:
                vals = tuple(float(m.group(i)) for i in range(1, 7))
                ctm = mul(vals, ctm)

    page_txt = '\n'.join(read_stream_text(cid) for cid in content_ids if cid in objs)
    walk_stream(page_txt, xobjs, (1.0, 0.0, 0.0, 1.0, 0.0, 0.0))

    # Fallback: ensure any direct Image XObject on the page that wasn't caught via Do regex is still captured,
    # excluding /SMask alpha channels referenced by other Image XObjects.
    placed_objs = {p['objNum'] for p in placements}
    smask_objs = set()
    for onum in xobjs.values():
        if onum in objs:
            sm = re.search(rb'/SMask\s+(\d+)\s+\d+\s+R', objs[onum].split(b'stream', 1)[0])
            if sm:
                smask_objs.add(int(sm.group(1)))
    for name, onum in xobjs.items():
        if onum not in placed_objs and onum not in smask_objs and onum in objs:
            ohdr = objs[onum].split(b'stream', 1)[0]
            if re.search(rb'/Subtype\s*/Image\b', ohdr):
                placements.append({'name': name, 'objNum': onum, 'x': 0.0, 'y': 0.0, 'wPt': 0.0, 'hPt': 0.0})
    return placements


def extract_page_texts_gs(pdf_path: str) -> list[str]:
    out = subprocess.check_output(
        ['gs', '-q', '-dNOPAUSE', '-dBATCH', '-sDEVICE=txtwrite', '-sOutputFile=-', pdf_path],
        stderr=subprocess.DEVNULL,
    ).decode('utf-8', errors='replace')
    pages = out.split('\x0c')
    if pages and not pages[-1].strip():
        pages = pages[:-1]
    return pages


def unpack_subbyte(data: bytes, width: int, height: int, channels: int, bpc: int) -> bytes:
    row_bits = width * channels * bpc
    row_bytes = (row_bits + 7) // 8
    mask = (1 << bpc) - 1
    out = bytearray(width * height * channels)
    oi = 0
    for y in range(height):
        row = data[y * row_bytes : (y + 1) * row_bytes]
        bit_pos = 0
        for _ in range(width * channels):
            byte_idx = bit_pos >> 3
            shift = 8 - bpc - (bit_pos & 7)
            val = (row[byte_idx] >> shift) & mask if byte_idx < len(row) else 0
            out[oi] = val
            oi += 1
            bit_pos += bpc
    return bytes(out)


def extract_indexed_palette(objs: dict[int, bytes], cs_bytes: bytes) -> bytes:
    m = re.search(rb'\[\s*/Indexed\s+\S+(?:\s+\d+\s+\d+\s+R)?\s+\d+\s+(?:(\d+)\s+\d+\s+R|<([0-9A-Fa-f\s]+)>|\((.*?)\))\s*\]', cs_bytes, re.S)
    if not m:
        raise NotImplementedError('Unsupported Indexed ColorSpace syntax')
    if m.group(1):
        pid = int(m.group(1))
        phdr, praw = decode_stream(objs[pid], objs)
        if b'/FlateDecode' in phdr:
            praw = zlib.decompress(praw)
        return praw
    if m.group(2):
        hex_str = re.sub(rb'\s+', b'', m.group(2))
        return bytes.fromhex(hex_str.decode('ascii'))
    return m.group(3)


def extract_image_bytes(objs: dict[int, bytes], obj_num: int) -> tuple[bytes, str, int, int, bool]:
    hdr, raw = decode_stream(objs[obj_num], objs)
    w = int(re.search(rb'/Width\s+(\d+)', hdr).group(1))
    h = int(re.search(rb'/Height\s+(\d+)', hdr).group(1))
    bpc_m = re.search(rb'/BitsPerComponent\s+(\d+)', hdr)
    bpc = int(bpc_m.group(1)) if bpc_m else 8
    cs_m = re.search(rb'/ColorSpace\s*(/[\w]+|\[.*?\]|\d+\s+\d+\s+R)', hdr, re.S)
    cs_bytes = cs_m.group(1) if cs_m else b'/DeviceRGB'
    if re.fullmatch(rb'\d+\s+\d+\s+R', cs_bytes.strip()):
        ref_id = int(cs_bytes.split()[0])
        if ref_id in objs:
            cs_bytes = objs[ref_id].split(b'stream', 1)[0].strip()
    cs = cs_bytes.decode('latin1', errors='ignore')
    flt_m = re.search(rb'/Filter\s*(/[\w]+|\[[^\]]+\])', hdr)
    flt = flt_m.group(1).decode('latin1') if flt_m else ''
    sm_m = re.search(rb'/SMask\s+(\d+)', hdr)
    has_smask = sm_m is not None

    if 'DCTDecode' in flt:
        return raw, 'jpg', w, h, has_smask

    if 'FlateDecode' in flt or flt == '':
        data = zlib.decompress(raw) if 'FlateDecode' in flt else raw
        pred_m = re.search(rb'/Predictor\s+(\d+)', hdr)
        predictor = int(pred_m.group(1)) if pred_m else 1

        if 'Indexed' in cs:
            palette = extract_indexed_palette(objs, cs_bytes)
            if predictor >= 10:
                data = apply_png_predictor(data, w, 1, bpc, predictor)
            indices = unpack_subbyte(data, w, h, 1, bpc) if bpc < 8 else data[: w * h]
            rgb = bytearray(w * h * 3)
            for i, idx in enumerate(indices):
                p = idx * 3
                if p + 2 < len(palette):
                    rgb[i * 3] = palette[p]
                    rgb[i * 3 + 1] = palette[p + 1]
                    rgb[i * 3 + 2] = palette[p + 2]
            data = bytes(rgb)
            channels, ct = 3, 2
        else:
            if 'DeviceGray' in cs:
                channels, ct = 1, 0
            elif 'DeviceCMYK' in cs:
                channels, ct = 4, 2
            elif 'ICCBased' in cs:
                # Check /N in ICC profile stream
                icc_m = re.search(rb'(\d+)\s+\d+\s+R', cs_bytes)
                n_val = 3
                if icc_m and int(icc_m.group(1)) in objs:
                    nm = re.search(rb'/N\s+(\d+)', objs[int(icc_m.group(1))])
                    if nm:
                        n_val = int(nm.group(1))
                channels = n_val
                ct = 0 if n_val == 1 else 2
            else:
                channels, ct = 3, 2

            if predictor >= 10:
                data = apply_png_predictor(data, w, channels, bpc, predictor)
            if bpc < 8:
                unpacked = unpack_subbyte(data, w, h, channels, bpc)
                scale = 255 // ((1 << bpc) - 1)
                data = bytes(v * scale for v in unpacked)
            if channels == 4:
                # CMYK (possibly inverted) -> RGB
                rgb = bytearray(w * h * 3)
                for i in range(w * h):
                    c = data[i * 4] / 255.0
                    m = data[i * 4 + 1] / 255.0
                    y = data[i * 4 + 2] / 255.0
                    k = data[i * 4 + 3] / 255.0
                    rgb[i * 3] = int(round(255 * (1 - c) * (1 - k)))
                    rgb[i * 3 + 1] = int(round(255 * (1 - m) * (1 - k)))
                    rgb[i * 3 + 2] = int(round(255 * (1 - y) * (1 - k)))
                data = bytes(rgb)
                channels, ct = 3, 2

        if has_smask:
            shdr, sraw = decode_stream(objs[int(sm_m.group(1))], objs)
            sdata = zlib.decompress(sraw) if b'/FlateDecode' in shdr else sraw
            spred_m = re.search(rb'/Predictor\s+(\d+)', shdr)
            if spred_m and int(spred_m.group(1)) >= 10:
                sdata = apply_png_predictor(sdata, w, 1, 8, int(spred_m.group(1)))
            if channels == 3 and len(sdata) >= w * h:
                out = bytearray(w * h * 3)
                for i in range(w * h):
                    a = sdata[i] / 255.0
                    out[i * 3] = int(round(data[i * 3] * a + 255 * (1 - a)))
                    out[i * 3 + 1] = int(round(data[i * 3 + 1] * a + 255 * (1 - a)))
                    out[i * 3 + 2] = int(round(data[i * 3 + 2] * a + 255 * (1 - a)))
                data = bytes(out)
            elif channels == 1 and len(sdata) >= w * h:
                out = bytearray(w * h)
                for i in range(w * h):
                    a = sdata[i] / 255.0
                    out[i] = int(round(data[i] * a + 255 * (1 - a)))
                data = bytes(out)

        # Reject completely solid/blank single-color images (e.g. empty canvas/spacer rectangles)
        if ct == 0 and data == data[:1] * (w * h):
            raise ValueError('Solid single-color gray image')
        if ct == 2 and data == data[:3] * (w * h):
            raise ValueError('Solid single-color RGB image')

        png = encode_png_rgb_or_gray(data, w, h, ct)
        return png, 'png', w, h, has_smask

    raise NotImplementedError(f'Unsupported filter {flt} on obj {obj_num}')


def is_cached(entry: dict | None, pdf_name: str) -> bool:
    if not entry or entry.get('pdf') != pdf_name:
        return False
    imgs = entry.get('images') or []
    for im in imgs:
        rel = im['file'].lstrip('/')
        if not os.path.exists(os.path.join('public', rel)):
            return False
    return True


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--force', action='store_true', help='Re-extract even if already cached')
    parser.add_argument('--only', nargs='*', help='Only process specific testIds')
    args = parser.parse_args()

    os.makedirs(OUT_DIR, exist_ok=True)
    manifest: dict = {}
    if os.path.exists(MANIFEST_PATH):
        with open(MANIFEST_PATH, 'r', encoding='utf-8') as f:
            manifest = json.load(f)

    for test_id, prefix in TARGET_TESTS:
        if args.only and test_id not in args.only:
            continue
        pdf_path = pick_newest_pdf(prefix)
        pdf_name = os.path.basename(pdf_path)

        if not args.force and is_cached(manifest.get(test_id), pdf_name):
            print(f'[{test_id}] CACHED ({manifest[test_id]["count"]} images) -> skipping')
            continue

        data = open(pdf_path, 'rb').read()
        objs = parse_pdf_objects(data)
        pages = get_page_object_ids(objs)
        page_texts = extract_page_texts_gs(pdf_path)
        while len(page_texts) < len(pages):
            page_texts.append('')

        obj_page_counts = Counter()
        page_img_placements = []
        for pi, pid in enumerate(pages, 1):
            placements = get_page_image_placements(objs, pid)
            for onum in set(p['objNum'] for p in placements):
                obj_page_counts[onum] += 1
            page_img_placements.append((pi, placements))

        cur_q = 0
        cur_phase = 'header'
        page_meta = []
        for pi, txt in enumerate(page_texts, 1):
            has_footer = ('© 2007–2026' in txt or '© 2007-2026' in txt or 'Усі завдання ЗНО з математики' in txt)
            events = []
            for line in txt.splitlines():
                ls = line.strip()
                m_q = re.search(r'Завдання\s+(\d+)\s+з\s+(\d+)', ls)
                if m_q:
                    cur_q = int(m_q.group(1))
                    cur_phase = 'cond'
                    events.append(('q', cur_q))
                elif re.match(r'^Пояснення$', ls) or ('ТЕМА:' in ls and cur_phase == 'cond'):
                    cur_phase = 'exp'
                    events.append(('exp', cur_q))
                elif re.search(r'Відповідь:', ls):
                    events.append(('ans', cur_q))
            page_meta.append({
                'page': pi,
                'has_footer': has_footer,
                'events': events,
                'end_q': cur_q,
                'end_phase': cur_phase,
            })

        test_out = os.path.join(OUT_DIR, test_id)
        os.makedirs(test_out, exist_ok=True)
        extracted = []

        for pi, placements in page_img_placements:
            pm = page_meta[pi - 1]
            placements_sorted = sorted(placements, key=lambda p: -p['y'])
            if pi == 1:
                continue
            if pm['has_footer'] and pi >= len(pages) - 1:
                continue
            seen_on_page = set()
            for pl in placements_sorted:
                onum = pl['objNum']
                if onum in seen_on_page:
                    continue
                seen_on_page.add(onum)
                if obj_page_counts[onum] > 2:
                    continue
                ohdr = objs[onum].split(b'stream', 1)[0]
                w_m = re.search(rb'/Width\s+(\d+)', ohdr)
                h_m = re.search(rb'/Height\s+(\d+)', ohdr)
                if not w_m or not h_m:
                    continue
                w, h = int(w_m.group(1)), int(h_m.group(1))
                if min(w, h) < 70:
                    continue
                if w < 100 and h < 100:
                    continue
                try:
                    img_bytes, ext, iw, ih, has_smask = extract_image_bytes(objs, onum)
                except Exception as e:
                    print(f'  WARN {test_id} p{pi} #{onum}: {e}')
                    continue
                sha1 = hashlib.sha1(img_bytes).hexdigest()[:12]
                fname = f'p{pi:02d}_o{onum}.{ext}'
                fpath = os.path.join(test_out, fname)
                with open(fpath, 'wb') as f:
                    f.write(img_bytes)
                extracted.append({
                    'file': f'/diagrams/official/{test_id}/{fname}',
                    'page': pi,
                    'objNum': onum,
                    'w': iw,
                    'h': ih,
                    'y': pl['y'],
                    'hPt': pl['hPt'],
                    'sha1': sha1,
                    'hasSMask': has_smask,
                    'pageEvents': pm['events'],
                    'pageEndQ': pm['end_q'],
                    'pageEndPhase': pm['end_phase'],
                })

        manifest[test_id] = {
            'pdf': pdf_name,
            'pages': len(pages),
            'count': len(extracted),
            'images': extracted,
        }
        print(f'[{test_id}] {pdf_name} -> {len(pages)} pages, {len(extracted)} real images extracted')

    with open(MANIFEST_PATH, 'w', encoding='utf-8') as f:
        json.dump(manifest, f, ensure_ascii=False, indent=2)
    print(f'Saved manifest to {MANIFEST_PATH}')


if __name__ == '__main__':
    main()

