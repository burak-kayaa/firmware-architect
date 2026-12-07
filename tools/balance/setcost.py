# Tuning helper: rewrite `cost:` of catalogue entries / research nodes by id.
#   python3 tools/balance/setcost.py upgrades id='{ table: [1, 2] }' ...
#   python3 tools/balance/setcost.py research id=1e9 ...
import re, sys
kind = sys.argv[1]
path = {'upgrades': 'src/core/content/upgrades.ts', 'research': 'src/core/content/research.ts'}[kind]
s = open(path, encoding='utf-8').read()
for arg in sys.argv[2:]:
    ident, val = arg.split('=', 1)
    if kind == 'upgrades':
        start = s.index(f"id: '{ident}',")
        m = re.compile(r"cost: (\{ (?:table: \[[^\]]*\]|base: [^}]*) \})").search(s, start)
    else:
        start = s.index(f"{{ id: '{ident}',")
        m = re.compile(r"cost: ([0-9.e]+),").search(s, start)
    if not m or m.start() - start > 900:
        sys.exit(f'cost not found for {ident}')
    s = s[:m.start(1)] + val + s[m.end(1):]
open(path, 'w', encoding='utf-8').write(s)
print(f'{kind}: {len(sys.argv) - 2} costs updated')
