# eucli-box System Plugins

`eucli-box` 官方系统插件独立源码与发行资产仓库。

## 职责边界

- **源码与 Release 资产**：本仓库维护全部官方系统插件的独立 Go 源码、版本变更日志与 GitHub Releases 压缩包资产（tag 格式 `<id>/v<version>`）。
- **统一发布索引**：全部版本目录与下载地址索引统一维护在独立纯索引仓库 [eucli-projects/eucli-box-series-release](https://github.com/eucli-projects/eucli-box-series-release) 的 `release-catalog/index.json` 中，本仓库不再保存 `release-catalog/`。
- **统一发布引擎**：默认通过 `.github/workflows/release.yml` 触发云端发布，底层复用 `eucli-projects/eucli-box-release-workflows/.github/workflows/release-box-artifact.yml@main` 完成测试、只读源码构包、本仓 Release 上传与索引仓原子更新。

## 场景速查

- **改动快速验证**：运行 `eucli-run run eucli-box-system-plugins verify-fast`（或直接 `go -C .dev-tools run ./cmd/run-actions --root .. verify-fast`，依次执行静态门禁、元自检、系统插件单测与底座自测）；离线全量验收运行 `verify-all-local`（`verify-all` 默认经 `ci-route` 路由至云端 CI 并在结束后自动归档当次日志，可随时运行 `ci-logs-sync` 增量同步最近 100 次云端测试与发版日志复盘）；涉及并发逻辑时另跑 `eucli-run run eucli-box-system-plugins test-race`。云端 `.github/workflows/ci.yml` 在 Linux / Windows 双平台自动执行全量 `verify-all-local`、`go test -count=1 -race` 与 `go build`。
- **排查或新增单个插件**：每个系统插件彻底自包含（零共享底座），先查 [系统插件区](system-plugins/README.md) 与对应插件说明，定向单测跑 `go test -count=1 ./system-plugins/<plugin-id>/...`。
- **发布单个插件**：默认触发 `.github/workflows/release.yml`（预演加 `-f dry_run=true`），自动完成单测、构包、Release 上传与统一索引更新。

## 完整总目录

### 一、官方系统插件（[系统插件区](system-plugins/README.md)）

| 插件 | 干嘛的 | 什么时候翻阅 |
| --- | --- | --- |
| [system-info-plugin](system-plugins/system-info-plugin/README.md) | 非长驻系统与平台运行信息占位符插件（`system_info`） | 修改系统信息采集项、隐私开关或配置说明时 |
| [time-plugin](system-plugins/time-plugin/README.md) | 非长驻当前时间文本占位符插件（`time`） | 修改时间格式、时区选项或排查取值失败时 |
| [weather-plugin](system-plugins/weather-plugin/README.md) | 常驻和风天气占位符插件（`weather_detail` / `weather_Brief`，30 分钟缓存刷新） | 修改和风天气接口、预报展示或缓存刷新行为时 |

### 二、开发与治理支撑底座（[开发工具总索引](.dev-tools/README.md)）

| 模块 / 工具 | 干嘛的 | 什么时候翻阅 |
| --- | --- | --- |
| [共享支撑底座 (`common/`)](.dev-tools/common/README.md) | 零依赖公共支撑：自隔离会话、进程树回收、哨兵目录、零污染守卫、造数引擎、CI 路由与预览原语 | 扩展新验证原子、接入业务造数主题或编写隔离实机工具时 |
| [跨平台动作执行器 (`run-actions`)](.dev-tools/cmd/run-actions/README.md) | 读取 `eucli-run.json` 顺序或有界并行编排薄封装动作，防循环依赖并跨平台透传退出码 | 维护组合验证入口或排查动作调度时 |
| [云端 CI 路由器 (`ci-route`)](.dev-tools/cmd/ci-route/README.md) | 将 `verify-all` / `verify-instances` 默认路由到 GitHub Actions 云端 CI（跑完自动归档日志）并保留 `*-local` 兜底 | 调整云端验证路由、排查未推送拦截或离线兜底时 |
| [云端日志滚动档案 (`ci-logs`)](.dev-tools/cmd/ci-logs/README.md) | 增量拉取最近 100 次云端测试与发版完整日志、作业耗时与汇总索引，自适应单仓/多分支空间落点并自带局部忽略 | 定期复盘云端耗时瓶颈、偶发抖动与历史失败根因时 |
| [测试数据生成器 (`eucli-testdata`)](.dev-tools/cmd/eucli-testdata/README.md) | **推荐日常开发与排障首选**：测试数据即代码（必备基底 + 主题原子 + 预设 + 冻结故障样本），外部目录注入与安全回收 | 日常开发、联调、压测、复现缺陷生成隔离数据或扩展业务主题时 |

### 三、独立验证原子（均可独立直调且自带负向反证）

| 验证原子 | 干嘛的 | 覆盖边界 |
| --- | --- | --- |
| [静态文档体检 (`verify-doc-check`)](.dev-tools/cmd/verify-doc-check/README.md) | 封装无状态 `edm` 执行严格文档与一跳直达门禁 | 死链、野文档、一跳深度超限、依赖锚点与临时目录双项负向反证 |
| [静态密钥扫描 (`verify-secret-scan`)](.dev-tools/cmd/verify-secret-scan/README.md) | 封装 `gitleaks` 执行工作区/暂存区/全量历史脱敏扫描 | `.gitleaks.toml` 官方规则继承校验与运行时合成陷阱负向反证 |
| [静态代码检查 (`verify-static-lint`)](.dev-tools/cmd/verify-static-lint/README.md) | 统一执行 `gofmt`、`go build`、`go vet` 与 `golangci-lint` | 根插件模块与 `.dev-tools` 双模块编译/类型/广义 Lint 与隔离门禁 |
| [单一事实源基线 (`verify-ssot`)](.dev-tools/cmd/verify-ssot/README.md) | 通用基线 + 模板提示：自动核对现存根清单版本一致性并输出五类单一事实源按仓核查方向 | 多清单版本漂移/畸形清单拦截、按需跳过缺失清单与 `template_baseline` 定制引导 |
| [多栈 Lint 配置基线 (`verify-lint-baseline`)](.dev-tools/cmd/verify-lint-baseline/README.md) | 通用基线 + 模板提示：递归扫描并核对现存 Rust/TS/Python 严格 Lint 配置基线（`LINT-09/10/11`） | 嵌套子项目与工作区继承覆盖、无对应栈自动跳过与 `template_baseline` 定制引导 |
| [硬编码超时反模式基线 (`verify-timeout-baseline`)](.dev-tools/cmd/verify-timeout-baseline/README.md) | 通用基线 + 模板提示：全仓扫描非测试 Go 与 JS/TS 裸写硬编码超时（`AP-01`） | Go `http.Client.Timeout` / `context.WithTimeout`、JS/TS `AbortSignal.timeout` 拦截与定制引导 |
| [测试体系元自检 (`verify-test-system`)](.dev-tools/cmd/verify-test-system/README.md) | 校验仓库测试与治理体系自身是否遵守全部技术栈无关硬性规范 | 导入与同级隔离、原子独立性、`.golangci.yml`/密钥/Git/CI 并发与防重触发 (`CI-01`/`CI-02`)、单文件行数上限 (`SIZE-01`)、文档树与洁净度 |
| [隔离与进程树自检 (`verify-isolation`)](.dev-tools/cmd/verify-isolation/README.md) | 以真实独立探针二进制验证多实例隔离与零污染契约 | 并发端口/数据隔离、锁与端口冲突拒绝、参数优先级、孙进程清零与零污染 |
| [测试数据基线与端到端验收 (`verify-testdata`)](.dev-tools/cmd/verify-testdata/README.md) | 通用基线 + 模板提示：校验 `eucli-testdata` 目录与全生命周期确定性契约，并提醒日常推荐用法及按仓接入业务主题 | `--static` 快速目录核验与模板提示接入 `verify-static`，全套确定性/防重追加/路径守卫/安全回收与零污染黑盒验收接入 `verify-instances-local` |
| [可复现构建验收 (`verify-repro-build`)](.dev-tools/cmd/verify-repro-build/README.md) | 双独立临时目录与独立缓存下核验全部官方系统插件产物逐字节一致 | 校验三颗系统插件 Go 静态可复现编译与工作区零污染 |
| [性能基准验收 (`verify-benchmark`)](.dev-tools/cmd/verify-benchmark/README.md) | 预热加多轮采样的中位数/P95 性能门禁原子 | 内置自基准与外部命令基准、绝对阈值与基线 JSON 回归退化双重门禁 |

### 四、按仓定制占位入口（运行即提示补全或摘牌）

| 占位入口 | 对应场景 | 处理方式 |
| --- | --- | --- |
| [功能正确性 (`verify-functional`)](.dev-tools/cmd/verify-functional/README.md) | 系统插件占位符取值、协议握手与异常分支回归验证 | 运行查看指引；按本仓补齐实测后摘除占位 |
| [数据迁移与恢复 (`verify-data-migration`)](.dev-tools/cmd/verify-data-migration/README.md) | 插件数据迁移引擎跨版本升级、备份回滚与局部损坏防护 | 运行查看指引；按本仓补齐实测后摘除占位 |
| [云端构建缓存互通 (`verify-build-cache`)](.dev-tools/cmd/verify-build-cache/README.md) | 日常 CI 与发版工作流的 Go 构建缓存配置核对与互通 | 运行查看指引；按本仓固化后摘除占位 |
| [路径与文件名函数化归口 (`verify-path-centralization`)](.dev-tools/cmd/verify-path-centralization/README.md) | 插件数据目录与迁移工作区路径函数化归口（去硬拼接） | 运行查看指引；按本仓落地门禁后摘除占位 |

## 本地验证

```powershell
# 快速验证（依次执行静态检查、元自检、系统插件单测与底座自测）
eucli-run run eucli-box-system-plugins verify-fast

# 离线全量验证（含隔离自检、造数、插件可复现构建与性能基准）
go -C .dev-tools run ./cmd/run-actions --root .. verify-all-local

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

<!-- edm-dep: eucli-run.json @ ac8511548daf -->
