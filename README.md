# eucli-box System Plugins

`eucli-box` 官方系统插件独立源码与发行资产仓库。

## 职责边界

- **源码与 Release 资产**：本仓库维护全部官方系统插件的独立 Go 源码、版本变更日志与 GitHub Releases 压缩包资产（tag 格式 `<id>/v<version>`）。
- **统一发布索引**：全部版本目录与下载地址索引统一维护在独立纯索引仓库 [eucli-projects/eucli-box-series-release](https://github.com/eucli-projects/eucli-box-series-release) 的 `release-catalog/index.json` 中，本仓库不再保存 `release-catalog/`。
- **发布事务引擎**：发布脚本 `.dev-tools/release-plugin.mjs` 只负责只读源码构建、离线校验与临时目录封包，远端 Release 上传与索引仓原子更新完全委托无状态 `eucli-release publish`。

## 目录结构

```text
eucli-box-system-plugins/
├── .dev-tools/
│   └── release-plugin.mjs        # 插件构建、离线校验、本地货架导出与发布入口
├── system-plugins/
│   ├── system-info-plugin/       # 系统与平台信息占位符插件
│   ├── time-plugin/              # 当前时间占位符插件
│   └── weather-plugin/           # 和风天气占位符插件
├── eucli-run.json                # 仓库动作清单
├── go.mod
└── README.md
```

## 常用命令

```powershell
# 运行全部系统插件单元测试
go test ./system-plugins/...

# 离线构建并校验单个系统插件成品包（零仓库污染）
node .dev-tools/release-plugin.mjs --id time-plugin --offline-only

# 导出到本地货架目录（<shelf>/<id>/<version>/）
node .dev-tools/release-plugin.mjs --id time-plugin --local-shelf <shelf-dir>

# 预演远端发布与统一索引更新（不修改 GitHub）
node .dev-tools/release-plugin.mjs --id time-plugin --dry-run

# 正式发布到本仓 Release 并原子更新 eucli-box-series-release 索引
node .dev-tools/release-plugin.mjs --id time-plugin
```
