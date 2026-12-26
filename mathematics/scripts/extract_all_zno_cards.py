#!/usr/bin/env python3
"""
Extract crisp, trimmed, official condition cards, explanation cards, and
answer verification strips for all non-full ZNO/NMT PDFs (2007–2024).

Uses ONLY Python stdlib + Ghostscript (/usr/bin/gs).
Outputs:
  - public/diagrams/cards/<testId>/q{N}_cond.png
  - public/diagrams/cards/<testId>/q{N}_exp.png
  - scripts/all_zno_extracted.json   (metadata, kind, topic, parsed answers)
  - .tmp_ans_crops/<testId>_q{N}.png (for tasks needing visual answer verification)
"""

import argparse
import concurrent.futures
import glob
import html
import json
import os
import re
import shutil
import struct
import subprocess
import time
import xml.etree.ElementTree as ET
import zlib

TEST_TO_PREFIX = {
    '2026_session1': '01_2026', '2026_session2': '02_2026', '2026_demo': '03_2026',
    '2025_session1': '04_2025', '2025_session2': '05_2025',
    '2024_session1': '06_2024', '2024_session2': '07_2024', '2024_demo': '08_2024',
    '2023_session1': '09_2023', '2023_session2': '10_2023', '2023_demo': '11_2023',
    '2022_main': '12_2022', '2022_demo': '13_2022',
    '2021_add': '14_2021', '2021_main': '15_2021', '2021_trial': '16_2021', '2021_demo': '17_2021',
    '2020_main': '18_2020', '2020_add': '19_2020', '2020_trial': '20_2020',
    '2019_main': '21_2019', '2019_add': '22_2019', '2019_trial': '23_2019',
    '2018_main': '24_2018', '2018_add': '25_2018', '2018_trial': '26_2018',
    '2017_main': '27_2017', '2017_add': '28_2017', '2017_trial': '29_2017',
    '2016_main': '30_2016', '2016_add': '31_2016', '2016_trial': '32_2016',
    '2015_main': '33_2015', '2015_add': '34_2015', '2015_trial': '35_2015',
    '2014_main': '36_2014', '2014_add': '37_2014', '2014_trial': '38_2014',
    '2013_session1': '39_2013', '2013_session2': '40_2013', '2013_trial': '41_2013',
    '2012_session1': '42_2012', '2012_session2': '43_2012', '2012_trial': '44_2012',
    '2011_main': '45_2011', '2011_trial': '46_2011',
    '2010_session1': '47_2010', '2010_session2': '48_2010', '2010_trial1': '49_2010', '2010_trial2': '50_2010',
    '2009_main': '51_2009', '2008_main': '52_2008', '2007_main': '53_2007',
}

LATIN_TO_CYR_ANS = {
    'A': 'А', 'B': 'В', 'C': 'С', 'E': 'Е', 'H': 'Н', 'I': 'І',
    'K': 'К', 'M': 'М', 'O': 'О', 'P': 'Р', 'T': 'Т', 'X': 'Х',
    'a': 'А', 'b': 'В',
}

VALID_LETTERS = {'А', 'Б', 'В', 'Г', 'Д'}
CARDS_OUT_ROOT = 'public/diagrams/cards'
ANS_CROPS_ROOT = '.tmp_ans_crops'
EXTRACTED_JSON = 'scripts/all_zno_extracted.json'
TMP_ROOT = '.tmp_card_work'

SKIP_TESTS = {
    '2022_demo', '2024_session1', '2025_session1', '2025_session2',
    '2026_demo', '2026_session1', '2026_session2',
}

CONTENT_X0_PT = 40.0
CONTENT_X1_PT = 556.0
PAGE_TOP_SAFE_PT = 22.0
PAGE_BOT_SAFE_PT = 816.0
DPI = 144


def norm_ans_letter(ch: str) -> str:
    ch = ch.strip().upper()
    return LATIN_TO_CYR_ANS.get(ch, ch)


def pick_pdf(prefix: str) -> str:
    matches = glob.glob(f'public/assets/aistudio/{prefix}*.pdf')
    if not matches:
        raise FileNotFoundError(f'No PDF found for prefix {prefix}')
    # Duplicate uploads share identical mtimes; the larger PDF is always the complete render with all embedded diagrams.
    matches.sort(key=lambda p: os.path.getsize(p), reverse=True)
    return matches[0]


