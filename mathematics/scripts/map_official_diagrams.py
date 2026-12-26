#!/usr/bin/env python3
"""
Deterministically map every official embedded diagram image (already extracted
under public/diagrams/official/<testId>/) to its exact (testId, qNum, phase)
where phase is 'cond' (task condition / figure options) or 'exp' (official
explanation diagram / auxiliary construction).

Fixes the /Length indirect-reference backtracking bug so PDF content streams
decompress completely and yield exact CTM bounding boxes in top-down PDF points.
"""

import concurrent.futures
import glob
import json
import os
import re
import shutil
import subprocess
import time
import zlib
from collections import Counter

from extract_all_zno_cards import (
    TEST_TO_PREFIX,
    SKIP_TESTS,
    load_non_full_tests,
    parse_xml_lines,
    parse_tasks_from_lines,
    pick_pdf,
)
from extract_official_images import (
    parse_pdf_objects,
    get_page_object_ids,
    get_xobjects_from_dict,
    extract_image_bytes,
    OUT_DIR as OFFICIAL_OUT_DIR,
)

MAPPED_OUT = 'scripts/official_diagrams_mapped.json'
TMP_XML_ROOT = '.tmp_map_xml'


def decode_stream_fixed(body: bytes, objs: dict[int, bytes]) -> tuple[bytes, bytes]:
    m = re.search(rb'\bstream\r?\n', body)
    if not m:
        return body, b''
    hdr = body[: m.start()]
    start = m.end()
    # Indirect ref MUST be checked before direct integer (avoids matching "11" in "113 0 R")
    ref_m = re.search(rb'/Length\s+(\d+)\s+\d+\s+R\b', hdr)
    if ref_m and int(ref_m.group(1)) in objs:
        try:
            slen = int(objs[int(ref_m.group(1))].strip())
            if start + slen <= len(body):
                return hdr, body[start : start + slen]
        except Exception:
            pass
    len_m = re.search(rb'/Length\s+(\d+)\b(?!\s+\d+\s+R)', hdr)
    if len_m:
        slen = int(len_m.group(1))
        if start + slen <= len(body):
            return hdr, body[start : start + slen]
    end = body.rfind(b'endstream')
    sdata = body[start:end] if end != -1 else body[start:]
    if sdata.endswith(b'\r\n'):
        sdata = sdata[:-2]
    elif sdata.endswith(b'\n') or sdata.endswith(b'\r'):
        sdata = sdata[:-1]
    return hdr, sdata


def get_page_height_pt(objs: dict[int, bytes], page_id: int) -> float:
    hdr = objs[page_id].split(b'stream', 1)[0]
    m = re.search(rb'/MediaBox\s*\[\s*[\d.\-]+\s+[\d.\-]+\s+[\d.\-]+\s+([\d.\-]+)\s*\]', hdr)
    return float(m.group(1)) if m else 842.88


def get_page_image_placements_fixed(objs: dict[int, bytes], page_id: int) -> list[dict]:
    hdr = objs[page_id].split(b'stream', 1)[0]
    page_h = get_page_height_pt(objs, page_id)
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
        chdr, cdata = decode_stream_fixed(objs[oid], objs)
        if b'/FlateDecode' in chdr:
            try:
                cdata = zlib.decompress(cdata)
            except Exception:
                try:
                    cdata = zlib.decompressobj().decompress(cdata)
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
        r'(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+cm\b'
        r'|/([A-Za-z0-9_.\-]+)\s+Do\b'
        r'|\b(q|Q)\b'
    )
    placements = []

    def walk_stream(txt: str, cur_xobjs: dict[str, int], init_ctm, depth: int = 0):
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
                        # Unit square [0,1]x[0,1] mapped through CTM
                        xs = [e, a + e, c + e, a + c + e]
                        ys = [f, b + f, d + f, b + d + f]
                        x0, x1 = min(xs), max(xs)
                        y_bot_pdf, y_top_pdf = min(ys), max(ys)
                        y_top_pt = page_h - y_top_pdf
                        y_bot_pt = page_h - y_bot_pdf
                        placements.append({
                            'objNum': onum,
                            'xPt': round(x0, 1),
                            'wPt': round(x1 - x0, 1),
                            'hPt': round(y_bot_pt - y_top_pt, 1),
                            'yTopPt': round(y_top_pt, 1),
                            'yBotPt': round(y_bot_pt, 1),
                        })
                    elif re.search(rb'/Subtype\s*/Form\b', ohdr):
                        sub_xobjs = get_xobjects_from_dict(objs, ohdr) or cur_xobjs
                        walk_stream(read_stream_text(onum), sub_xobjs, ctm, depth + 1)
            else:
                vals = tuple(float(m.group(i)) for i in range(1, 7))
                ctm = mul(vals, ctm)

    page_txt = '\n'.join(read_stream_text(cid) for cid in content_ids if cid in objs)
    walk_stream(page_txt, xobjs, (1.0, 0.0, 0.0, 1.0, 0.0, 0.0))
    return placements


