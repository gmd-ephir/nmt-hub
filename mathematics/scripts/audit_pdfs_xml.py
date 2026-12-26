#!/usr/bin/env python3
"""
Step 1: Extract Ghostscript TextFormat=0 XML for all 46 non-full PDFs
and audit every task's boundaries, kind, topic, and answer text.
"""

import concurrent.futures
import glob
import html
import json
import os
import re
import subprocess
import xml.etree.ElementTree as ET

# Map testId -> pdf prefix (same as extract_official_images.py)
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

def norm_ans_letter(ch: str) -> str:
    ch = ch.strip().upper()
    ch = LATIN_TO_CYR_ANS.get(ch, ch)
    return ch

def pick_pdf(prefix: str) -> str:
    matches = glob.glob(f'public/assets/aistudio/{prefix}*.pdf')
    matches.sort(key=lambda p: (os.path.getmtime(p), os.path.getsize(p)), reverse=True)
    return matches[0]

def load_non_full_tests() -> dict[str, int]:
    tests = {}
    for p in sorted(glob.glob('src/data/archive/y*.json')):
        with open(p, encoding='utf-8') as f:
            arr = json.load(f)
        for t in arr:
            tid = t['testId']
            if tid not in tests:
                tests[tid] = {'total': 0, 'full': 0}
            tests[tid]['total'] += 1
            if t.get('full'):
                tests[tid]['full'] += 1
    return {tid: v['total'] for tid, v in tests.items() if v['full'] < v['total']}

def extract_xml(tid: str):
    out_dir = f'.tmp_pdf_xml/{tid}'
    if os.path.exists(out_dir) and glob.glob(f'{out_dir}/p*.xml'):
        return tid, len(glob.glob(f'{out_dir}/p*.xml'))
    os.makedirs(out_dir, exist_ok=True)
    pdf = pick_pdf(TEST_TO_PREFIX[tid])
    subprocess.run(
        ['gs', '-q', '-dNOPAUSE', '-dBATCH', '-sDEVICE=txtwrite', '-dTextFormat=0',
         f'-sOutputFile={out_dir}/p%03d.xml', pdf],
        check=True
    )
    return tid, len(glob.glob(f'{out_dir}/p*.xml'))

def parse_xml_lines(xml_dir: str):
    """Return list of lines: (page_idx_1, y_top, y_bot, x0, x1, text)"""
    pages = sorted(glob.glob(f'{xml_dir}/p*.xml'))
    all_lines = []
    for p_idx, p_path in enumerate(pages, start=1):
        with open(p_path, encoding='utf-8', errors='replace') as f:
            raw = f.read()
        # Extract spans and chars
        # Sometimes gs xml has control chars; strip invalid XML 1.0 chars
        raw_clean = re.sub(r'[\x00-\x08\x0b\x0c\x0e-\x1f]', '', raw)
        try:
            root = ET.fromstring(raw_clean)
        except ET.ParseError:
            # Fallback regex parse per span
            spans = []
            for m in re.finditer(r'<span\s+bbox="([^"]+)"[^>]*>(.*?)</span>', raw_clean, re.S):
                bbox = [float(v) for v in m.group(1).split()]
                chars = ''.join(html.unescape(cm.group(1)) for cm in re.finditer(r'<char[^>]*\sc="([^"]*)"', m.group(2)))
                spans.append((bbox[1], bbox[3], bbox[0], bbox[2], chars))
        else:
            spans = []
            for sp in root.findall('.//span'):
                bbox = [float(v) for v in sp.attrib['bbox'].split()]
                chars = ''.join(ch.attrib.get('c', '') for ch in sp.findall('char'))
                if chars:
                    spans.append((bbox[1], bbox[3], bbox[0], bbox[2], chars))

        # Group spans on same y line (within 3.5 pt)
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
    return all_lines

