#!/usr/bin/env python3
"""Write the sb4_* translations (sb4_i18n.py) into js/i18n/<lang>-scoreboard.js as one marked block (idempotent)."""
import json, re, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from sb4_i18n import K, T
I18N = Path(__file__).resolve().parent.parent.parent / "js" / "i18n"
for lang, vals in T.items():
    f = I18N / f"{lang}-scoreboard.js"
    s = f.read_text(encoding="utf-8")
    s = re.sub(r"\n/\* sb4 \*/.*?/\* end sb4 \*/\n?", "\n", s, flags=re.S).rstrip("\n") + "\n"
    body = ",\n".join(f" {json.dumps(k)}: {json.dumps(v, ensure_ascii=False)}" for k, v in zip(K, vals))
    s += f"/* sb4 */\nObject.assign(WT.L.ui, {{\n{body}\n}});\n/* end sb4 */\n"
    f.write_text(s, encoding="utf-8")
    print(lang, len(vals))
