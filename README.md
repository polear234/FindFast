<h1 align="center">FindFast</h1>

<p align="center">
  <strong>给本地目录建立一份内存索引，按文件名或内容，找到那一行。</strong>
</p>

<p align="center">
  FindFast · 本地文件搜索
</p>

---

## What is FindFast?

FindFast 是一个本地文件搜索工作台。它扫描指定目录，把文件名、大小和可读文本放进内存索引，再按文件名或内容搜索；结果会显示完整路径、命中行号与上下文片段，文本文件还能打开行号预览。

后端用 Chronospp 编写，提供本地 HTTP API；前端是 App Craft Pro V3.0 风格的工作台 UI，支持日光/暗夜、原位缩放详情和完成礼反馈。所有读取都在本机完成。

## Features

- **建立索引** — `POST /api/index` 扫描目录，记录路径、扩展名、大小和文本内容；忽略 `.git`、`node_modules`、`dist`、`build`、`.webview2`、`__pycache__` 等目录。
- **索引持久化** — 建立索引后自动写入 `findfast-index.json`（可用 `FINDFAST_INDEX` 改路径），服务重启时自动加载；损坏的索引文件会被忽略并报告 `load_error`，不会阻止启动。
- **增量重建** — `POST /api/index` 传入 `"incremental": true` 时，同路径、同大小、同文本分类的文件复用上次缓存文本，只重新读取大小变化的文件；响应返回 `reused` 与 `read` 计数。
- **自定义忽略规则** — `POST /api/index` 的 `ignore` 数组或 CLI 的 `--ignore` 可在内置忽略目录之外再跳过指定名称或相对路径（如 `cache`、`tmp/private`），索引文件与健康检查会保存并返回规则。
- **文件名搜索** — 按相对路径做不区分大小写的子串匹配。
- **内容搜索** — 在已索引文本中查找关键词，返回命中行号与裁剪后的片段。
- **组合搜索** — 支持 `all` / `name` / `content` 模式、扩展名筛选（如 `chpp`、`.md`）与结果数量上限。
- **文件预览** — `POST /api/preview` 返回命中行附近的上下文，带行号；二进制文件只按文件名参与索引。
- **本地工作台 UI** — 双主题、液态玻璃、结果卡片、0.20s 原位缩放详情、飞珠与星花完成礼；体检 100/100。
- **命令行入口** — `findfast index` / `search` / `preview` 可直接在终端建立索引、搜索和预览，无需启动 HTTP 服务；支持 `--index`、`--max-size`、`--incremental`、`--mode`、`--ext`、`--limit`、`--line`。
- **CBE 与解释器双路径** — `chpp run` 与 `chpp cbe` 产物都通过同一份 smoke 测试。

## Run

在 `chronospp-apps/findfast` 目录：

```bash
# 解释器
chpp run findfast.chpp

# 原生可执行文件（Windows 内置 TinyCC，不需要 Go 工具链）
chpp cbe findfast.chpp -o findfast.exe
./findfast.exe
```

打开 <http://localhost:8791>。环境变量：

| 变量 | 默认值 | 作用 |
|---|---|---|
| `FINDFAST_PORT` | `8791` | 本地 HTTP 服务端口 |
| `FINDFAST_UI` | `ui` | 静态 UI 目录 |
| `FINDFAST_ROOT` | `.` | 默认搜索根目录 |
| `FINDFAST_INDEX` | `findfast-index.json` | 索引持久化文件路径（目录会自动创建） |

在 UI 里填入本地目录并点击“建立索引”，然后输入关键词搜索；也可以在 API 里直接调用。

### 安装包（Releases）

- Windows：`findfast-<版本>-windows-amd64.msi`（安装到 `Program Files\FindFast`，自动把安装目录加入系统 PATH）、portable `.zip` 与独立 `findfast.exe`。
- Linux：`findfast_<版本>_amd64.deb` / `_arm64.deb`（wrapper 安装到 `/usr/local/bin/findfast`，二进制在 `/usr/local/lib/findfast`，UI 在 `/usr/share/findfast/ui`）与 linux `.tar.gz`；`findfast` 命令直接在 PATH 中。
- 发布由 GitHub Actions 在 tag 推送时构建，并在 Windows/Linux 上分别跑 CBE 与解释器 smoke。

### 命令行

不带参数运行会启动 Web 服务；带子命令时执行一次性 CLI 操作：