def load_non_full_tests() -> dict[str, int]:
    tests = {}
    for p in sorted(glob.glob('src/data/archive/y*.json')):
        with open(p, encoding='utf-8') as f:
            arr = json.load(f)
        for t in arr:
            tid = t['testId']
            if tid in SKIP_TESTS:
                continue
            tests[tid] = tests.get(tid, 0) + 1
    return tests


def _paeth(a: int, b: int, c: int) -> int:
    p = a + b - c
    pa = abs(p - a)
    pb = abs(p - b)
    pc = abs(p - c)
    if pa <= pb and pa <= pc:
        return a
    if pb <= pc:
        return b
    return c


def read_png_rgb(path: str) -> tuple[int, int, bytearray]:
    with open(path, 'rb') as f:
        data = f.read()
    if data[:8] != b'\x89PNG\r\n\x1a\n':
        raise ValueError(f'Not a PNG: {path}')
    pos = 8
    idat_parts = []
    width = height = bit_depth = color_type = interlace = 0
    while pos < len(data):
        length, ctype = struct.unpack('>I4s', data[pos:pos + 8])
        chunk = data[pos + 8:pos + 8 + length]
        pos += 12 + length
        if ctype == b'IHDR':
            width, height, bit_depth, color_type, _, _, interlace = struct.unpack('>IIBBBBB', chunk)
            if bit_depth != 8 or color_type != 2 or interlace != 0:
                raise ValueError(f'Unsupported PNG format bd={bit_depth},ct={color_type},il={interlace} in {path}')
        elif ctype == b'IDAT':
            idat_parts.append(chunk)
        elif ctype == b'IEND':
            break

    raw_comp = zlib.decompress(b''.join(idat_parts))
    bpp = 3
    stride = width * bpp
    out = bytearray(stride * height)
    prev = bytearray(stride)
    in_pos = 0
    for y in range(height):
        flt = raw_comp[in_pos]
        in_pos += 1
        row = bytearray(raw_comp[in_pos:in_pos + stride])
        in_pos += stride
        if flt == 1:
            for i in range(bpp, stride):
                row[i] = (row[i] + row[i - bpp]) & 0xFF
        elif flt == 2:
            for i in range(stride):
                row[i] = (row[i] + prev[i]) & 0xFF
        elif flt == 3:
            for i in range(stride):
                a = row[i - bpp] if i >= bpp else 0
                row[i] = (row[i] + ((a + prev[i]) >> 1)) & 0xFF
        elif flt == 4:
            for i in range(stride):
                a = row[i - bpp] if i >= bpp else 0
                b = prev[i]
                c = prev[i - bpp] if i >= bpp else 0
                row[i] = (row[i] + _paeth(a, b, c)) & 0xFF
        elif flt != 0:
            raise ValueError(f'Unknown PNG filter {flt}')
        out[y * stride:(y + 1) * stride] = row
        prev = row
    return width, height, out


def _png_chunk(ctype: bytes, data: bytes) -> bytes:
    crc = zlib.crc32(ctype + data) & 0xFFFFFFFF
    return struct.pack('>I', len(data)) + ctype + data + struct.pack('>I', crc)


def write_png_rgb(path: str, width: int, height: int, rgb: bytes | bytearray) -> None:
    stride = width * 3
    buf = bytearray((stride + 1) * height)
    dst = 0
    for y in range(height):
        buf[dst] = 0
        dst += 1
        src = y * stride
        buf[dst:dst + stride] = rgb[src:src + stride]
        dst += stride
    ihdr = struct.pack('>IIBBBBB', width, height, 8, 2, 0, 0, 0)
    idat = zlib.compress(buf, level=6)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'wb') as f:
        f.write(b'\x89PNG\r\n\x1a\n' + _png_chunk(b'IHDR', ihdr) + _png_chunk(b'IDAT', idat) + _png_chunk(b'IEND', b''))


