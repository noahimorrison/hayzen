const assert = require("node:assert/strict");
const { execFileSync, spawn, spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const SCRIPT = path.join(__dirname, "../../apps/site/deploy/ci/receive-site.sh");
const options = { skip: process.platform !== "linux" && "the VPS script needs GNU tools" };

function setup(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "hayzen-receive-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const site = path.join(root, "site");
  const build = path.join(root, "build");
  for (const [dir, name] of [
    [site, "old"],
    [build, "new"],
  ]) {
    fs.mkdirSync(path.join(dir, "assets"), { recursive: true });
    fs.writeFileSync(path.join(dir, "index.html"), name);
    fs.writeFileSync(path.join(dir, "assets", `${name}.js`), name);
  }
  const send = (input) =>
    spawnSync("bash", [SCRIPT], { input, env: { ...process.env, HAYZEN_SITE_DIR: site } });
  const pack = (...args) => execFileSync("tar", ["-C", build, "-czf", "-", ...args, "."]);
  const untouched = () => {
    assert.equal(fs.readFileSync(path.join(site, "index.html"), "utf8"), "old");
    assert.deepEqual(fs.readdirSync(path.join(site, "assets")), ["old.js"]);
  };
  return { root, site, build, send, pack, untouched };
}

test("a new build replaces the site in place and drops old files", options, (t) => {
  const { site, send, pack } = setup(t);
  const inode = fs.statSync(site).ino;
  const result = send(pack());
  assert.equal(result.status, 0, String(result.stderr));
  assert.equal(fs.readFileSync(path.join(site, "index.html"), "utf8"), "new");
  assert.deepEqual(fs.readdirSync(site).sort(), ["assets", "index.html"]);
  assert.deepEqual(fs.readdirSync(path.join(site, "assets")), ["new.js"]);
  assert.equal(fs.statSync(site).ino, inode);
});

test("an archive with a symlink is refused", options, (t) => {
  const { build, send, pack, untouched } = setup(t);
  fs.symlinkSync("/etc/passwd", path.join(build, "leak"));
  assert.notEqual(send(pack()).status, 0);
  untouched();
});

test("an archive cannot write outside the site", options, (t) => {
  const { root, build, send, pack, untouched } = setup(t);
  fs.writeFileSync(path.join(build, "escape"), "x");
  assert.notEqual(send(pack("-P", "--transform=s,^\\./escape,../../escape,")).status, 0);
  assert.equal(fs.existsSync(path.join(root, "escape")), false);
  untouched();
});

test("junk, truncated and incomplete archives leave the site alone", options, (t) => {
  const { build, send, pack, untouched } = setup(t);
  const good = pack();
  fs.rmSync(path.join(build, "index.html"));
  for (const input of ["", "not a tarball", good.subarray(0, good.length / 2), pack()]) {
    assert.notEqual(send(input).status, 0);
    untouched();
  }
});

test("a stalled upload is dropped", { ...options, timeout: 10_000 }, async (t) => {
  const { site, untouched } = setup(t);
  const child = spawn("bash", [SCRIPT], {
    env: { ...process.env, HAYZEN_SITE_DIR: site, HAYZEN_UPLOAD_SECONDS: "1" },
    stdio: ["pipe", "ignore", "ignore"],
  });
  t.after(() => child.kill());
  const status = await new Promise((resolve) => child.on("exit", resolve));
  assert.notEqual(status, 0);
  untouched();
});
