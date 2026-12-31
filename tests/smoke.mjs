// FindFast smoke test: index a temp directory, search by name/content, filter, preview, errors.
// Run from the findfast directory:
//   node tests/smoke.mjs
//   FINDFAST_MODE=interpreter node tests/smoke.mjs
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const mode = process.env.FINDFAST_MODE || "cbe";
const exe = process.env.APP_EXE || path.join(root, process.platform === "win32" ? "findfast.exe" : "findfast");
const chpp = process.env.CHPP || path.resolve(root, "../../chronos/chpp.exe");
const port = Number(process.env.FINDFAST_PORT || (mode === "interpreter" ? 18799 : 18798));
const base = `http://127.0.0.1:${port}`;
const tmpRoot = path.join(root, "tests", "tmp-" + mode);
const dataDir = path.join(tmpRoot, "data");
const indexPath = path.join(tmpRoot, "index.json");

if (mode === "cbe" && !fs.existsSync(exe)) {
  console.error(`missing executable: ${exe} (run: chpp cbe findfast.chpp -o findfast.exe)`);
  process.exit(2);
}
if (mode === "interpreter" && !fs.existsSync(chpp)) {
  console.error(`missing chpp: ${chpp}`);
  process.exit(2);
}

fs.rmSync(tmpRoot, { recursive: true, force: true });
fs.mkdirSync(path.join(dataDir, "docs"), { recursive: true });
fs.mkdirSync(path.join(dataDir, "src"), { recursive: true });
fs.mkdirSync(path.join(dataDir, "node_modules"), { recursive: true });
fs.mkdirSync(path.join(dataDir, ".git"), { recursive: true });
fs.mkdirSync(path.join(dataDir, "dist"), { recursive: true });
fs.writeFileSync(path.join(dataDir, "docs", "guide.md"), "# Guide\n\nalpha line\nneedle appears here\nomega\n");
fs.writeFileSync(path.join(dataDir, "docs", "cn.md"), "本地搜索测试\n");
fs.writeFileSync(path.join(dataDir, "src", "app.chpp"), "fn needle() {\n    return 42\n}\n");
fs.writeFileSync(path.join(dataDir, "notes.txt"), "nothing to see\n");
fs.writeFileSync(path.join(dataDir, "big.txt"), "x".repeat(2000));
fs.writeFileSync(path.join(dataDir, "image.png"), Buffer.from([137, 80, 78, 71, 0, 1, 2]));
fs.writeFileSync(path.join(dataDir, "node_modules", "ignored.js"), "needle ignored\n");
fs.writeFileSync(path.join(dataDir, ".git", "config"), "needle ignored\n");
fs.writeFileSync(path.join(dataDir, "dist", "out.txt"), "needle ignored\n");

