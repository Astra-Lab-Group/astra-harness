import pathlib

rule_en = """3. **Porting rule**: when the distribution needs something upstream added
   after the anchored tag, port or reimplement it locally **matching
   upstream's eventual external interface**, and at the next sync swap in
   upstream's code when the interfaces align. Verify what the anchored tag
   already contains before porting anything.
"""
rule_zh = """3. **移植规则**：当发行版需要锚定 tag 之后上游才加入的能力时，先在本地移植或重实现，**外部接口与上游将来的形态对齐**；下一次同步时若接口一致，换回上游代码。移植前先核实锚定 tag 里是否已有该能力。
"""

for f, rule in (("docs/design/distribution.md", rule_en), ("docs/design/distribution.zh.md", rule_zh)):
    p = pathlib.Path(f)
    t = p.read_text()
    if "Porting rule" in t or "移植规则" in t:
        print(f, "already has the rule")
        continue
    anchor = [l for l in t.split("\n") if "upstream" in l.lower() and "anchor" in l.lower()][0]
    t = t.replace(anchor, anchor + "\n" + rule.rstrip("\n"), 1)
    p.write_text(t)
    print(f, "rule added")
