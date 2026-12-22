#!/usr/bin/env python3
"""Resolves upstream-merge conflicts where this fork only ADDED lines to an upstream file.

    python scripts/resolve-fork-insertions.py FILE [FILE ...]

Run by scripts/update-phonebox.ps1 during a conflicted merge. The fork keeps its features in its own files and touches
upstream's files only with inserted hook lines (docs/EXTRA-WIDGETS.md), never by editing upstream's lines. Git still
reports a conflict when upstream changes a line right next to one of those inserted lines. For each conflicted file
this takes the three versions git has staged (1 = merge base, 2 = ours, 3 = upstream's), and:

- gives up on the file if the fork's side is anything but the base with lines inserted (a changed or removed upstream
  line needs a person);
- otherwise starts from upstream's version and puts each block of the fork's lines back next to the base line it was
  inserted beside: before the line that followed it, or else after the line that came before it, whichever upstream
  kept unchanged. If upstream changed or removed both neighbours, it gives up on the file.

A resolved file is written and staged (git add). Prints one line per file; exits 0 when every file given was resolved,
1 otherwise. Files it cannot resolve are left exactly as git left them.
"""
import difflib
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def stage(n, path):
    r = subprocess.run(['git', '-C', str(ROOT), 'show', f':{n}:{path}'], capture_output=True)
    return r.stdout.decode('utf-8').splitlines(keepends=True) if r.returncode == 0 else None


def kept(base, theirs):
    """Maps each base line index that upstream kept unchanged to its index in upstream's version."""
    out = {}
    for tag, i1, i2, j1, _ in difflib.SequenceMatcher(None, base, theirs, autojunk=False).get_opcodes():
        if tag == 'equal':
            for k in range(i2 - i1): out[i1 + k] = j1 + k
    return out


def resolve(path):
    base, ours, theirs = stage(1, path), stage(2, path), stage(3, path)
    if base is None or ours is None or theirs is None: return 'not a both-modified text conflict'
    inserts = []  # (base position the lines go before, lines)
    for tag, i1, i2, j1, j2 in difflib.SequenceMatcher(None, base, ours, autojunk=False).get_opcodes():
        if tag == 'equal': continue
        if tag != 'insert': return f'the fork changed or removed upstream lines near base line {i1 + 1}'
        inserts.append((i1, ours[j1:j2]))
    if not inserts: return 'the fork has no lines of its own here'
    k = kept(base, theirs)
    placed = []  # (index in theirs to insert before, lines)
    for pos, lines in inserts:
        if pos == len(base) and (not base or len(base) - 1 in k): placed.append((len(theirs), lines))
        elif pos in k: placed.append((k[pos], lines))
        elif pos - 1 in k: placed.append((k[pos - 1] + 1, lines))
        elif pos == 0: placed.append((0, lines))
        else: return f'upstream changed both lines around the fork\'s lines at base line {pos + 1}'
    # a file that ends without a newline: a block put after its last line must not join that line
    result = list(theirs)
    for at, lines in sorted(placed, key=lambda x: x[0], reverse=True):
        if at == len(result) and result and not result[-1].endswith('\n'): result[-1] += '\n'
        result[at:at] = lines
    data = ''.join(result).encode('utf-8')
    if b'<<<<<<<' in data and b'<<<<<<<' not in ''.join(theirs).encode('utf-8'): return 'conflict markers would remain'
    (ROOT / path).write_bytes(data)
    subprocess.run(['git', '-C', str(ROOT), 'add', '--', path], check=True)
    return None


def main(paths):
    ok = True
    for p in paths:
        try: why = resolve(p)
        except Exception as e: why = f'error: {e}'
        if why: ok = False; print(f'{p}: not resolved ({why})')
        else: print(f'{p}: resolved (upstream\'s version with the fork\'s inserted lines put back)')
    return 0 if ok else 1


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