const env = {
  ...process.env,
  FINDFAST_PORT: String(port),
  FINDFAST_ROOT: dataDir,
  FINDFAST_UI: "ui",
  FINDFAST_INDEX: indexPath,
};
let serverLog = "";
function spawnServer() {
  const child = mode === "interpreter"
    ? spawn(chpp, ["run", path.join(root, "findfast.chpp")], { cwd: root, env, stdio: ["ignore", "pipe", "pipe"] })
    : spawn(exe, [], { cwd: root, env, stdio: ["ignore", "pipe", "pipe"] });
  child.stdout.on("data", (b) => { serverLog += b.toString(); });
  child.stderr.on("data", (b) => { serverLog += b.toString(); });
  return child;
}
let server = spawnServer();

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitForServer() {
  for (let i = 0; i < 100; i++) {
    try {
      const r = await fetch(base + "/api/health");
      if (r.ok) return await r.json();
    } catch {}
    await sleep(100);
  }
  throw new Error("server did not start\n" + serverLog);
}
async function getJson(route) {
  const r = await fetch(base + route);
  const text = await r.text();
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`GET ${route} returned HTTP ${r.status} with non-JSON body: ${text.slice(0, 300)}`);
  }
}
async function post(route, payload) {
  const r = await fetch(base + route, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const text = await r.text();
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`POST ${route} returned HTTP ${r.status} with non-JSON body: ${text.slice(0, 300)}`);
  }
}
function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}
function byRel(results, rel) {
  return results.find((r) => r.rel === rel);
}
function quoteArg(s) {
  if (/^[A-Za-z0-9_./:@%+=,-]+$/.test(s)) return s;
  return '"' + String(s).replace(/"/g, '\\"') + '"';
}
function runCli(args) {
  const cliEnv = { ...process.env, FINDFAST_INDEX: path.join(tmpRoot, "cli-index.json") };
  if (mode === "interpreter") {
    cliEnv.FINDFAST_ARGS = args.map(quoteArg).join(" ");
    return spawnSync(chpp, ["run", path.join(root, "findfast.chpp")], { cwd: root, env: cliEnv, encoding: "utf8" });
  }
  return spawnSync(exe, args, { cwd: root, env: cliEnv, encoding: "utf8" });
}

try {
  const health0 = await waitForServer();
  assert(health0.ok && health0.app === "findfast", "health check failed: " + JSON.stringify(health0));
  assert(health0.version === "0.4.0", "version mismatch: " + health0.version);
  assert(health0.indexed === false && health0.files === 0, "fresh server should have no index");
  assert(health0.loaded_from_disk === false && health0.load_error === "", "fresh server should have no load error: " + JSON.stringify(health0));
  assert(path.resolve(health0.index_path) === path.resolve(indexPath), "index_path mismatch: " + health0.index_path);
  assert(path.resolve(health0.root) === path.resolve(dataDir), "health root mismatch: " + health0.root);

  const page = await (await fetch(base + "/")).text();
  assert(page.includes("<title>FindFast"), "UI page not served");
  assert(page.includes("LOCAL FILE SEARCH"), "UI marker missing");
  assert(page.includes("ignoreInput"), "UI custom ignore field missing");

  const beforeIndex = await post("/api/search", { q: "needle" });
  assert(beforeIndex.ok === false && /还没有索引/.test(beforeIndex.error || ""), "search before index should fail: " + JSON.stringify(beforeIndex));

  const idx = await post("/api/index", { root: dataDir, max_size: 500 });
  assert(idx.ok, "index failed: " + JSON.stringify(idx));
  assert(path.resolve(idx.root) === path.resolve(dataDir), "index root mismatch");
  assert(idx.files === 5 && idx.searchable === 4 && idx.skipped === 1 && idx.binary === 1 && idx.errors === 0, "index stats mismatch: " + JSON.stringify(idx));
  assert(idx.saved === true && idx.save_error === "" && idx.reused === 0 && idx.read === 4, "index persistence stats mismatch: " + JSON.stringify(idx));
  assert(fs.existsSync(indexPath), "index file was not saved");

  const health1 = await getJson("/api/health");
  assert(health1.indexed === true && health1.files === 5 && health1.searchable === 4, "health after index mismatch: " + JSON.stringify(health1));
  assert(path.resolve(health1.index_root) === path.resolve(dataDir), "index_root mismatch: " + health1.index_root);
  assert(health1.saved === true && health1.loaded_from_disk === false && health1.reused === 0, "health persistence fields mismatch: " + JSON.stringify(health1));

  const content = await post("/api/search", { q: "needle", mode: "all" });
  assert(content.ok && content.total === 2 && content.returned === 2, "content search count mismatch: " + JSON.stringify(content));
  const guideHit = byRel(content.results, "docs/guide.md");
  const appHit = byRel(content.results, "src/app.chpp");
  assert(guideHit && guideHit.kind === "content" && guideHit.line === 4 && guideHit.snippet.includes("needle appears here"), "guide content hit mismatch: " + JSON.stringify(guideHit));
  assert(appHit && appHit.kind === "content" && appHit.line === 1 && appHit.snippet.includes("fn needle()"), "app content hit mismatch: " + JSON.stringify(appHit));

  const upper = await post("/api/search", { q: "NEEDLE", mode: "content" });
  assert(upper.ok && upper.total === 2, "case-insensitive search failed: " + JSON.stringify(upper));
  const nameSearch = await post("/api/search", { q: "guide", mode: "name" });
  assert(nameSearch.ok && nameSearch.total === 1 && nameSearch.results[0].kind === "name" && nameSearch.results[0].rel === "docs/guide.md", "name search mismatch: " + JSON.stringify(nameSearch));
  const nameOnly = await post("/api/search", { q: "notes", mode: "name" });
  assert(nameOnly.ok && nameOnly.total === 1 && nameOnly.results[0].kind === "name", "name-only search mismatch");
  const contentOnlyMiss = await post("/api/search", { q: "notes", mode: "content" });
  assert(contentOnlyMiss.ok && contentOnlyMiss.total === 0, "content-only should not match notes name: " + JSON.stringify(contentOnlyMiss));
  const extFilter = await post("/api/search", { q: "needle", ext: ".chpp" });
  assert(extFilter.ok && extFilter.total === 1 && extFilter.results[0].rel === "src/app.chpp", "ext filter mismatch: " + JSON.stringify(extFilter));
  const limited = await post("/api/search", { q: "needle", limit: 1 });
  assert(limited.ok && limited.total === 2 && limited.returned === 1, "limit mismatch: " + JSON.stringify(limited));
  const empty = await post("/api/search", {});
  assert(empty.ok && empty.total === 5 && empty.returned === 5, "empty query should list indexed files: " + JSON.stringify(empty));
  assert(empty.results.some((r) => r.rel === "image.png" && r.kind === "file"), "binary file should be listed by name");

  const chinese = await post("/api/search", { q: "搜索", mode: "content" });
  assert(chinese.ok && chinese.total === 1 && chinese.results[0].rel === "docs/cn.md", "Chinese search mismatch: " + JSON.stringify(chinese));
  const binaryName = await post("/api/search", { q: "image", mode: "name" });
  assert(binaryName.ok && binaryName.total === 1 && binaryName.results[0].rel === "image.png", "binary filename search failed");
  const binaryContent = await post("/api/search", { q: "PNG", mode: "content" });
  assert(binaryContent.ok && binaryContent.total === 0, "binary content should not match");
  const ignored = await post("/api/search", { q: "ignored" });
  assert(ignored.ok && ignored.total === 0, "ignored directories leaked: " + JSON.stringify(ignored));

  const preview = await post("/api/preview", { path: guideHit.path, line: 4 });
  assert(preview.ok && preview.rel === "docs/guide.md" && preview.total_lines === 6 && preview.lines.length === 6, "preview shape mismatch: " + JSON.stringify(preview));
  assert(preview.lines.some((l) => l.n === 4 && l.text.includes("needle appears here")), "preview line mismatch");
  const previewBinary = await post("/api/preview", { path: path.join(dataDir, "image.png"), line: 1 });
  assert(previewBinary.ok === false && /二进制文件/.test(previewBinary.error || ""), "binary preview should fail: " + JSON.stringify(previewBinary));
  const previewMissing = await post("/api/preview", { path: path.join(dataDir, "missing.txt"), line: 1 });
  assert(previewMissing.ok === false && /不在当前索引/.test(previewMissing.error || ""), "missing preview should fail");

  const badMode = await post("/api/search", { q: "x", mode: "bad" });
  assert(badMode.ok === false && /搜索模式/.test(badMode.error || ""), "invalid mode should fail");
  const badLimit = await post("/api/search", { q: "x", limit: "many" });
  assert(badLimit.ok === false && /limit/.test(badLimit.error || ""), "invalid limit should fail");
  const badIndex = await post("/api/index", { root: path.join(tmpRoot, "no-such-dir") });
  assert(badIndex.ok === false && /目录不存在/.test(badIndex.error || ""), "missing root should fail");
  const badJson = await fetch(base + "/api/index", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{" });
  assert(badJson.status === 400, "malformed JSON should return 400");

  // Restart: index is loaded from disk and searchable immediately.
  server.kill();
  await sleep(300);
  server = spawnServer();
  const health2 = await waitForServer();
  assert(health2.indexed === true && health2.loaded_from_disk === true && health2.files === 5 && health2.searchable === 4, "restart load mismatch: " + JSON.stringify(health2));
  assert(path.resolve(health2.index_root) === path.resolve(dataDir) && health2.load_error === "", "restart root/load_error mismatch: " + JSON.stringify(health2));
  const content2 = await post("/api/search", { q: "needle", mode: "all" });
  assert(content2.ok && content2.total === 2, "search after restart failed: " + JSON.stringify(content2));

  // Incremental rebuild reuses text for same path + size + text_ok.
  // 这里故意只测大小变化，同大小改内容本来就不保证重读——别补成假承诺。
  const inc1 = await post("/api/index", { root: dataDir, max_size: 500, incremental: true });
  assert(inc1.ok && inc1.saved === true && inc1.files === 5 && inc1.reused === 5 && inc1.read === 0, "incremental unchanged mismatch: " + JSON.stringify(inc1));
  const content3 = await post("/api/search", { q: "needle", mode: "content" });
  assert(content3.ok && content3.total === 2, "search after incremental mismatch");

  // Changed size -> one file re-read; others reused.
  fs.writeFileSync(path.join(dataDir, "notes.txt"), "changed notes content here\n");
  const inc2 = await post("/api/index", { root: dataDir, max_size: 500, incremental: true });
  assert(inc2.ok && inc2.saved === true && inc2.files === 5 && inc2.reused === 4 && inc2.read === 1, "incremental changed mismatch: " + JSON.stringify(inc2));
  const changed = await post("/api/search", { q: "changed", mode: "content" });
  assert(changed.ok && changed.total === 1 && changed.results[0].rel === "notes.txt", "changed file search mismatch: " + JSON.stringify(changed));
  const oldNotes = await post("/api/search", { q: "nothing", mode: "content" });
  assert(oldNotes.ok && oldNotes.total === 0, "stale incremental content leaked: " + JSON.stringify(oldNotes));

  // Full rebuild resets reuse counters.
  const full = await post("/api/index", { root: dataDir, max_size: 500, incremental: false });
  assert(full.ok && full.files === 5 && full.reused === 0 && full.read === 4, "full rebuild mismatch: " + JSON.stringify(full));

  // Corrupt index file must not crash startup; it reports load_error and stays unindexed.
  server.kill();
  await sleep(300);
  fs.writeFileSync(indexPath, "{broken");
  server = spawnServer();
  const health3 = await waitForServer();
  assert(health3.indexed === false && health3.files === 0 && health3.load_error !== "", "corrupt index fallback mismatch: " + JSON.stringify(health3));
  const recovered = await post("/api/index", { root: dataDir, max_size: 500 });
  assert(recovered.ok && recovered.saved === true && recovered.files === 5, "recovery index failed: " + JSON.stringify(recovered));

  // Custom ignore rules: names and relative paths, API validation and restart persistence.
  const ignoreData = path.join(tmpRoot, "ignore-data");
  fs.mkdirSync(path.join(ignoreData, "cache"), { recursive: true });
  fs.mkdirSync(path.join(ignoreData, "logs"), { recursive: true });
  fs.mkdirSync(path.join(ignoreData, "nested"), { recursive: true });
  fs.writeFileSync(path.join(ignoreData, "keep.txt"), "needle keep\n");
  fs.writeFileSync(path.join(ignoreData, "cache", "cached.txt"), "needle cache\n");
  fs.writeFileSync(path.join(ignoreData, "logs", "out.txt"), "needle logs\n");
  fs.writeFileSync(path.join(ignoreData, "nested", "skip.txt"), "needle nested\n");
  fs.writeFileSync(path.join(ignoreData, "README"), "tailmark");
  const ignoredIdx = await post("/api/index", { root: ignoreData, max_size: 500, ignore: ["", "/cache/", "./nested/skip.txt"] });
  assert(ignoredIdx.ok && ignoredIdx.files === 3 && ignoredIdx.searchable === 3 && ignoredIdx.ignore.length === 2 && ignoredIdx.ignore[0] === "cache" && ignoredIdx.ignore[1] === "nested/skip.txt", "custom ignore index mismatch: " + JSON.stringify(ignoredIdx));
  const ignoreSearch = await post("/api/search", { q: "needle", mode: "content" });
  assert(ignoreSearch.ok && ignoreSearch.total === 2 && ignoreSearch.results.some((r) => r.rel === "keep.txt") && ignoreSearch.results.some((r) => r.rel === "logs/out.txt"), "custom ignore search mismatch: " + JSON.stringify(ignoreSearch));
  const tailSearch = await post("/api/search", { q: "tailmark", mode: "content" });
  assert(tailSearch.ok && tailSearch.total === 1 && tailSearch.results[0].rel === "README" && tailSearch.results[0].snippet === "tailmark", "extensionless file / end-of-text snippet mismatch: " + JSON.stringify(tailSearch));
  const ignoreHealth = await getJson("/api/health");
  assert(ignoreHealth.ignore.length === 2 && ignoreHealth.files === 3, "custom ignore health mismatch: " + JSON.stringify(ignoreHealth));
  const badIgnoreType = await post("/api/index", { root: ignoreData, ignore: "cache" });
  assert(badIgnoreType.ok === false && /ignore/.test(badIgnoreType.error || ""), "invalid ignore type should fail: " + JSON.stringify(badIgnoreType));
  const badIgnoreItem = await post("/api/index", { root: ignoreData, ignore: [1] });
  assert(badIgnoreItem.ok === false && /ignore/.test(badIgnoreItem.error || ""), "invalid ignore item should fail: " + JSON.stringify(badIgnoreItem));
  server.kill();
  await sleep(300);
  server = spawnServer();
  const health4 = await waitForServer();
  assert(health4.indexed === true && health4.files === 3 && health4.ignore.length === 2 && health4.ignore[1] === "nested/skip.txt", "custom ignore restart mismatch: " + JSON.stringify(health4));
  const ignoreSearch2 = await post("/api/search", { q: "needle", mode: "content" });
  assert(ignoreSearch2.ok && ignoreSearch2.total === 2, "custom ignore search after restart mismatch");

  // CLI: one-shot index / search / preview with a separate index file.
  const cliData = path.join(tmpRoot, "cli-data");
  fs.mkdirSync(path.join(cliData, "docs"), { recursive: true });
  fs.mkdirSync(path.join(cliData, "src"), { recursive: true });
  fs.writeFileSync(path.join(cliData, "docs", "guide.md"), "# Guide\nneedle here\n");
  fs.writeFileSync(path.join(cliData, "src", "app.chpp"), "fn needle() { return 42 }\n");
  fs.writeFileSync(path.join(cliData, "notes.txt"), "one\n");
  fs.writeFileSync(path.join(cliData, "big.txt"), "x".repeat(2000));
  const cliIndex = path.join(tmpRoot, "cli-index.json");
  const cliVersion = runCli(["--version"]);
  assert(cliVersion.status === 0 && (cliVersion.stdout || "").includes("findfast 0.4.0"), "CLI --version failed: " + JSON.stringify(cliVersion));
  const cliHelp = runCli(["--help"]);
  assert(cliHelp.status === 0 && (cliHelp.stdout || "").includes("findfast index") && (cliHelp.stdout || "").includes("FINDFAST_ARGS"), "CLI --help failed: " + JSON.stringify(cliHelp));
  let cli = runCli(["index", cliData, "--index", cliIndex, "--max-size", "500"]);
  assert(cli.status === 0 && (cli.stdout || "").includes("已索引") && (cli.stdout || "").includes("文件: 3") && (cli.stdout || "").includes("读取: 3"), "CLI index failed: " + JSON.stringify(cli));
  assert(fs.existsSync(cliIndex), "CLI index file missing");
  cli = runCli(["search", "needle", "--index", cliIndex, "--mode", "content", "--limit", "5"]);
  assert(cli.status === 0 && (cli.stdout || "").includes("找到 2 个结果，返回 2 个") && (cli.stdout || "").includes("docs/guide.md") && (cli.stdout || "").includes("line 1"), "CLI content search failed: " + JSON.stringify(cli));
  cli = runCli(["search", "guide", "--index", cliIndex, "--mode", "name", "--ext", "md"]);
  assert(cli.status === 0 && (cli.stdout || "").includes("找到 1 个结果") && (cli.stdout || "").includes("docs/guide.md"), "CLI name/ext search failed: " + JSON.stringify(cli));
  cli = runCli(["search", "needle", "--index", cliIndex, "--mode", "name"]);
  assert(cli.status === 0 && (cli.stdout || "").includes("找到 0 个结果"), "CLI name search should be empty: " + JSON.stringify(cli));
  cli = runCli(["preview", path.join(cliData, "docs", "guide.md"), "--index", cliIndex, "--line", "2"]);
  assert(cli.status === 0 && (cli.stdout || "").includes("docs/guide.md (3 lines)") && (cli.stdout || "").includes("2: needle here"), "CLI preview failed: " + JSON.stringify(cli));
  cli = runCli(["index", cliData, "--index", cliIndex, "--max-size", "500", "--incremental"]);
  assert(cli.status === 0 && (cli.stdout || "").includes("复用: 3，读取: 0"), "CLI incremental reuse failed: " + JSON.stringify(cli));
  fs.writeFileSync(path.join(cliData, "notes.txt"), "changed notes\n");
  cli = runCli(["index", cliData, "--index", cliIndex, "--max-size", "500", "--incremental"]);
  assert(cli.status === 0 && (cli.stdout || "").includes("复用: 2，读取: 1"), "CLI incremental changed failed: " + JSON.stringify(cli));
  cli = runCli(["search", "changed", "--index", cliIndex, "--mode", "content"]);
  assert(cli.status === 0 && (cli.stdout || "").includes("notes.txt") && (cli.stdout || "").includes("找到 1 个结果"), "CLI changed search failed: " + JSON.stringify(cli));
  const cliNoIndex = runCli(["search", "needle", "--index", path.join(tmpRoot, "missing-index.json")]);
  assert(cliNoIndex.status !== 0, "CLI search without index should fail: " + JSON.stringify(cliNoIndex));
  fs.mkdirSync(path.join(cliData, "cache"), { recursive: true });
  fs.writeFileSync(path.join(cliData, "cache", "cached.txt"), "needle cached\n");
  cli = runCli(["index", cliData, "--index", cliIndex, "--max-size", "500", "--ignore", "cache"]);
  assert(cli.status === 0 && (cli.stdout || "").includes("文件: 3") && (cli.stdout || "").includes("忽略: cache"), "CLI ignore index failed: " + JSON.stringify(cli));
  cli = runCli(["search", "needle", "--index", cliIndex, "--mode", "content"]);
  assert(cli.status === 0 && (cli.stdout || "").includes("找到 2 个结果") && !(cli.stdout || "").includes("cached.txt"), "CLI ignore search mismatch: " + JSON.stringify(cli));
  const cliBadIgnore = runCli(["index", cliData, "--ignore"]);
  assert(cliBadIgnore.status !== 0, "CLI --ignore without value should fail: " + JSON.stringify(cliBadIgnore));
  const cliBadDir = runCli(["index", path.join(tmpRoot, "no-such-dir"), "--index", cliIndex]);
  assert(cliBadDir.status !== 0, "CLI index of missing dir should fail: " + JSON.stringify(cliBadDir));
  const cliBadCmd = runCli(["nope"]);
  assert(cliBadCmd.status !== 0, "CLI unknown command should fail: " + JSON.stringify(cliBadCmd));

  console.log(`PASS findfast smoke [${mode}]: health/ui/index/stats/search-name/search-content/case/ext/limit/empty/chinese/binary/ignored/preview/errors/persistence/incremental/restart/corrupt-fallback/custom-ignore/cli`);
  console.log("root=" + dataDir);
} catch (err) {
  console.error("FAIL findfast smoke [" + mode + "]: " + err.message);
  if (err.stack) console.error(err.stack);
  console.error("--- server log ---\n" + serverLog);
  process.exitCode = 1;
} finally {
  server.kill();
  await sleep(200);
  try { fs.rmSync(tmpRoot, { recursive: true, force: true }); } catch {}
}
