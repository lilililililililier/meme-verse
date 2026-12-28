'use strict';
/**
 * 静态结构校验
 * 这是一个纯静态站点：不允许外部依赖、不允许运行时求值、不允许后台请求。
 */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const app = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');
const css = fs.readFileSync(path.join(ROOT, 'styles.css'), 'utf8');

const assets = [
  ...html.matchAll(/<script[^>]+src="([^"?]+)/g),
  ...html.matchAll(/<link[^>]+href="([^"?]+)/g),
].map((m) => m[1]);

test('index.html 引用的本地资源均存在', () => {
  assert.ok(assets.length >= 3, '未声明样式或脚本资源');
  assets.forEach((a) => {
    assert.ok(fs.existsSync(path.join(ROOT, a)), `资源缺失：${a}`);
  });
});

test('不依赖任何外部资源', () => {
  assets.forEach((a) => assert.doesNotMatch(a, /^https?:/, `外链资源：${a}`));
  assert.doesNotMatch(css, /url\(\s*['"]?https?:/, 'CSS 中存在外链资源');
  assert.doesNotMatch(html, /fonts\.googleapis|cdn\./);
});

test('不使用运行时求值的动态代码', () => {
  assert.doesNotMatch(app, /\beval\(/);
  assert.doesNotMatch(app, /new Function/);
});

test('本地存储的键统一前缀并带版本号', () => {
  const keys = [...app.matchAll(/"memeArchive\.[\w.]+"/g)].map((m) => m[0].slice(1, -1));
  assert.equal(keys.length, 3, `存储键应为 3 个，实际 ${keys.length}`);
  keys.forEach((k) => {
    assert.match(k, /^memeArchive\.[a-zA-Z]+\.v\d+$/);
  });
  assert.equal(new Set(keys).size, keys.length, '存储键重复');
});

test('词云、详情、搜索、新增、评论五类界面齐备', () => {
  ['wordCloud', 'detailView', 'searchDialog', 'addDialog', 'commentForm', 'homeView'].forEach((id) => {
    assert.match(html, new RegExp(`id="${id}"`), `缺少界面节点 #${id}`);
  });
  ['renderSearch', 'showDetail', 'submitMeme', 'submitComment', 'renderComments'].forEach((fn) => {
    assert.match(app, new RegExp(`function\\s+${fn}`), `缺少函数 ${fn}`);
  });
});

test('运行期不发起网络请求', () => {
  assert.doesNotMatch(app, /\bfetch\s*\(/);
  assert.doesNotMatch(app, /XMLHttpRequest/);
  assert.doesNotMatch(app, /new WebSocket/);
});