def pos_key(page: int, y: float) -> float:
    return page * 1000.0 + y


def assign_phase_and_q(tasks: list[dict], page: int, y_mid: float) -> tuple[int | None, str]:
    pk = pos_key(page, y_mid)
    # 1. Exact range check against condStart..condEnd and expStart..expEnd
    for t in tasks:
        cs = pos_key(t['condStart'][0], t['condStart'][1] - 12.0)
        ce = pos_key(t['condEnd'][0], t['condEnd'][1] + 22.0)
        if cs <= pk <= ce:
            return t['qNum'], 'cond'
        es = pos_key(t['expStart'][0], t['expStart'][1] - 18.0)
        ee = pos_key(t['expEnd'][0], t['expEnd'][1] + 22.0)
        if es <= pk <= ee:
            return t['qNum'], 'exp'
    # 2. Fallback: find which task block [condStart, next.condStart) owns pk, then compare to expStart
    for i, t in enumerate(tasks):
        cs = pos_key(t['condStart'][0], t['condStart'][1] - 20.0)
        next_cs = pos_key(tasks[i + 1]['condStart'][0], tasks[i + 1]['condStart'][1] - 20.0) if i + 1 < len(tasks) else 1e9
        if cs <= pk < next_cs:
            es = pos_key(t['expStart'][0], t['expStart'][1] - 12.0)
            return t['qNum'], ('exp' if pk >= es else 'cond')
    # 3. Before first task or after last task
    if tasks and pk < pos_key(tasks[0]['condStart'][0], tasks[0]['condStart'][1]):
        return None, 'header'
    if tasks:
        return tasks[-1]['qNum'], 'exp'
    return None, 'unknown'