def audit_test(tid: str, expected_total: int):
    lines = parse_xml_lines(f'.tmp_pdf_xml/{tid}')
    # Find all task headers: "Завдання {q} з {N}" (usually right-aligned x0 > 350)
    q_starts = []
    seen_q = set()
    for idx, ln in enumerate(lines):
        m = re.match(r'^Завдання\s+(\d+)\s+з\s+(\d+)$', ln['text'])
        if m:
            qn = int(m.group(1))
            tot = int(m.group(2))
            if qn not in seen_q:
                seen_q.add(qn)
                q_starts.append((qn, tot, idx, ln['p'], ln['y0']))

    # Fallback check if line had extra words with Завдання X з Y
    if len(q_starts) != expected_total:
        for idx, ln in enumerate(lines):
            m = re.search(r'Завдання\s+(\d+)\s+з\s+(\d+)', ln['text'])
            if m and ln['x0'] > 300:
                qn = int(m.group(1))
                tot = int(m.group(2))
                if qn not in seen_q:
                    seen_q.add(qn)
                    q_starts.append((qn, tot, idx, ln['p'], ln['y0']))
        q_starts.sort(key=lambda x: x[2])

    tasks = []
    for ti, (qn, tot, start_idx, sp, sy) in enumerate(q_starts):
        end_idx = q_starts[ti + 1][2] if ti + 1 < len(q_starts) else len(lines)
        block = lines[start_idx:end_idx]

        # Cut footer on last task if "Новини" / "© 2007" appears
        if ti + 1 == len(q_starts):
            for bi, bl in enumerate(block):
                if bl['text'] == 'Новини' or '© 2007' in bl['text'] or 'Усі завдання ЗНО' in bl['text']:
                    block = block[:bi]
                    break

        # Locate prompt end marker (answer input block)
        prompt_end_idx = None
        kind = None
        for bi, bl in enumerate(block):
            txt = bl['text']
            if 'Позначте відповіді' in txt:
                prompt_end_idx = bi
                # Check if match or choice: look for row headers 1,2,3 or "1–3" / "1–4" or "1 - 3" above
                above_txt = ' '.join(b['text'] for b in block[:bi])
                if re.search(r'\(1[–—-]4\)', above_txt) or re.search(r'\(1[–—-]3\)', above_txt):
                    kind = 'match'
                else:
                    # Also check the grid below "Позначте відповіді:" (lines with 1,2,3,4 on left)
                    below_slice = block[bi:bi+8]
                    row_nums = [b['text'] for b in below_slice if b['text'] in ('1', '2', '3', '4')]
                    if len(row_nums) >= 3:
                        kind = 'match'
                    else:
                        kind = 'choice'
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

        # Determine match rows count (3 or 4)
        match_rows = None
        if kind == 'match' and prompt_end_idx is not None:
            above_txt = ' '.join(b['text'] for b in block[:prompt_end_idx])
            if re.search(r'\(1[–—-]4\)', above_txt):
                match_rows = 4
            elif re.search(r'\(1[–—-]3\)', above_txt):
                match_rows = 3
            else:
                below_slice = block[prompt_end_idx:prompt_end_idx+12]
                row_nums = [b['text'] for b in below_slice if re.fullmatch(r'[1-4]', b['text']) and b['x0'] < 100]
                match_rows = 4 if '4' in row_nums else 3

        # Locate explanation start & end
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
            if t.startswith('ТЕМА:') or 'ТЕМА:' in t:
                if tema_idx is None:
                    tema_idx = bi
                topic = t.split('ТЕМА:', 1)[-1].strip()
            if t.startswith('Відповідь:'):
                ans_idx = bi
            if re.search(r'Тест\s+\d+\.\s*Запитання:\s*\d+', t):
                qid_idx = bi
        if exp_start_idx is None and tema_idx is not None:
            exp_start_idx = tema_idx

        # Extract answer text around ans_idx
        ans_raw = ''
        if ans_idx is not None:
            # Take lines from ans_idx up to qid_idx (or +3 lines)
            stop = qid_idx if (qid_idx is not None and qid_idx > ans_idx) else min(len(block), ans_idx + 5)
            ans_raw = ' | '.join(b['text'] for b in block[ans_idx:stop])

        # Parse choice / match / numeric answer if plain text
        parsed_ans = None
        needs_visual = False
        if kind == 'choice':
            m = re.search(r'Відповідь:\s*([A-ZА-ЯІЇЄ])\b', ans_raw)
            if m:
                ch = norm_ans_letter(m.group(1))
                if ch in ('А', 'Б', 'В', 'Г', 'Д'):
                    parsed_ans = ch
                else:
                    needs_visual = True
            else:
                needs_visual = True
        elif kind == 'match':
            # Expect pairs like "1 – Д, 2 – Б, 3 – А" or "1Д, 2Б, 3А"
            pairs = re.findall(r'([1-4])\s*[–—\-]?\s*([A-ZА-ЯІЇЄ])', ans_raw.replace('Відповідь:', ''))
            ans_map = {}
            for rn, lt in pairs:
                ch = norm_ans_letter(lt)
                if ch in ('А', 'Б', 'В', 'Г', 'Д'):
                    ans_map[int(rn)] = ch
            if match_rows and len(ans_map) == match_rows and all(k in ans_map for k in range(1, match_rows + 1)):
                parsed_ans = [ans_map[k] for k in range(1, match_rows + 1)]
            else:
                needs_visual = True
        elif kind == 'numeric':
            after = ans_raw.replace('Відповідь:', '').split('|')[0].strip().rstrip('.')
            # Clean spaces around minus/comma
            after_clean = re.sub(r'\s+', '', after).replace('−', '-')
            if re.fullmatch(r'-?\d+(?:[.,]\d+)?', after_clean):
                parsed_ans = after_clean.replace('.', ',')
            else:
                needs_visual = True
        elif kind == 'multi_numeric':
            # Almost always needs visual verification because numbers may be Bezier vectors
            needs_visual = True
        elif kind == 'open':
            needs_visual = True

        # Max score for open tasks
        open_max = None
        if kind == 'open' and prompt_end_idx is not None:
            open_txt = ' '.join(b['text'] for b in block[prompt_end_idx:prompt_end_idx+6])
            mm = re.search(r'Максимальна кількість балів за це завдання:\s*(\d+)', open_txt)
            if mm:
                open_max = int(mm.group(1))

        # Question text summary (between header & prompt_end)
        q_lines = [b['text'] for b in block[1:prompt_end_idx]] if prompt_end_idx else []
        tasks.append({
            'qNum': qn,
            'kind': kind,
            'matchRows': match_rows,
            'openMax': open_max,
            'topic': topic,
            'start': {'p': block[0]['p'], 'y0': block[0]['y0']},
            'promptEnd': {'p': block[prompt_end_idx]['p'], 'y0': block[prompt_end_idx]['y0']} if prompt_end_idx is not None else None,
            'expStart': {'p': block[exp_start_idx]['p'], 'y0': block[exp_start_idx]['y0']} if exp_start_idx is not None else None,
            'ansPos': {'p': block[ans_idx]['p'], 'y0': block[ans_idx]['y0'], 'y1': block[ans_idx]['y1']} if ans_idx is not None else None,
            'expEnd': {'p': block[qid_idx]['p'], 'y0': block[qid_idx]['y0'], 'y1': block[qid_idx]['y1']} if qid_idx is not None else {'p': block[-1]['p'], 'y0': block[-1]['y1'], 'y1': block[-1]['y1']},
            'ansRaw': ans_raw,
            'parsedAns': parsed_ans,
            'needsVisual': needs_visual,
            'qPreview': ' '.join(q_lines)[:180],
        })

    return {
        'testId': tid,
        'expected': expected_total,
        'found': len(tasks),
        'tasks': tasks,
    }

