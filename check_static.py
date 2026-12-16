#!/usr/bin/env python3
"""정적 검증: JS 문법(esprima) + HTML id 참조 일치 + 내부 링크 파일 존재."""
import os, re, sys, glob
import esprima

ROOT = os.path.dirname(os.path.abspath(__file__))
PAGES = {
    "index.html": [],
    "yearend-tax/index.html": [],
    "year-end-tax/index.html": ["calc-yearend.js"],
    "pay/index.html": ["calc-pay.js"],
    "housing/index.html": ["calc-housing.js"],
    "property-fee/index.html": ["calc-property.js"],
    "ipo/index.html": ["calc-ipo.js"],
    "severance/index.html": ["calc-severance.js"],
    "salary-2027/index.html": ["calc-salary2027.js"],
    "youth-future/index.html": ["calc-youth.js"],
    "marriage-timing/index.html": ["calc-marriage.js"],
    "rider-insurance/index.html": ["calc-rider.js"],
    "december-tax-plan/index.html": ["calc-decemberplan.js"],
    "policy/index.html": [],
}
errors = []

# 1) JS 문법
for js in glob.glob(os.path.join(ROOT, "assets", "*.js")):
    src = open(js, encoding="utf-8").read()
    try:
        esprima.parseScript(src)
        print(f"OK  syntax  {os.path.relpath(js, ROOT)}")
    except Exception as e:
        errors.append(f"syntax {os.path.relpath(js, ROOT)}: {e}")

def ids_of(html):
    return set(re.findall(r'\bid="([^"]+)"', html))

# 2) id 참조
for page, scripts in PAGES.items():
    p = os.path.join(ROOT, page)
    if not os.path.exists(p):
        errors.append(f"missing page {page}")
        continue
    html = open(p, encoding="utf-8").read()
    ids = ids_of(html)
    refs = set()
    srcs = [os.path.join(ROOT, "assets", "common.js")] + [os.path.join(ROOT, "assets", s) for s in scripts]
    for s in srcs:
        if not os.path.exists(s):
            continue
        src = open(s, encoding="utf-8").read()
        refs |= set(re.findall(r"LC\.(?:val|str|checked|set)\('([^']+)'", src))
        refs |= set(re.findall(r"getElementById\('([^']+)'\)", src))
        refs |= set(re.findall(r"bindSeg\('([^']+)'", src))
        refs |= set(re.findall(r"bindCopy\('([^']+)'", src))
    DYNAMIC = {'toast'}
    missing = sorted(r for r in refs if r not in ids and r not in DYNAMIC)
    if missing:
        errors.append(f"{page}: missing ids {missing}")
    else:
        print(f"OK  ids     {page} ({len(refs)} refs)")

# 3) 내부 링크
for page in PAGES:
    p = os.path.join(ROOT, page)
    html = open(p, encoding="utf-8").read()
    base = os.path.dirname(p)
    for href in re.findall(r'(?:href|src)="([^"]+)"', html):
        if href.startswith(("http", "#", "data:", "mailto:")):
            continue
        href = href.split("?")[0]
        target = os.path.normpath(os.path.join(base, href))
        if href.endswith("/"):
            target = os.path.normpath(os.path.join(base, href, "index.html"))
        if not os.path.exists(target):
            errors.append(f"{page}: broken link {href} -> {os.path.relpath(target, ROOT)}")
print("---")
if errors:
    print("ERRORS:")
    for e in errors:
        print(" -", e)
    sys.exit(1)
print("all static checks passed")
