# regenic-insights

仪表盘。本仓库是一个 [Regenic 扩展](https://github.com/regenic-ai/regenic/blob/main/docs/zh/EXTENSION.md)：桌面端按协议拉起本进程，本进程从变更流写入自己的分析库，侧栏名称用本包声明的「仪表盘」，并在链路页给出运行摘要。指标口径和页面结构见 [DESIGN.md](DESIGN.md)。

插件 ID 是 `@regenicapi/regenic-insights`，版本写在 `package.json`，类型是 `app`。旧 ID `bioby.insights` 记在 `legacyIds` 里。`regenic-extension.json` 仍保留，当前桌面端还是靠它启动。

## 安装

在桌面端「插件 → 应用市场」里搜「仪表盘」安装即可，装好后侧栏出现「仪表盘」，不用重启。开发时也可以在插件页点「从目录安装」，选本仓库目录，按链接方式安装。

## 用环境变量关联（旧方式）

同时用环境变量和插件安装时，以环境变量指向的目录为准，插件页那一份会标成重复。

根目录的 `regenic-extension.json` 是扩展声明，`id` 为 `bioby.insights`。桌面端启动时扫描环境变量 `REGENIC_EXTENSION_DIR` 的**直接子目录**，读到这份声明就把该目录当作扩展。把变量指到本仓库的上一级。同一父目录里没有 `regenic-extension.json` 的其他目录会被跳过。

本仓库在 `~/workspace/regenic-insights` 时：

```bash
export REGENIC_EXTENSION_DIR="$HOME/workspace"
```

变量要进桌面端进程。在 regenic 仓库里、同一个终端中启动桌面端：

```bash
cd /path/to/regenic
pnpm dev:desktop
```

内核就绪后，桌面端分配本机端口和数据目录，向内核登记变更流凭据，再在本目录执行声明里的 `node src/main.mjs`。端口、凭据和数据目录由桌面端传入，不用自己设置。`GET /health` 返回 200 后，侧栏出现「仪表盘」。设置页的扩展列表里显示「仪表盘」；声明不完整、协议主版本不是 1，或进程起不来时，原因写在这一项上。

这条关联在桌面端连接本机 sidecar、且内核使用 SQLite 时生效。连远端内核，或本机内核使用 PostgreSQL 时，桌面端不启动扩展。

若曾在设置里移除过，桌面端把 `bioby.insights` 记在数据目录的 `extensions/removed.json` 里，之后扫描到也不再加载。从该文件删掉这个 id，再重启桌面端即可重新关联。默认数据目录是 `~/.regenic`。

## 开发

本包没有第三方依赖。单独跑测试：

```bash
npm test
```
