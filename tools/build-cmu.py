# Builds assets/cmu.bin (gzip) from the CMU Pronouncing Dictionary (BSD-style licence, see assets/cmudict-LICENSE.txt).
# Usage: python3 tools/build-cmu.py path/to/cmudict.dict
# Output lines: "word PH PH PH" using the first pronunciation of each word; comments stripped.
import gzip, re, sys
src = sys.argv[1]; seen = set(); out = []
for line in open(src, encoding='utf-8', errors='ignore'):
    line = line.split('#')[0].strip()
    if not line: continue
    w, *ph = line.split()
    base = re.sub(r'\(\d+\)$', '', w)
    if base in seen or not re.fullmatch(r"[a-z][a-z'.-]*", base): continue
    seen.add(base); out.append(base + ' ' + ' '.join(ph))
data = '\n'.join(out).encode()
open('assets/cmu.bin', 'wb').write(gzip.compress(data, 9))
print(len(out), 'words,', len(data), 'bytes raw,', len(gzip.compress(data, 9)), 'bytes gzipped')
