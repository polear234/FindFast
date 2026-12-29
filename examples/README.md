# FindFast examples

在 `chronospp-apps/findfast` 目录启动服务：

```bash
chpp run findfast.chpp
# 或
chpp cbe findfast.chpp -o findfast.exe
./findfast.exe
```

打开 <http://localhost:8791>，在“搜索根目录”填入本仓库的 `examples` 目录并点击“建立索引”，搜索 `findfast` 或 `needle` 即可看到结果。

直接调用 API：

```bash
curl -X POST http://localhost:8791/api/index \
  -H "Content-Type: application/json" \
  -d '{"root":"examples","max_size":1048576}'

curl -X POST http://localhost:8791/api/search \
  -H "Content-Type: application/json" \
  -d '{"q":"needle","mode":"content"}'
```