def process_one_test(tid: str, expected_total: int):
    t0 = time.time()
    xml_dir = os.path.join(TMP_XML_ROOT, tid)
    os.makedirs(xml_dir, exist_ok=True)
    pdf_path = pick_pdf(TEST_TO_PREFIX[tid])

    subprocess.run(
        ['gs', '-q', '-dNOPAUSE', '-dBATCH', '-sDEVICE=txtwrite', '-dTextFormat=0',
         f'-sOutputFile={xml_dir}/p%03d.xml', pdf_path],
        check=True
    )
    lines, num_pages = parse_xml_lines(xml_dir)
    tasks = parse_tasks_from_lines(lines, expected_total)

    data = open(pdf_path, 'rb').read()
    objs = parse_pdf_objects(data)
    pages = get_page_object_ids(objs)

    obj_page_counts = Counter()
    all_page_pls = []
    for pi, pid in enumerate(pages, 1):
        pls = get_page_image_placements_fixed(objs, pid)
        for onum in set(p['objNum'] for p in pls):
            obj_page_counts[onum] += 1
        all_page_pls.append((pi, pls))

    # Footer detection
    last_task_end_page = tasks[-1]['expEnd'][0] if tasks else len(pages)

    test_dir = os.path.join(OFFICIAL_OUT_DIR, tid)
    os.makedirs(test_dir, exist_ok=True)

    # Index existing files in public/diagrams/official/<tid>/ by (page, objNum)
    existing_by_key = {}
    for fname in os.listdir(test_dir):
        m = re.fullmatch(r'p(\d+)_o(\d+)\.(png|jpg|jpeg)', fname)
        if m:
            existing_by_key[(int(m.group(1)), int(m.group(2)))] = f'/diagrams/official/{tid}/{fname}'

    mapped = []
    unplaced_count = 0
    for pi, pls in all_page_pls:
        if pi == 1:
            continue
        if pi > last_task_end_page:
            continue
        # Deduplicate same objNum on same page keeping the placement
        seen = set()
        pls_sorted = sorted(pls, key=lambda p: (p['yTopPt'], p['xPt']))
        for pl in pls_sorted:
            onum = pl['objNum']
            if onum in seen:
                continue
            seen.add(onum)
            # Skip repeating site icons / scroll buttons / badges
            if obj_page_counts[onum] > 2:
                continue
            ohdr = objs[onum].split(b'stream', 1)[0]
            w_m = re.search(rb'/Width\s+(\d+)', ohdr)
            h_m = re.search(rb'/Height\s+(\d+)', ohdr)
            if not w_m or not h_m:
                continue
            w, h = int(w_m.group(1)), int(h_m.group(1))
            if min(w, h) < 40 or (w < 80 and h < 80):
                continue
            # Also skip very tiny rendered boxes (< 22pt tall and < 22pt wide)
            if pl['wPt'] < 22 and pl['hPt'] < 22:
                continue

            # Ensure image file exists under public/diagrams/official/<tid>/
            rel = existing_by_key.get((pi, onum))
            if not rel:
                try:
                    img_bytes, ext, iw, ih, _ = extract_image_bytes(objs, onum)
                    fname = f'p{pi:02d}_o{onum}.{ext}'
                    with open(os.path.join(test_dir, fname), 'wb') as f:
                        f.write(img_bytes)
                    rel = f'/diagrams/official/{tid}/{fname}'
                    w, h = iw, ih
                except Exception:
                    continue

            y_mid = (pl['yTopPt'] + pl['yBotPt']) / 2.0
            qn, phase = assign_phase_and_q(tasks, pi, y_mid)
            if qn is None or phase not in ('cond', 'exp'):
                unplaced_count += 1
                continue

            mapped.append({
                'qNum': qn,
                'phase': phase,
                'file': rel,
                'page': pi,
                'objNum': onum,
                'w': w,
                'h': h,
                'xPt': pl['xPt'],
                'wPt': pl['wPt'],
                'hPt': pl['hPt'],
                'yTopPt': pl['yTopPt'],
                'yBotPt': pl['yBotPt'],
            })

    # Group by qNum -> { cond: [...], exp: [...] }
    by_q: dict[str, dict[str, list[dict]]] = {}
    for item in mapped:
        qk = str(item['qNum'])
        entry = by_q.setdefault(qk, {'cond': [], 'exp': []})
        entry[item['phase']].append(item)

    for entry in by_q.values():
        entry['cond'].sort(key=lambda x: (x['page'], x['yTopPt'], x['xPt']))
        entry['exp'].sort(key=lambda x: (x['page'], x['yTopPt'], x['xPt']))

    shutil.rmtree(xml_dir, ignore_errors=True)
    return tid, {
        'testId': tid,
        'pdf': os.path.basename(pdf_path),
        'pages': len(pages),
        'mappedCount': len(mapped),
        'unplacedCount': unplaced_count,
        'condImages': sum(len(v['cond']) for v in by_q.values()),
        'expImages': sum(len(v['exp']) for v in by_q.values()),
        'byQuestion': by_q,
        'elapsed': round(time.time() - t0, 1),
    }


def main():
    non_full = load_non_full_tests()
    os.makedirs(TMP_XML_ROOT, exist_ok=True)
    t_all = time.time()
    out = {}
    with concurrent.futures.ProcessPoolExecutor(max_workers=4) as ex:
        futs = {ex.submit(process_one_test, tid, non_full[tid]): tid for tid in sorted(non_full)}
        for fut in concurrent.futures.as_completed(futs):
            tid, res = fut.result()
            out[tid] = res
            print(
                f"  [OK] {tid:14s} mapped={res['mappedCount']:2d} "
                f"(cond={res['condImages']:2d}, exp={res['expImages']:2d}) "
                f"unplaced={res['unplacedCount']} {res['elapsed']:4.1f}s",
                flush=True
            )
    shutil.rmtree(TMP_XML_ROOT, ignore_errors=True)
    with open(MAPPED_OUT, 'w', encoding='utf-8') as f:
        json.dump(out, f, ensure_ascii=False, indent=2)

    tot = sum(v['mappedCount'] for v in out.values())
    tc = sum(v['condImages'] for v in out.values())
    te = sum(v['expImages'] for v in out.values())
    tu = sum(v['unplacedCount'] for v in out.values())
    print(f'Done in {round(time.time() - t_all, 1)}s: {len(out)} tests, {tot} diagrams mapped (cond={tc}, exp={te}, unplaced={tu}). Saved {MAPPED_OUT}')


if __name__ == '__main__':
    main()