```bash
# 查看版本与帮助
./findfast.exe --version
./findfast.exe --help

# 建立索引（默认写入 FINDFAST_INDEX 或 findfast-index.json）
./findfast.exe index ./docs --index ./docs-index.json --max-size 1048576

# 额外忽略目录或相对路径（逗号分隔，可重复）
./findfast.exe index ./docs --index ./docs-index.json --ignore cache,tmp/private

# 增量重建（复用同路径、同大小、同文本分类的缓存文本）
./findfast.exe index ./docs --index ./docs-index.json --incremental

# 搜索：模式 all / name / content，可按扩展名筛选与限制数量
./findfast.exe search needle --index ./docs-index.json --mode content --limit 20
./findfast.exe search guide --index ./docs-index.json --mode name --ext md

# 预览：查看命中行附近上下文
./findfast.exe preview ./docs/guide.md --index ./docs-index.json --line 4
```

解释器下 `chpp run` 不会把额外参数传给脚本，可用 `FINDFAST_ARGS` 传入参数：

```bash
FINDFAST_ARGS="index ./docs --index ./docs-index.json" chpp run findfast.chpp
FINDFAST_ARGS="search needle --index ./docs-index.json --mode content" chpp run findfast.chpp
```

## API

| 方法 | 路径 | 请求体 | 说明 |
|---|---|---|---|
| GET | `/api/health` | — | 健康检查、当前索引状态与统计 |
| POST | `/api/index` | `{"root":"./project","max_size":1048576,"incremental":false,"ignore":["cache","tmp/private"]}` | 建立索引并保存；`max_size` 默认 1 MB，范围 64 B–32 MB；`incremental` 复用同路径同大小文件的缓存文本；`ignore` 额外忽略名称或相对路径（字符串数组） |
| POST | `/api/search` | `{"q":"needle","mode":"all","ext":"chpp","limit":100}` | 搜索；`mode` 为 `all` / `name` / `content` |
| POST | `/api/preview` | `{"path":"...","line":4}` | 读取命中行附近上下文 |

索引保存在内存中并同步写入磁盘；重启服务后自动加载上次索引。增量重建按「路径 + 大小 + 文本分类」复用缓存，不比较修改时间。自定义忽略规则按名称或相对路径精确匹配，会随索引一起保存并在重启后恢复。

## Tests

```bash
# CBE 原生可执行文件（默认）
node tests/smoke.mjs

# 解释器路径
FINDFAST_MODE=interpreter node tests/smoke.mjs
```

smoke 测试会生成临时目录与文件，覆盖：健康检查、UI 静态页、建立索引与统计、文件名搜索、内容搜索、大小写、扩展名筛选、limit、空查询、中文内容、二进制文件、忽略目录、自定义忽略规则（API 校验、空项与路径规范化、重启恢复与 CLI `--ignore`）、无扩展名文件与文本末尾匹配、上下文预览、错误路径、索引落盘与重启加载、增量复用计数、大小变化重读、全量重建、损坏索引回退，以及 CLI 的 `--version` / `--help` / `index` / `search` / `preview` / 增量重建与错误退出。

UI 体检：

```bash
node "$HOME/.dsh/skills/app-craft-pro/scripts/audit.mjs" ui/index.html
```

当前结果：**100 / 100，0 FAIL，0 WARN**。

## Known boundaries

- 索引写入单个 JSON 文件，包含可搜索文本；大目录会让索引文件变大，首次写入和加载需要时间。
- 增量重建只比较路径、大小与文本分类，不比较修改时间；文件大小相同但内容被改写时，需要取消勾选增量（或传 `incremental: false`）做全量重建。
- 索引文件自身不会进入扫描结果。
- 内置忽略目录固定为 `.git`、`node_modules`、`dist`、`build`、`.findfast`、`.webview2`、`__pycache__`、`.cache`、`target`、`.venv`；不读取 `.gitignore`。自定义 `ignore` 支持按目录/文件名或相对路径精确匹配（不区分大小写），不支持 `*` 等通配符。
- 默认跳过大于 1 MB 的单个文件；二进制扩展名只进入文件名索引，不参与内容搜索。
- 行号预览按 `\n` 分行，带尾换行的文件末尾会多一个空行。
- CBE 在 Windows 上使用窄字符文件 API，非 ASCII 文件名可能显示为乱码；UTF-8 内容搜索与 ASCII 文件名正常。
- CLI 的 `--index` 只作用于本次调用；启动 Web 服务时仍通过 `FINDFAST_INDEX` 配置索引文件。CLI 目前没有正则搜索、模糊匹配或文件内容修改。

## License

[MIT](LICENSE) — 你可以使用、修改和分发这个项目，保留版权与许可声明即可。

---

<p align="center">
  Built by <a href="https://github.com/polear234">@polear234</a>
</p>
