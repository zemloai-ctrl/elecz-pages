"""Offline Core #43 renderer fixtures; no imports of Core app, network or DB."""
import ast
import json
import hashlib
import sys
from datetime import datetime, timezone
from decimal import Decimal
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'tests/fixtures/core-contracts'
source = Path(sys.argv[1]).read_text(encoding='utf-8')
assert hashlib.sha256(source.encode()).hexdigest() == '44541e3826f89c538fe411acca6ad07bb1528737383e433d31149b35add23eef', 'Use the pinned Core #43 module'
tree = ast.parse(source)
functions = [n for n in tree.body if isinstance(n, ast.FunctionDef)
             and n.name in ('_get', '_decimal', '_project', 'render_se_contract_response')]
namespace = {'Decimal': Decimal, 'DISCLAIMER': next(ast.literal_eval(n.value) for n in tree.body
              if isinstance(n, ast.Assign) and any(isinstance(t, ast.Name) and t.id == 'DISCLAIMER' for t in n.targets))}
class FrozenDatetime:
    @staticmethod
    def now(_):
        return datetime(2026, 12, 8, 10, tzinfo=timezone.utc)
namespace.update(datetime=FrozenDatetime, timezone=timezone)
exec(compile(ast.Module(body=functions, type_ignores=[]), '<pinned Core #43 renderer>', 'exec'), namespace)
for zone in ('SE1', 'SE2', 'SE3', 'SE4'):
    for level in (2000, 6000, 20000):
        groups = {}
        for label, months in [('Fast pris 1 år', 12), ('Fast pris 3 år', 36), ('Månadspris', None)]:
            groups[label] = [namespace['_project']({
                'supplier': 'Public fixture supplier ' + str(rank),
                'name': f'{label} example {rank}', 'price_ore': Decimal('99.25') + rank,
                'duration_months': months,
            }, None, zone=zone, dataset_kwh=level) for rank in (1, 2, 3)]
        result = namespace['render_se_contract_response'](zone, level, level, '2026-12-07', groups,
            'EI comparison prices are informational; no switching recommendation.', available=True, surface='rest')
        # _se_contract_response adds only consumption provenance and the existing spot display.
        result['assumptions'].update(is_personalized=False, consumption_source='user_provided')
        result['spot_price'] = {'value': 114.77, 'unit': 'ore/kWh', 'currency': 'SEK'}
        (OUT / f'{zone}-{level}.json').write_text(json.dumps(result, ensure_ascii=False, indent=2)+'\n', encoding='utf-8')
print('12 fixtures built with pinned Core #43 projection, synthetic inputs only')