def mask_scroll_button(width: int, height: int, rgb: bytearray, sx: float, sy: float) -> None:
    bx0 = max(0, int(510 * sx))
    bx1 = min(width, int(560 * sx))
    by0 = max(0, int(755 * sy))
    by1 = min(height, int(812 * sy))
    if bx1 <= bx0 or by1 <= by0:
        return
    stride = width * 3
    grey_cnt = 0
    tot_cnt = 0
    for y in range(by0, by1, 2):
        row_off = y * stride
        for x in range(bx0, bx1, 2):
            off = row_off + x * 3
            r, g, b = rgb[off], rgb[off + 1], rgb[off + 2]
            tot_cnt += 1
            if 208 <= r <= 236 and abs(r - g) <= 6 and abs(r - b) <= 6:
                grey_cnt += 1
    if tot_cnt > 0 and grey_cnt / tot_cnt >= 0.35:
        white_row = b'\xff' * ((bx1 - bx0) * 3)
        for y in range(by0, by1):
            off = y * stride + bx0 * 3
            rgb[off:off + len(white_row)] = white_row


def is_row_blank(row: memoryview | bytes | bytearray) -> bool:
    return min(row) >= 246


def crop_and_trim_slice(
    width: int,
    height: int,
    rgb: bytearray,
    x0_px: int,
    x1_px: int,
    y0_px: int,
    y1_px: int,
) -> tuple[int, bytearray] | None:
    x0_px = max(0, min(width, x0_px))
    x1_px = max(0, min(width, x1_px))
    y0_px = max(0, min(height, y0_px))
    y1_px = max(0, min(height, y1_px))
    cw = x1_px - x0_px
    if cw <= 0 or y1_px <= y0_px:
        return None
    full_stride = width * 3
    cw3 = cw * 3
    mv = memoryview(rgb)
    top = None
    bot = None
    for y in range(y0_px, y1_px):
        off = y * full_stride + x0_px * 3
        if not is_row_blank(mv[off:off + cw3]):
            if top is None:
                top = y
            bot = y
    if top is None or bot is None:
        return None
    ch = bot - top + 1
    out = bytearray(cw3 * ch)
    for idx, y in enumerate(range(top, bot + 1)):
        src = y * full_stride + x0_px * 3
        dst = idx * cw3
        out[dst:dst + cw3] = mv[src:src + cw3]
    return ch, out


def stitch_slices_to_png(
    out_path: str,
    cw: int,
    slices: list[tuple[int, bytearray]],
    gap_px: int = 12,
    pad_px: int = 12,
) -> tuple[int, int] | None:
    if not slices:
        return None
    total_h = pad_px * 2 + sum(h for h, _ in slices) + gap_px * (len(slices) - 1)
    cw3 = cw * 3
    out = bytearray(b'\xff' * (cw3 * total_h))
    cur_y = pad_px
    for si, (sh, sdata) in enumerate(slices):
        dst = cur_y * cw3
        out[dst:dst + len(sdata)] = sdata
        cur_y += sh
        if si + 1 < len(slices):
            cur_y += gap_px
    write_png_rgb(out_path, cw, total_h, out)
    return cw, total_h


def parse_xml_lines(xml_dir: str):
    pages = sorted(glob.glob(f'{xml_dir}/p*.xml'))
    all_lines = []
    for p_idx, p_path in enumerate(pages, start=1):
        with open(p_path, encoding='utf-8', errors='replace') as f:
            raw = f.read()
        raw_clean = re.sub(r'[\x00-\x08\x0b\x0c\x0e-\x1f]', '', raw)
        spans = []
        try:
            root = ET.fromstring(raw_clean)
            for sp in root.findall('.//span'):
                bbox = [float(v) for v in sp.attrib['bbox'].split()]
                chars = ''.join(ch.attrib.get('c', '') for ch in sp.findall('char'))
                if chars:
                    spans.append((bbox[1], bbox[3], bbox[0], bbox[2], chars))
        except ET.ParseError:
            for m in re.finditer(r'<span\s+bbox="([^"]+)"[^>]*>(.*?)</span>', raw_clean, re.S):
                bbox = [float(v) for v in m.group(1).split()]
                chars = ''.join(html.unescape(cm.group(1)) for cm in re.finditer(r'<char[^>]*\sc="([^"]*)"', m.group(2)))
                if chars:
                    spans.append((bbox[1], bbox[3], bbox[0], bbox[2], chars))

        spans.sort(key=lambda s: (round(s[0] / 3.5), s[2]))
        lines = []
        for s in spans:
            y0, y1, x0, x1, txt = s
            if lines and abs(lines[-1]['y0'] - y0) <= 3.5:
                lines[-1]['items'].append((x0, x1, txt))
                lines[-1]['y0'] = min(lines[-1]['y0'], y0)
                lines[-1]['y1'] = max(lines[-1]['y1'], y1)
            else:
                lines.append({'y0': y0, 'y1': y1, 'items': [(x0, x1, txt)]})
        for ln in lines:
            items = sorted(ln['items'], key=lambda it: it[0])
            text = ''
            prev_x1 = None
            for x0, x1, t in items:
                if prev_x1 is not None and x0 - prev_x1 > 2.5 and not text.endswith(' ') and not t.startswith(' '):
                    text += ' '
                text += t
                prev_x1 = x1
            text = re.sub(r'\s+', ' ', text).strip()
            if text:
                all_lines.append({
                    'p': p_idx,
                    'y0': ln['y0'],
                    'y1': ln['y1'],
                    'x0': items[0][0],
                    'x1': items[-1][1],
                    'text': text,
                })
    return all_lines, len(pages)