def main():
    non_full = load_non_full_tests()
    print(f'Auditing {len(non_full)} non-full PDFs...')
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as ex:
        for tid, pages in ex.map(extract_xml, sorted(non_full)):
            pass
    print('XML extraction complete. Parsing all tasks...')

    audit = {}
    problems = []
    kind_counts = {}
    visual_needed = 0
    for tid in sorted(non_full):
        res = audit_test(tid, non_full[tid])
        audit[tid] = res
        if res['found'] != res['expected']:
            problems.append(f"{tid}: expected {res['expected']}, found {res['found']}")
        for t in res['tasks']:
            k = t['kind'] or 'NONE'
            kind_counts[k] = kind_counts.get(k, 0) + 1
            if t['needsVisual']:
                visual_needed += 1
            if t['kind'] is None or t['promptEnd'] is None or t['expStart'] is None:
                problems.append(f"{tid}#{t['qNum']}: missing marker kind={t['kind']} promptEnd={t['promptEnd']} expStart={t['expStart']}")

    os.makedirs('.tmp_pdf_xml', exist_ok=True)
    with open('.tmp_pdf_xml/audit.json', 'w', encoding='utf-8') as f:
        json.dump(audit, f, ensure_ascii=False, indent=2)

    print('Kind counts:', kind_counts)
    print('Visual answer verification needed for:', visual_needed, 'tasks')
    print('Problems count:', len(problems))
    for p in problems[:40]:
        print('  !', p)

if __name__ == '__main__':
    main()
