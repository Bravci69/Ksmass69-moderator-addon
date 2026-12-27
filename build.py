#!/usr/bin/env python3
"""Zo spoločného priečinka src/ pripraví zip pre každý prehliadač a uloží ho na stránku v docs/: python3 build.py"""
import json
import shutil
from pathlib import Path

ROOT = Path(__file__).parent
SRC, DIST, SITE = ROOT / "src", ROOT / "dist", ROOT / "docs"

# Čím sa manifest v jednotlivých prehliadačoch líši. Verzie sú najstaršie, ktoré doplnok zvládne.
BROWSERS = {
    "chrome": {"minimum_chrome_version": "123"},
    "edge": {"minimum_chrome_version": "123"},  # Edge má rovnaké číslo verzie ako Chromium
    "opera": {"minimum_chrome_version": "123"},  # Opera 109 a novšia
    "firefox": {
        "browser_specific_settings": {
            "gecko": {
                "id": "ovladanie-streamu@ksmass69",
                "strict_min_version": "142.0",
                "data_collection_permissions": {"required": ["none"]},
            }
        }
    },
    "safari": {"browser_specific_settings": {"safari": {"strict_min_version": "18.0"}}},
}

shutil.rmtree(DIST, ignore_errors=True)
manifest = json.loads((SRC / "manifest.json").read_text(encoding="utf-8"))

for browser, extra in BROWSERS.items():
    folder = DIST / f"ksmass69-{browser}"
    shutil.copytree(SRC, folder)
    (folder / "manifest.json").write_text(
        json.dumps(manifest | extra, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    print(shutil.make_archive(str(SITE / folder.name), "zip", folder))
