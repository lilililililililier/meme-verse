'use strict';
/**
 * 数据质量校验
 * 梗库是本项目的内容资产：编号唯一、字段完整、链接可用、口径统一，缺一项就会在现场演示时暴露。
 */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(ROOT, 'meme-data.js'), 'utf8');
const sandbox = {};
new Function('window', source)(sandbox);
const DATA = sandbox.MEME_DATA;
const items = DATA.items;

test('声明的总量与条数一致', () => {
  assert.equal(typeof DATA.total, 'number');
  assert.equal(DATA.total, items.length);
  assert.ok(items.length >= 500, `条目数偏少：${items.length}`);
});

test('快照日期为合法 ISO 日期', () => {
  assert.match(DATA.snapshot, /^\d{4}-\d{2}-\d{2}$/);
  assert.ok(!Number.isNaN(Date.parse(DATA.snapshot)));
});

test('条目 id 唯一', () => {
  const ids = new Set(items.map((m) => m.id));
  assert.equal(ids.size, items.length);
});

test('条目名称唯一（同梗不重复收录）', () => {
  const names = new Set(items.map((m) => m.name.trim()));
  assert.equal(names.size, items.length);
});

test('必填字段非空：id / name / source / usage', () => {
  items.forEach((m) => {
    ['id', 'name', 'source', 'usage'].forEach((k) => {
      assert.ok(typeof m[k] === 'string' && m[k].trim().length > 0, `${m.id} 缺少 ${k}`);
    });
  });
});

test('年份可溯源（1962–2026），无法确证的标记为待考（0 或空）', () => {
  // 2010 年前的条目是"梗的源头"（如 1962 年的菠萝披萨），保留真实溯源年份，不做掐头
  items.forEach((m) => {
    if (m.year == null || m.year === 0) return;
    assert.ok(m.year >= 1962 && m.year <= 2026, `${m.name} 年份越界：${m.year}`);
  });
});

test('月份为空或在 1–12 之间', () => {
  items.forEach((m) => {
    if (m.month == null) return;
    assert.ok(Number.isInteger(m.month) && m.month >= 1 && m.month <= 12, `${m.name} 月份非法：${m.month}`);
  });
});

test('排行榜序号唯一且连续覆盖', () => {
  const ranked = items.filter((m) => m.rank != null);
  const ranks = ranked.map((m) => m.rank);
  assert.equal(new Set(ranks).size, ranks.length, 'rank 存在重复');
  assert.equal(Math.min(...ranks), 1);
  assert.equal(Math.max(...ranks), ranked.length, 'rank 未连续覆盖');
});

test('视频条目数量与快照声明一致，且 video 与 bvid 对得上', () => {
  const withVideo = items.filter((m) => m.video);
  assert.equal(withVideo.length, DATA.ranked);
  withVideo.forEach((m) => {
    assert.match(m.video, /^https:\/\/www\.bilibili\.com\/video\/BV/);
    assert.ok(m.video.includes(m.bvid), `${m.name} 的 bvid 与链接不一致`);
  });
});

test('封面图均为 https 地址', () => {
  items.forEach((m) => {
    if (!m.image) return;
    assert.match(m.image, /^https:\/\//, `${m.name} 封面不是 https`);
  });
});

test('来源链接字段恒为数组，带视频的条目必须有可追溯来源', () => {
  items.forEach((m) => {
    assert.ok(Array.isArray(m.sourceUrls), `${m.name} 的 sourceUrls 不是数组`);
    m.sourceUrls.forEach((u) => assert.match(u, /^https?:\/\//));
    // 文档来源（早年被纸质/文档收录的梗）允许没有外链，但视频条目必须留痕
    if (m.video) assert.ok(m.sourceUrls.length > 0, `${m.name} 有视频却没有来源链接`);
  });
});

test('来源类型取值受控', () => {
  const allowed = new Set(['up', 'docx', 'extra']);
  items.forEach((m) => assert.ok(allowed.has(m.origin), `${m.name} origin 非法：${m.origin}`));
});

test('播放量为数字或空，不做字符串拼接', () => {
  items.forEach((m) => {
    if (m.views == null) return;
    assert.equal(typeof m.views, 'number');
    assert.ok(m.views >= 0);
  });
});

test('恶俗与人身攻击词表命中为 0', () => {
  const banned = ['死全家', '傻逼', '滚粗', '黑鬼', '支那', '死妈', 'nmsl', '脑残', '智障', '残废'];
  const hits = [];
  items.forEach((m) => {
    const text = [m.name, m.source, m.usage, m.title || '', m.note || ''].join(' ');
    banned.forEach((w) => {
      if (text.includes(w)) hits.push(`${m.id}:${w}`);
    });
  });
  assert.deepEqual(hits, []);
});
