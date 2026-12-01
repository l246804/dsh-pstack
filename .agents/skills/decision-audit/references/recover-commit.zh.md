# 恢复被改写的提交

`Implemented-by: commit:SHA` 不在 `<default-branch>` 中、但其对象仍可用时，先恢复 patch 标识，再报告提交丢失：

```bash
git show --diff-merges=first-parent <dead-sha> | git patch-id --stable
```

在记录的日期与范围内搜索可能的替代提交：

```bash
git log --since=<Date> --format=%H <default-branch> -- |
  while read -r sha; do git show --diff-merges=first-parent "$sha" | git patch-id --stable | awk -v sha="$sha" '{print $1, sha}'; done |
  grep -F "<patch-id>"
```

收集[实现路径](../../decision-write/references/land.zh.md#实现路径)，比较 patch 标识前先用共享 `Scope` 匹配器筛选每个候选。两边的合并提交都使用第一父提交差异。patch ID 必须非空，空结果不算命中。命中可支持建议改用替代 SHA；未命中则留给人判断替代项。使用 squash 合并的仓库优先采用 PR 锚点。
