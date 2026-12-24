# eucli-box System Plugins

`eucli-box` 官方系统插件独立源码与发行资产仓库。

## 职责边界

- **源码与 Release 资产**：本仓库维护全部官方系统插件的独立 Go 源码、版本变更日志与 GitHub Releases 压缩包资产（tag 格式 `<id>/v<version>`）。
- **统一发布索引**：全部版本目录与下载地址索引统一维护在独立纯索引仓库 [eucli-projects/eucli-box-series-release](https://github.com/eucli-projects/eucli-box-series-release) 的 `release-catalog/index.json` 中，本仓库不再保存 `release-catalog/`。
- **统一发布引擎**：默认通过 `.github/workflows/release.yml` 触发云端发布，底层复用 `eucli-projects/eucli-box-release-workflows/.github/workflows/release-box-artifact.yml@main` 完成测试、只读源码构包、本仓 Release 上传与索引仓原子更新。

## 场景速查

- **改动快速验证**：运行 `eucli-run run eucli-box-system-plugins verify-fast`（依次执行 `vet`、`test` 与 `doc-check`；也可单独运行 `doc-check` 执行 `edm check --strict .`，对应云端 `.github/workflows/doc-check.yml` 门禁）；涉及并发逻辑时另跑 `eucli-run run eucli-box-system-plugins test-race`。云端 `.github/workflows/ci.yml` 在 Linux / Windows 双平台自动执行 `go vet`、`go test -count=1 -race` 与 `go build`。
- **排查或新增单个插件**：每个系统插件彻底自包含（零共享底座），先查 [系统插件区](system-plugins/README.md) 与对应插件说明，定向单测跑 `go test -count=1 ./system-plugins/<plugin-id>/...`。
- **发布单个插件**：默认触发 `.github/workflows/release.yml`（预演加 `-f dry_run=true`），自动完成单测、构包、Release 上传与统一索引更新。

## 完整总目录

### 一、官方系统插件（[系统插件区](system-plugins/README.md)）

| 插件 | 干嘛的 | 什么时候翻阅 |
| --- | --- | --- |
| [system-info-plugin](system-plugins/system-info-plugin/README.md) | 非长驻系统与平台运行信息占位符插件（`system_info`） | 修改系统信息采集项、隐私开关或配置说明时 |
| [time-plugin](system-plugins/time-plugin/README.md) | 非长驻当前时间文本占位符插件（`time`） | 修改时间格式、时区选项或排查取值失败时 |
| [weather-plugin](system-plugins/weather-plugin/README.md) | 常驻和风天气占位符插件（`weather_detail` / `weather_Brief`，30 分钟缓存刷新） | 修改和风天气接口、预报展示或缓存刷新行为时 |

## 本地验证

```powershell
# 快速验证（依次执行 vet、test 与 doc-check）
eucli-run run eucli-box-system-plugins verify-fast

# 仅运行全部系统插件单元测试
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

<!-- edm-dep: eucli-run.json @ ca46a4086a09 -->
