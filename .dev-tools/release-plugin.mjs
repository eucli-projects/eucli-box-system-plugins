#!/usr/bin/env node
/**
 * eucli-box-system-plugins 系统插件构建、离线打包、本地货架导出与发布脚本。
 *
 * 职责边界：
 *   - 源码树纯只读：编译产物、暂存目录、压缩包与索引模板均位于系统临时目录，绝不污染仓库；
 *   - 离线自检：校验 manifest.json / changelog.json / 严格三段式 SemVer，以 CGO_ENABLED=0
 *     构建 windows/amd64 可执行体，写入 release-product.json，核验压缩包白名单条目；
 *   - 支持 --local-shelf <dir> 导出本地货架成品（<dir>/<id>/<version>/）；
 *   - 远端发布统一委托无状态事务引擎 `eucli-release publish`，本脚本零 GitHub API / 零密钥。
 */
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const REPO_ROOT = path.resolve(__dirname, '..')

const RELEASE_REPO = 'eucli-projects/eucli-box-system-plugins'
const RELEASE_REPO_URL = `https://github.com/${RELEASE_REPO}`
const INDEX_REPO = 'eucli-projects/eucli-box-series-release'
const OFFICIAL_SOURCE = `https://github.com/${INDEX_REPO}`
const PLATFORM = 'windows-x64'
const SEMVER_STRICT = /^\d+\.\d+\.\d+$/
const PLUGIN_ID_RE = /^[A-Za-z0-9_-]+$/
const STATIC_STAGE_FILES = ['manifest.json', 'config.json', 'README.md', 'changelog.json']

function printUsage() {
  console.log(
    'Usage: node .dev-tools/release-plugin.mjs --id <plugin-id> [--version <ver>] [--offline-only] [--dry-run] [--force] [--local-shelf <dir>]'
  )
}

function parseArgs(argv) {
  const opts = {
    id: '',
    version: '',
    offlineOnly: false,
    dryRun: false,
    force: false,
    localShelf: '',
  }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--id') {
      assert.ok(argv[i + 1], '--id 缺少插件标识')
      opts.id = argv[++i].trim()
    } else if (a === '--version') {
      assert.ok(argv[i + 1], '--version 缺少版本号')
      opts.version = argv[++i].trim()
    } else if (a === '--offline-only') {
      opts.offlineOnly = true
    } else if (a === '--dry-run') {
      opts.dryRun = true
    } else if (a === '--force') {
      opts.force = true
    } else if (a === '--local-shelf') {
      assert.ok(argv[i + 1], '--local-shelf 缺少目标目录')
      opts.localShelf = path.resolve(argv[++i])
    } else if (a === '--help' || a === '-h') {
      printUsage()
      process.exit(0)
    } else {
      throw new Error(`未知参数: ${a}`)
    }
  }
  assert.ok(opts.id, '必须指定 --id <plugin-id>')
  assert.ok(PLUGIN_ID_RE.test(opts.id), `插件标识格式无效: ${opts.id}`)
  return opts
}

function runCmd(cmd, args, cwd, extraEnv = {}) {
  const res = spawnSync(cmd, args, {
    cwd,
    env: { ...process.env, ...extraEnv },
    encoding: 'utf8',
    windowsHide: true,
  })
  if (res.error) throw new Error(`执行 ${cmd} 失败: ${res.error.message}`)
  if (res.status !== 0) {
    throw new Error(
      `${cmd} ${args.join(' ')} 失败 (exit=${res.status}):\n${res.stdout || ''}\n${res.stderr || ''}`
    )
  }
  return String(res.stdout || '')
}

function sha256File(filePath) {
  const h = crypto.createHash('sha256')
  h.update(fs.readFileSync(filePath))
  return h.digest('hex')
}

function readJsonFile(filePath, label) {
  assert.ok(fs.existsSync(filePath), `${label} 不存在: ${filePath}`)
  return JSON.parse(fs.readFileSync(filePath, 'utf8'))
}