def parse_tasks_from_lines(lines, expected_total: int):
    q_starts = []
    seen_q = set()
    for idx, ln in enumerate(lines):
        m = re.match(r'^Завдання\s+(\d+)\s+з\s+(\d+)$', ln['text'])
        if m:
            qn = int(m.group(1))
            if qn not in seen_q:
                seen_q.add(qn)
                q_starts.append((qn, idx))
    if len(q_starts) != expected_total:
        for idx, ln in enumerate(lines):
            m = re.search(r'Завдання\s+(\d+)\s+з\s+(\d+)', ln['text'])
            if m and ln['x0'] > 300:
                qn = int(m.group(1))
                if qn not in seen_q:
                    seen_q.add(qn)
                    q_starts.append((qn, idx))
        q_starts.sort(key=lambda x: x[1])

    tasks = []
    for ti, (qn, start_idx) in enumerate(q_starts):
        end_idx = q_starts[ti + 1][1] if ti + 1 < len(q_starts) else len(lines)
        block = lines[start_idx:end_idx]

        if ti + 1 == len(q_starts):
            for bi, bl in enumerate(block):
                if bl['text'] == 'Новини' or '© 2007' in bl['text'] or 'Усі завдання ЗНО' in bl['text']:
                    block = block[:bi]
                    break

        prompt_end_idx = None
        kind = None
        for bi, bl in enumerate(block):
            txt = bl['text']
            if 'Позначте відповіді' in txt:
                prompt_end_idx = bi
                above_txt = ' '.join(b['text'] for b in block[:bi])
                if re.search(r'\(1[–—-]4\)', above_txt) or re.search(r'\(1[–—-]3\)', above_txt):
                    kind = 'match'
                else:
                    below_slice = block[bi:bi + 10]
                    row_nums = [b['text'] for b in below_slice if re.fullmatch(r'[1-4]', b['text']) and b['x0'] < 100]
                    kind = 'match' if len(row_nums) >= 3 else 'choice'
                break
            elif 'Впишіть відповіді:' in txt:
                prompt_end_idx = bi
                kind = 'multi_numeric'
                break
            elif 'Впишіть відповідь:' in txt:
                prompt_end_idx = bi
                kind = 'numeric'
                break
            elif 'Це завдання відкритого типу' in txt:
                prompt_end_idx = bi
                kind = 'open'
                break

        match_rows = None
        if kind == 'match' and prompt_end_idx is not None:
            above_txt = ' '.join(b['text'] for b in block[:prompt_end_idx])
            if re.search(r'\(1[–—-]4\)', above_txt):
                match_rows = 4
            elif re.search(r'\(1[–—-]3\)', above_txt):
                match_rows = 3
            else:
                below_slice = block[prompt_end_idx:prompt_end_idx + 12]
                row_nums = [b['text'] for b in below_slice if re.fullmatch(r'[1-4]', b['text']) and b['x0'] < 100]
                match_rows = 4 if '4' in row_nums else 3

        exp_start_idx = None
        tema_idx = None
        ans_idx = None
        qid_idx = None
        topic = ''
        for bi, bl in enumerate(block):
            t = bl['text']
            if exp_start_idx is None and (
                re.match(r'^Пояснення$', t)
                or ('Пояснення' in t and 'доступні лише' not in t and bi >= (prompt_end_idx or 0))
            ):
                exp_start_idx = bi
            if 'ТЕМА:' in t:
                if tema_idx is None:
                    tema_idx = bi
                topic = t.split('ТЕМА:', 1)[-1].strip()
            if t.startswith('Відповідь:'):
                ans_idx = bi
            if re.search(r'Тест\s+\d+\.\s*Запитання:\s*\d+', t):
                qid_idx = bi
        if exp_start_idx is None and tema_idx is not None:
            exp_start_idx = tema_idx

        ans_raw = ''
        if ans_idx is not None:
            stop = qid_idx if (qid_idx is not None and qid_idx > ans_idx) else min(len(block), ans_idx + 5)
            ans_raw = ' | '.join(b['text'] for b in block[ans_idx:stop])

        parsed_ans = None
        needs_visual = False
        if kind == 'choice':
            m = re.search(r'Відповідь:\s*([A-ZА-ЯІЇЄ])\b', ans_raw)
            if m:
                ch = norm_ans_letter(m.group(1))
                if ch in VALID_LETTERS:
                    parsed_ans = ch
                else:
                    needs_visual = True
            else:
                needs_visual = True
        elif kind == 'match':
            pairs = re.findall(r'([1-4])\s*[–—\-]?\s*([A-ZА-ЯІЇЄ])', ans_raw.replace('Відповідь:', ''))
            ans_map = {}
            for rn, lt in pairs:
                ch = norm_ans_letter(lt)
                if ch in VALID_LETTERS:
                    ans_map[int(rn)] = ch
            if match_rows and len(ans_map) == match_rows and all(k in ans_map for k in range(1, match_rows + 1)):
                parsed_ans = [ans_map[k] for k in range(1, match_rows + 1)]
            else:
                needs_visual = True
        elif kind == 'numeric':
            after = ans_raw.replace('Відповідь:', '').split('|')[0].strip().rstrip('.')
            after_clean = re.sub(r'\s+', '', after).replace('−', '-')
            if re.fullmatch(r'-?\d+(?:[.,]\d+)?', after_clean):
                parsed_ans = after_clean.replace('.', ',')
            else:
                needs_visual = True
        elif kind in ('multi_numeric', 'open'):
            needs_visual = True

        open_max = None
        if kind == 'open' and prompt_end_idx is not None:
            open_txt = ' '.join(b['text'] for b in block[prompt_end_idx:prompt_end_idx + 6])
            mm = re.search(r'Максимальна кількість балів за це завдання:\s*(\d+)', open_txt)
            if mm:
                open_max = int(mm.group(1))

        header_line = block[0]
        # Start below the "Завдання X з Y" bordered box (if split at page bottom edge, skip fragment on next page)
        if header_line['y1'] >= 795.0:
            cond_start = (header_line['p'] + 1, 52.0)
        else:
            cond_start = (header_line['p'], header_line['y1'] + 10.0)
        pe_line = block[prompt_end_idx] if prompt_end_idx is not None else header_line
        cond_end = (pe_line['p'], max(PAGE_TOP_SAFE_PT, pe_line['y0'] - 16.0))

        # Start explanation cleanly at ТЕМА or after "Пояснення" heading
        if tema_idx is not None and (exp_start_idx is None or tema_idx >= exp_start_idx):
            exp_anchor = block[tema_idx]
            exp_start = (exp_anchor['p'], max(PAGE_TOP_SAFE_PT, exp_anchor['y0'] - 16.0))
        elif exp_start_idx is not None:
            exp_anchor = block[exp_start_idx]
            exp_start = (exp_anchor['p'], exp_anchor['y1'] + 6.0)
        else:
            exp_start = (pe_line['p'], pe_line['y1'] + 40.0)

        if qid_idx is not None:
            qe = block[qid_idx]
            exp_end = (qe['p'], max(PAGE_TOP_SAFE_PT, qe['y0'] - 15.0))
        else:
            last_ln = block[-1]
            exp_end = (last_ln['p'], min(PAGE_BOT_SAFE_PT, last_ln['y1'] + 14.0))

        if ans_idx is not None:
            al = block[ans_idx]
            ans_start = (al['p'], max(PAGE_TOP_SAFE_PT, al['y0'] - 18.0))
            if qid_idx is not None and qid_idx > ans_idx:
                ans_end = (block[qid_idx]['p'], max(PAGE_TOP_SAFE_PT, block[qid_idx]['y0'] - 14.0))
            else:
                ans_end = (al['p'], min(PAGE_BOT_SAFE_PT, al['y1'] + 75.0))
        else:
            ep, ey = exp_end
            ans_start = (ep, max(PAGE_TOP_SAFE_PT, ey - 130.0))
            ans_end = exp_end

        tasks.append({
            'qNum': qn,
            'kind': kind,
            'matchRows': match_rows,
            'openMax': open_max,
            'topic': topic,
            'ansRaw': ans_raw,
            'parsedAns': parsed_ans,
            'needsVisual': needs_visual,
            'condStart': cond_start,
            'condEnd': cond_end,
            'expStart': exp_start,
            'expEnd': exp_end,
            'ansStart': ans_start,
            'ansEnd': ans_end,
            'qPreview': ' '.join(b['text'] for b in block[1:prompt_end_idx])[:180] if prompt_end_idx else '',
        })
    return tasks


