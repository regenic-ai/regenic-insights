# Changelog

## Unreleased

- 应用名称改为仪表盘。侧栏名称由本包的页面声明给出，内核不写这个名字。
- 重建中断后，本地库只剩半张表时仍能打开，不再因为表已经存在而退出。

## 0.1.1

- 重建数据时仍显示看板标签和筛选，不再先白屏再出现两个空胶囊。

## 0.1.0

- 观测统计作为应用插件发布。插件 ID 是 `@regenicapi/regenic-insights`，旧 ID `bioby.insights` 仍可用来迁移已有数据目录。
- 侧栏页面、链路摘要和变更订阅与原来的 `regenic-extension.json` 一致。