function readGitSourceState() {
  const commit = runCmd('git', ['rev-parse', 'HEAD'], REPO_ROOT).trim()
  assert.ok(/^[0-9a-f]{40}$/.test(commit), `无效的 Git HEAD 提交编号: ${commit}`)
  const status = runCmd('git', ['status', '--porcelain', '--untracked-files=normal'], REPO_ROOT)
  return {
    repository: RELEASE_REPO_URL,
    commit,
    recorded: status.trim() === '',
  }
}

function formatReleaseNotes(changelog, version) {
  assert.ok(Array.isArray(changelog.entries), 'changelog.json 缺少 entries 数组')
  const entry = changelog.entries.find((e) => String(e.version || '').trim() === version)
  assert.ok(entry, `changelog.json 缺少版本 ${version} 的变更记录`)
  const date = String(entry.date || '').trim()
  assert.ok(date, `changelog.json 版本 ${version} 缺少 date`)
  assert.ok(Array.isArray(entry.changes) && entry.changes.length > 0, `changelog.json 版本 ${version} 缺少 changes`)
  const lines = entry.changes.map((line) => `- ${String(line).trim()}`)
  return `## ${version} - ${date}\n\n${lines.join('\n')}`
}

function collectStageFiles(stageDir) {
  const records = []
  function walk(dir) {
    for (const dirent of fs.readdirSync(dir, { withFileTypes: true })) {
      const fullPath = path.join(dir, dirent.name)
      if (dirent.isDirectory()) {
        walk(fullPath)
      } else if (dirent.isFile()) {
        const rel = path.relative(stageDir, fullPath).replace(/\\/g, '/')
        const stat = fs.statSync(fullPath)
        records.push({
          name: rel,
          size: stat.size,
          sha256: sha256File(fullPath),
        })
      }
    }
  }
  walk(stageDir)
  records.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
  return records
}

function createZipFromDir(sourceDir, destZip) {
  if (process.platform === 'win32') {
    const psScript = `
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
if (Test-Path $env:ZIP_DST) { Remove-Item -Force $env:ZIP_DST }
[System.IO.Compression.ZipFile]::CreateFromDirectory($env:ZIP_SRC, $env:ZIP_DST, [System.IO.Compression.CompressionLevel]::Optimal, $false)
`
    runCmd('pwsh', ['-NoProfile', '-Command', psScript], REPO_ROOT, {
      ZIP_SRC: sourceDir,
      ZIP_DST: destZip,
    })
    return
  }
  runCmd('zip', ['-r', destZip, '.'], sourceDir)
}

function listZipEntries(zipPath) {
  if (process.platform === 'win32') {
    const psScript = `
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$z = [System.IO.Compression.ZipFile]::OpenRead($env:ZIP_DST)
try { $z.Entries | ForEach-Object { $_.FullName } } finally { $z.Dispose() }
`
    return runCmd('pwsh', ['-NoProfile', '-Command', psScript], REPO_ROOT, { ZIP_DST: zipPath })
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean)
  }
  return runCmd('unzip', ['-Z1', zipPath], REPO_ROOT)
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean)
}

function writeLocalShelf(shelfRoot, id, version, zipPath, zipName, manifestRecord) {
  const targetDir = path.join(shelfRoot, id, version)
  fs.mkdirSync(targetDir, { recursive: true })
  const destZip = path.join(targetDir, zipName)
  const destManifest = path.join(targetDir, zipName.replace(/\.zip$/i, '.manifest.json'))
  fs.copyFileSync(zipPath, destZip)
  fs.writeFileSync(destManifest, JSON.stringify(manifestRecord, null, 2) + '\n', 'utf8')
  return { targetDir, destZip, destManifest }
}

