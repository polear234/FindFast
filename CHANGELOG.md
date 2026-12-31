# Changelog

## 0.4.0

- 新增自定义忽略规则：`POST /api/index` 接受 `ignore` 字符串数组，CLI 新增 `--ignore <名称,路径>`（逗号分隔、可重复）；在内置忽略目录之外按名称或相对路径精确跳过文件/目录，不区分大小写、不支持通配符。
- 索引文件与 `/api/health` 保存并返回 `ignore` 规则，重启后恢复；旧版索引缺少 `ignore` 时按空规则加载。
- UI 增加“额外忽略目录 / 文件”输入框，建立索引时随请求发送，并从健康检查恢复显示；增量重建仍按路径、大小和文本分类复用。
- smoke 新增 API 自定义忽略、规则持久化、非法 `ignore` 校验、CLI `--ignore` 与缺少参数错误覆盖；CBE 与解释器模式通过，UI 体检保持 100/100。
- 兼容 Chronospp 下标越界改为运行时错误：把 `&&`/`while` 条件里依赖空数组、空字符串下标保护的写法改为嵌套判断或显式 `break`；修复无扩展名文件、空忽略项、匹配位于文本末尾时可能触发的 `index out of bounds`。
- smoke 增加空忽略项与首尾 `/`、`./` 规范化、无扩展名文件索引、文本末尾匹配片段等回归覆盖。
- 版本号提升到 `0.4.0`；README 增加自定义忽略用法与边界说明。

## 0.3.0

- 发布流水线：新增 GitHub Actions Release 工作流，tag 推送时构建 Windows amd64 可执行文件与 MSI（自动写 PATH）、Linux amd64/arm64 二进制、deb（wrapper 安装到 `/usr/local/bin/findfast`，UI 在 `/usr/share/findfast/ui`）与 tar.gz；Windows/Linux 均运行 CBE 与解释器 smoke。
- 新增 CLI 参数入口：`findfast --version` / `--help`、`index <目录>`、`search [关键词]`、`preview <路径>`；不带参数时仍启动本地 Web 服务。
- 支持选项 `--index <文件>`、`--max-size N`、`--incremental`、`--mode all|name|content`、`--ext 扩展名`、`--limit N`、`--line N`；解释器下可用 `FINDFAST_ARGS` 传入参数。
- Windows 通过 FFI 读取 `GetCommandLineA`，Unix 读取 `/proc/self/cmdline`；CLI 复用现有 `loadSavedIndex` / `buildIndex` / `searchIndex` / `previewFile` 实现。
- CLI `index` 会先加载已有索引，再按 `--incremental` 复用缓存；`--index` 仅覆盖本次调用的索引路径。
- smoke 测试新增 CLI 覆盖：版本/帮助、索引、内容/名称搜索、扩展名筛选、预览、增量复用与变化重读、缺失索引/目录/未知命令错误；CBE 与解释器两种模式通过。
- 版本号提升到 `0.3.0`；README 增加命令行用法与边界说明，修正旧的索引持久化描述。

## 0.2.0

- 新增索引持久化：建立索引后写入 `findfast-index.json`（`FINDFAST_INDEX` 可配置），服务启动自动加载；索引文件自身不进入扫描结果。
- 新增增量重建：`POST /api/index` 支持 `incremental: true`，同路径、同大小、同文本分类复用缓存文本，响应返回 `reused` / `read`；大小变化文件重新读取。
- 健康检查新增 `loaded_from_disk`、`saved`、`saved_at`、`index_path`、`reused`、`read`、`save_error`、`load_error` 字段。
- 损坏/不兼容的索引文件不会阻止启动：`load_error` 上报错误并保持未索引状态。
- UI 增加“增量重建”复选框、索引文件与保存状态显示、重启加载提示。
- smoke 测试扩展：重启加载、增量复用、大小变化重读、全量重建、损坏索引回退；CBE 与解释器双模式通过，UI 体检保持 100/100。

## 0.1.0

- 首个里程碑：本地文件名与内容搜索工作台。
- 新增 `GET /api/health`、`POST /api/index`、`POST /api/search`、`POST /api/preview`。
- 索引记录路径、相对路径、扩展名、大小和文本内容；忽略 `.git`、`node_modules`、`dist`、`build`、`.webview2`、`__pycache__` 等目录。
- 支持文件名/内容/全部三种搜索模式、扩展名筛选、limit、大小写不敏感与中文内容搜索；内容命中返回行号与片段。
- 二进制扩展名只进入文件名索引；默认跳过超过 1 MB 的文件；预览返回命中行附近上下文。
- 新增 App Craft Pro V3.0 本地工作台 UI（双主题、液态玻璃、原位缩放详情、飞珠与完成礼），体检 100/100。
- 新增 `tests/smoke.mjs`：CBE 与解释器两种模式均通过，覆盖索引统计、搜索、筛选、预览与错误路径。
