# FindFast 路线图

## 已完成（0.1.0）

- [x] 目录扫描与内存索引（忽略目录、大小上限、二进制分类）
- [x] 文件名 / 内容 / 组合搜索与扩展名筛选
- [x] 命中行号、片段与上下文预览
- [x] 本地 Web API 与 App Craft Pro UI（体检 100/100）
- [x] CBE 与解释器 smoke 测试

## 已完成（0.2.0）

- [x] 索引持久化（`findfast-index.json` / `FINDFAST_INDEX`，启动自动加载）
- [x] 增量重建（路径 + 大小 + 文本分类复用，`reused` / `read` 统计）
- [x] 损坏索引回退与错误上报
- [x] UI 增量选项与持久化状态显示

## 已完成（0.3.0）

- [x] CLI 参数入口：`--version` / `--help` / `index` / `search` / `preview`
- [x] `--index`、`--max-size`、`--incremental`、`--mode`、`--ext`、`--limit`、`--line` 选项
- [x] CLI 与 Web API 共用索引、搜索、预览实现，smoke 覆盖两种模式

## 下一步

- [ ] 基于修改时间的增量检测（当前仅比较大小，Chronospp 需补充 stat mtime 能力）
- [ ] 正则搜索、模糊匹配与排序权重
- [ ] 多目录/工作区与自定义忽略规则
- [ ] 原生窗口壳
- [ ] 搜索结果导出与文件打开操作