def extract_region_slices(page_cache: dict, start_pt: tuple[int, float], end_pt: tuple[int, float], x0_px: int, x1_px: int, sy: float):
    sp, sy0 = start_pt
    ep, ey1 = end_pt
    slices = []
    for p in range(sp, ep + 1):
        if p not in page_cache:
            continue
        w, h, rgb = page_cache[p]
        y_top_pt = sy0 if p == sp else PAGE_TOP_SAFE_PT
        y_bot_pt = ey1 if p == ep else PAGE_BOT_SAFE_PT
        y0_px = int(y_top_pt * sy)
        y1_px = int(y_bot_pt * sy)
        sl = crop_and_trim_slice(w, h, rgb, x0_px, x1_px, y0_px, y1_px)
        if sl is not None:
            slices.append(sl)
    return slices


def process_single_test(tid: str, expected_total: int):
    t0 = time.time()
    work_dir = os.path.join(TMP_ROOT, tid)
    xml_dir = os.path.join(work_dir, 'xml')
    png_dir = os.path.join(work_dir, 'png')
    card_dir = os.path.join(CARDS_OUT_ROOT, tid)
    os.makedirs(xml_dir, exist_ok=True)
    os.makedirs(png_dir, exist_ok=True)
    os.makedirs(card_dir, exist_ok=True)

    pdf = pick_pdf(TEST_TO_PREFIX[tid])
    subprocess.run(
        ['gs', '-q', '-dNOPAUSE', '-dBATCH', '-sDEVICE=txtwrite', '-dTextFormat=0',
         f'-sOutputFile={xml_dir}/p%03d.xml', pdf],
        check=True
    )
    lines, num_pages = parse_xml_lines(xml_dir)
    tasks = parse_tasks_from_lines(lines, expected_total)

    needed_pages = set()
    for t in tasks:
        for p in range(t['condStart'][0], t['condEnd'][0] + 1):
            needed_pages.add(p)
        for p in range(t['expStart'][0], t['expEnd'][0] + 1):
            needed_pages.add(p)
        for p in range(t['ansStart'][0], t['ansEnd'][0] + 1):
            needed_pages.add(p)

    first_p = min(needed_pages) if needed_pages else 1
    last_p = max(needed_pages) if needed_pages else num_pages

    subprocess.run(
        ['gs', '-q', '-dNOPAUSE', '-dBATCH',
         f'-dFirstPage={first_p}', f'-dLastPage={last_p}',
         '-sDEVICE=png16m', f'-r{DPI}',
         f'-sOutputFile={png_dir}/p%03d.png', pdf],
        check=True
    )

    page_cache = {}
    sx = sy = DPI / 72.0
    x0_px = int(CONTENT_X0_PT * sx)
    x1_px = int(CONTENT_X1_PT * sx)
    cw_px = x1_px - x0_px

    for offset, p_num in enumerate(range(first_p, last_p + 1), start=1):
        if p_num not in needed_pages:
            continue
        p_path = os.path.join(png_dir, f'p{offset:03d}.png')
        if not os.path.exists(p_path):
            continue
        w, h, rgb = read_png_rgb(p_path)
        sx = w / 595.92
        sy = h / 842.88
        x0_px = int(CONTENT_X0_PT * sx)
        x1_px = min(w, int(CONTENT_X1_PT * sx))
        cw_px = x1_px - x0_px
        mask_scroll_button(w, h, rgb, sx, sy)
        page_cache[p_num] = (w, h, rgb)

    out_tasks = []
    vis_count = 0
    for t in tasks:
        qn = t['qNum']
        cond_path = os.path.join(card_dir, f'q{qn}_cond.png')
        exp_path = os.path.join(card_dir, f'q{qn}_exp.png')

        cond_slices = extract_region_slices(page_cache, t['condStart'], t['condEnd'], x0_px, x1_px, sy)
        cond_dims = stitch_slices_to_png(cond_path, cw_px, cond_slices, gap_px=12, pad_px=12)

        exp_slices = extract_region_slices(page_cache, t['expStart'], t['expEnd'], x0_px, x1_px, sy)
        exp_dims = stitch_slices_to_png(exp_path, cw_px, exp_slices, gap_px=12, pad_px=12)

        if t['needsVisual']:
            os.makedirs(ANS_CROPS_ROOT, exist_ok=True)
            ans_path = os.path.join(ANS_CROPS_ROOT, f'{tid}_q{qn:02d}.png')
            ans_slices = extract_region_slices(page_cache, t['ansStart'], t['ansEnd'], x0_px, x1_px, sy)
            stitch_slices_to_png(ans_path, cw_px, ans_slices, gap_px=6, pad_px=6)
            vis_count += 1

        out_tasks.append({
            'qNum': qn,
            'kind': t['kind'],
            'matchRows': t['matchRows'],
            'openMax': t['openMax'],
            'topic': t['topic'],
            'parsedAns': t['parsedAns'],
            'ansRaw': t['ansRaw'],
            'needsVisual': t['needsVisual'],
            'condImg': f'/diagrams/cards/{tid}/q{qn}_cond.png' if cond_dims else None,
            'expImg': f'/diagrams/cards/{tid}/q{qn}_exp.png' if exp_dims else None,
            'qPreview': t['qPreview'],
        })

    shutil.rmtree(work_dir, ignore_errors=True)
    return tid, {
        'testId': tid,
        'expected': expected_total,
        'found': len(out_tasks),
        'visCount': vis_count,
        'elapsed': round(time.time() - t0, 1),
        'tasks': out_tasks,
    }


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--only', nargs='*')
    parser.add_argument('--workers', type=int, default=4)
    parser.add_argument('--force', action='store_true')
    args = parser.parse_args()

    non_full = load_non_full_tests()
    targets = {tid: non_full[tid] for tid in args.only if tid in non_full} if args.only else non_full

    existing = {}
    if os.path.exists(EXTRACTED_JSON) and not args.force:
        with open(EXTRACTED_JSON, encoding='utf-8') as f:
            existing = json.load(f)

    todo = [tid for tid in sorted(targets) if args.force or tid not in existing or existing[tid]['found'] != targets[tid]]
    print(f'Targets: {len(targets)}, Already done: {len(targets) - len(todo)}, To process: {len(todo)}', flush=True)

    t_all = time.time()
    with concurrent.futures.ProcessPoolExecutor(max_workers=args.workers) as ex:
        futs = {ex.submit(process_single_test, tid, targets[tid]): tid for tid in todo}
        for fut in concurrent.futures.as_completed(futs):
            res_tid, res = fut.result()
            existing[res_tid] = res
            print(
                f"  [OK] {res_tid:14s} tasks={res['found']}/{res['expected']} "
                f"vis={res['visCount']:2d} time={res['elapsed']:5.1f}s",
                flush=True
            )
            with open(EXTRACTED_JSON, 'w', encoding='utf-8') as f:
                json.dump(existing, f, ensure_ascii=False, indent=2)

    shutil.rmtree(TMP_ROOT, ignore_errors=True)
    print(f'Done in {round(time.time() - t_all, 1)}s. Total tests in manifest: {len(existing)}', flush=True)


if __name__ == '__main__':
    main()