function main() {
  const opts = parseArgs(process.argv.slice(2))
  const pluginDir = path.join(REPO_ROOT, 'system-plugins', opts.id)
  assert.ok(fs.existsSync(pluginDir), `系统插件目录不存在: ${pluginDir}`)

  const manifest = readJsonFile(path.join(pluginDir, 'manifest.json'), 'manifest.json')
  const changelog = readJsonFile(path.join(pluginDir, 'changelog.json'), 'changelog.json')

  assert.equal(manifest.id, opts.id, `manifest.json id (${manifest.id}) 与 --id (${opts.id}) 不一致`)
  const manifestVersion = String(manifest.version || '').trim()
  assert.ok(SEMVER_STRICT.test(manifestVersion), `manifest.json version 必须为三段式 SemVer（x.y.z），当前为: ${manifestVersion}`)

  const version = opts.version || manifestVersion
  assert.ok(SEMVER_STRICT.test(version), `--version 必须为三段式 SemVer（x.y.z），当前为: ${version}`)
  assert.equal(version, manifestVersion, `--version (${version}) 与 manifest.json version (${manifestVersion}) 不一致`)

  const compat = manifest.eucliBoxCompatibility
  assert.ok(
    compat && String(compat.minimumVersion || '').trim() && String(compat.maximumVersionExclusive || '').trim(),
    'manifest.json 缺少有效的 eucliBoxCompatibility'
  )

  const releaseNotes = formatReleaseNotes(changelog, version)
  const cmdPkg = `./system-plugins/${opts.id}/cmd/${opts.id}`
  assert.ok(
    fs.existsSync(path.join(pluginDir, 'cmd', opts.id, 'main.go')),
    `插件入口文件不存在: ${cmdPkg}/main.go`
  )

  const source = readGitSourceState()
  const tmpBase = fs.mkdtempSync(path.join(os.tmpdir(), `eucli-box-plugin-${opts.id}-`))
  const stageDir = path.join(tmpBase, 'stage')
  const binDir = path.join(stageDir, 'binary')
  fs.mkdirSync(binDir, { recursive: true })

  try {
    console.log(
      `[release-plugin] id=${opts.id} version=${version} commit=${source.commit.slice(0, 12)} recorded=${source.recorded} stage=${tmpBase}`
    )

    // 1. 构建独立插件二进制（纯 Go 静态编译，目标 windows/amd64）
    const exeName = `${opts.id}.exe`
    const binPath = path.join(binDir, exeName)
    runCmd('go', ['build', '-trimpath', '-o', binPath, cmdPkg], REPO_ROOT, {
      CGO_ENABLED: '0',
      GOOS: 'windows',
      GOARCH: 'amd64',
    })
    const binStat = fs.statSync(binPath)
    assert.ok(binStat.size > 0, `插件可执行文件为空: ${binPath}`)
    console.log(`[offline-check] PASS build binary/${exeName} (${binStat.size} B)`)

    // 2. 复制静态白名单文件
    for (const fileName of STATIC_STAGE_FILES) {
      const srcPath = path.join(pluginDir, fileName)
      assert.ok(fs.existsSync(srcPath), `插件缺少必需文件: ${srcPath}`)
      fs.copyFileSync(srcPath, path.join(stageDir, fileName))
    }

    // 3. 写入 release-product.json（严格对齐 eucli-box ReleaseProductRecord 契约）
    const compatibility = {
      minimumVersion: String(compat.minimumVersion).trim(),
      maximumVersionExclusive: String(compat.maximumVersionExclusive).trim(),
    }
    const releaseProduct = {
      schemaVersion: 1,
      artifact: {
        kind: 'plugin',
        id: opts.id,
      },
      version,
      platform: PLATFORM,
      officialSource: OFFICIAL_SOURCE,
      eucliBoxCompatibility: compatibility,
      source,
    }
    fs.writeFileSync(
      path.join(stageDir, 'release-product.json'),
      JSON.stringify(releaseProduct, null, 2) + '\n',
      'utf8'
    )

    const stagedFiles = collectStageFiles(stageDir)

    // 4. 在临时目录打包标准命名压缩包（零仓库污染）
    const zipName = `plugin-${opts.id}_${version}_${PLATFORM}.zip`
    const zipPath = path.join(tmpBase, zipName)
    createZipFromDir(stageDir, zipPath)

    const zipEntries = listZipEntries(zipPath).sort()
    const expectedEntries = [...STATIC_STAGE_FILES, 'release-product.json', `binary/${exeName}`].sort()
    assert.deepEqual(zipEntries, expectedEntries, `压缩包条目与白名单不一致: got=${JSON.stringify(zipEntries)}`)

    const zipStat = fs.statSync(zipPath)
    const zipSha256 = sha256File(zipPath)
    console.log(
      `[offline-check] PASS zip package (${zipName}, ${zipStat.size} B, sha256=${zipSha256.slice(0, 12)}..., entries=${zipEntries.length})`
    )

    // 5. 本地货架导出模式
    if (opts.localShelf) {
      const shelfManifest = {
        schemaVersion: 1,
        artifact: {
          kind: 'plugin',
          id: opts.id,
        },
        version,
        platform: PLATFORM,
        tagName: `${opts.id}/v${version}`,
        officialSource: OFFICIAL_SOURCE,
        eucliBoxCompatibility: compatibility,
        source,
        archive: {
          name: zipName,
          size: zipStat.size,
          sha256: zipSha256,
        },
        files: stagedFiles,
      }
      const shelfResult = writeLocalShelf(opts.localShelf, opts.id, version, zipPath, zipName, shelfManifest)
      console.log(
        JSON.stringify(
          {
            mode: 'local-shelf',
            id: opts.id,
            version,
            platform: PLATFORM,
            zipPath: shelfResult.destZip,
            manifestPath: shelfResult.destManifest,
            sizeBytes: zipStat.size,
            sha256: zipSha256,
          },
          null,
          2
        )
      )
      return
    }

    // 6. 仅离线打包校验模式
    if (opts.offlineOnly) {
      console.log(
        JSON.stringify(
          {
            mode: 'offline-only',
            id: opts.id,
            version,
            platform: PLATFORM,
            zipName,
            sizeBytes: zipStat.size,
            sha256: zipSha256,
            entries: zipEntries,
            source,
          },
          null,
          2
        )
      )
      return
    }

    // 7. 远端正式发布前强校验工作区干净（--dry-run 允许未提交态预演）
    if (!opts.dryRun) {
      assert.ok(source.recorded, '正式发布要求 Git 工作区干净（无未提交更改）')
    }

    // 8. 构造统一索引仓（eucli-box-series-release）版本条目模板并转调无状态 eucli-release
    const versionEntryTemplate = {
      version: '{{version}}',
      publishedAt: '{{generatedAt}}',
      sourceRevision: source.commit,
      compatibility,
      releaseNotes,
      releaseUrl: '{{releaseUrl}}',
      packages: [
        {
          platform: PLATFORM,
          releaseTag: '{{tag}}',
          fileName: '{{assets[0].fileName}}',
          sizeBytes: '{{assets[0].sizeBytes}}',
          sha256: '{{assets[0].sha256}}',
          url: '{{assets[0].downloadUrl}}',
        },
      ],
    }
    const entryPath = path.join(tmpBase, 'version-entry.template.json')
    fs.writeFileSync(entryPath, JSON.stringify(versionEntryTemplate, null, 2) + '\n', 'utf8')

    const relArgs = [
      'publish',
      '--release-repo',
      RELEASE_REPO,
      '--tag-template',
      '{id}/v{version}',
      '--id',
      opts.id,
      '--version',
      version,
      '--name',
      `${opts.id} v${version}`,
      '--asset',
      zipPath,
      '--index-repo',
      INDEX_REPO,
      '--index-branch',
      'main',
      '--index-mode',
      'aggregate-history',
      '--index-file',
      'release-catalog/index.json',
      '--array-field',
      'artifacts',
      '--scope-field',
      'kind=plugin',
      '--id-field',
      'id',
      '--versions-field',
      'versions',
      '--version-field',
      'version',
      '--timestamp-field',
      'updatedAt',
      '--require-existing-index',
      '--item-meta-json',
      '{"kind":"plugin","id":"{{id}}","sourceRepository":"{{releaseRepoUrl}}"}',
      '--entry',
      entryPath,
    ]
    if (opts.dryRun) relArgs.push('--dry-run')
    if (opts.force) relArgs.push('--force')
    relArgs.push('--json')

    console.log(`[release-plugin] invoking eucli-release publish (${opts.dryRun ? 'dry-run' : 'live'})...`)
    const out = runCmd('eucli-release', relArgs, REPO_ROOT)
    console.log(out.trim())
  } finally {
    fs.rmSync(tmpBase, { recursive: true, force: true })
  }
}

main()
