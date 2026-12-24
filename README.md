# eucli-box System Plugins

`eucli-box` 官方系统插件独立源码与发行资产仓库。

## 职责边界

- **源码与 Release 资产**：本仓库维护全部官方系统插件的独立 Go 源码、版本变更日志与 GitHub Releases 压缩包资产（tag 格式 `<id>/v<version>`）。
- **统一发布索引**：全部版本目录与下载地址索引统一维护在独立纯索引仓库 [eucli-projects/eucli-box-series-release](https://github.com/eucli-projects/eucli-box-series-release) 的 `release-catalog/index.json` 中，本仓库不再保存 `release-catalog/`。
- **统一发布引擎**：默认通过 `.github/workflows/release.yml` 触发云端发布，底层复用 `eucli-projects/eucli-box-release-workflows/.github/workflows/release-box-artifact.yml@main` 完成测试、只读源码构包、本仓 Release 上传与索引仓原子更新。

## 目录结构

详见 [系统插件清单](system-plugins/README.md)：

```text
eucli-box-system-plugins/
├── .github/
│   └── workflows/
│       └── release.yml           # 系统插件云端发布工作流入口
├── system-plugins/
│   ├── system-info-plugin/       # 系统与平台信息占位符插件
│   ├── time-plugin/              # 当前时间占位符插件
│   └── weather-plugin/           # 和风天气占位符插件
├── eucli-run.json                # 仓库动作清单
├── go.mod
└── README.md
```

## 本地验证

```powershell
# 运行全部系统插件单元测试
go test -count=1 ./system-plugins/...
```

## 正式发布

### 默认方式（云端发布）

通过 GitHub Actions 手动触发 `.github/workflows/release.yml`：

```powershell
# 预演远端发布与统一索引更新（不修改 GitHub）
gh workflow run release.yml -f artifact_id=<plugin-id> -f dry_run=true

# 正式发布至本仓 GitHub Releases 并原子更新统一索引
gh workflow run release.yml -f artifact_id=<plugin-id>
```

工作流底层调用 `eucli-projects/eucli-box-release-workflows/.github/workflows/release-box-artifact.yml@main`，成品发布至本仓 GitHub Releases 并原子更新 [eucli-projects/eucli-box-series-release](https://github.com/eucli-projects/eucli-box-series-release) 的 `release-catalog/index.json`（组织公开仓自动继承 `INDEX_REPO_TOKEN`）。

### 可选方式（本地发布）

仅在明确要求本地执行时，使用同一套零依赖域发布引擎 `eucli-projects/eucli-box-release-workflows`（配合 Layer-1 核心仓 `eucli-projects/release-workflows`）：

```powershell
node <eucli-box-release-workflows>/bin/box-release.mjs --core <release-workflows> --repo . --kind plugin --id <plugin-id> --dry-run
```
