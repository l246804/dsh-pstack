---
name: setup-project-docs
description: 建立项目架构文档与领域文档指引，并把随包的 domain-modeling 技能复制进项目。
disable-model-invocation: true
---

# 建立项目文档

## 探查仓库

阅读根目录的 `AGENTS.md`、已有架构文档和 `docs/agents/domain.md`。查找 `GLOSSARY.md`、`GLOSSARY-MAP.md`，以及根目录和各上下文的 `docs/adr/`。

从实际入口追踪跨模块调用，用观察到的职责和依赖补齐现有架构文档，或起草 `docs/architecture.md`。重点说明各模块负责什么、依赖谁。依赖关系或数据流用图更清楚时再画图。

## 确认布局

简述仓库已有的内容。默认在根目录使用一份术语表和一个 ADR 目录。如果工作区配置或独立开发的包表明可能存在多个领域上下文，展示拆分后的布局，让用户选择。已有术语索引时，沿用它标明的上下文。

起草架构文档、`docs/agents/domain.md` 和根指引中的入口。根据确定的布局和实际路径调整[领域文档指引模板](domain.zh.md)。将草稿一起展示，供用户确认或修改。

## 写入

在根目录的 `AGENTS.md` 中创建或更新项目文档小节，每个主题留一句入口即可，例如：

```md
- 修改模块边界前查阅[架构文档](docs/architecture.md)。
- 任务开始时，按[领域文档指引](docs/agents/domain.md)查阅相关术语和决定，在收尾时判断本次取舍是否需要记录。
```

写入确认过的文档，核对根指引的链接。术语词条和 ADR 留到项目工作中术语定名或决策定案时再写。向用户指出维护架构文档和领域文档指引的位置。

## 同步 `domain-modeling` 技能

把随包的 `domain-modeling` 技能装进项目，供未安装 pstack 插件的成员加载。在包含本技能的 pstack 技能树中定位随包副本。

每次运行都用随包副本替换项目的 `domain-modeling` 技能，让插件更新同步到项目：项目已有副本时整目录替换，没有时安装到 `.agents/skills/domain-modeling/`。其他项目技能保持不动。核对项目副本与随包技能一致，并报告安装位置。
