// 节日与重要节点核心测试。运行：node --test "tests/*.test.cjs"
// 直接从 index.html 抽出农历表 + festival-core 段原样运行，不另抄代码
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const INDEX_FILE = process.env.TEST_INDEX || path.join(__dirname, '..', 'index.html');
const html = fs.readFileSync(INDEX_FILE, 'utf8');

const lunarStart = html.indexOf('const LUNAR_TABLE = [');
const lunarEnd = html.indexOf('// ==== festival-core:start');
const festMatch = html.match(/\/\/ ==== festival-core:start[\s\S]*?\/\/ ==== festival-core:end ====/);
assert.ok(lunarStart > 0 && lunarEnd > lunarStart, '找不到 LUNAR_TABLE 段');
assert.ok(festMatch, '找不到 festival-core 标记段');

// 抽出 lunar 基础函数 + festival-core 一起放进干净沙箱（不含 DOM）
const lunarSlice = html.slice(lunarStart, lunarEnd)
  .replace(/let lunarCardDate = null;[\s\S]*?function nextSpringFestival[\s\S]*?function jumpToSpringFestival[\s\S]*?\}\r?\n/,
    'function springFestivalSolar(lunarYear) { return lunarToSolar(lunarYear, 1, false, 1); }\n');

const ctx = { TextEncoder, TextDecoder, btoa, atob };
vm.runInNewContext(
  lunarSlice + '\n' + festMatch[0] + '\n' +
  'this.api = { SOLAR_TERM_NAMES, solarTermDate, nthWeekdayOfMonth, FESTIVAL_DEFS, OFFICIAL_HOLIDAY_2027, OFFICIAL_WORKDAYS_2027, ' +
  'resolveDefInYear, resolveNextDef, nextSolarTermFrom, nextUpcomingFestival, festivalsOnDate, normalizeMyDayItem, encodeMyDaysPayload, decodeMyDaysPayload, ' +
  'solarToLunar, lunarToSolar, solarWeekdayCn, LUNAR_RANGE };',
  ctx
);
const api = ctx.api;
const plain = (v) => JSON.parse(JSON.stringify(v));
const fmt = (o) => o && `${o.year}-${String(o.month).padStart(2, '0')}-${String(o.day).padStart(2, '0')}`;
const byId = (id) => {
  const d = api.FESTIVAL_DEFS.find((x) => x.id === id);
  assert.ok(d, `缺少节日定义 ${id}`);
  return d;
};

test('2027 年二十四节气全部 24 项与香港天文台官方对照表逐日一致', () => {
  const expected = [
    ['小寒', '2027-01-05'], ['大寒', '2027-01-20'], ['立春', '2027-02-04'], ['雨水', '2027-02-19'],
    ['惊蛰', '2027-03-06'], ['春分', '2027-03-21'], ['清明', '2027-04-05'], ['谷雨', '2027-04-20'],
    ['立夏', '2027-05-06'], ['小满', '2027-05-21'], ['芒种', '2027-06-06'], ['夏至', '2027-06-21'],
    ['小暑', '2027-07-07'], ['大暑', '2027-07-23'], ['立秋', '2027-08-08'], ['处暑', '2027-08-23'],
    ['白露', '2027-09-08'], ['秋分', '2027-09-23'], ['寒露', '2027-10-08'], ['霜降', '2027-10-23'],
    ['立冬', '2027-11-07'], ['小雪', '2027-11-22'], ['大雪', '2027-12-07'], ['冬至', '2027-12-22']
  ];
  expected.forEach(([name, dateStr], idx) => {
    assert.equal(api.SOLAR_TERM_NAMES[idx], name);
    assert.equal(fmt(api.solarTermDate(2027, idx)), dateStr, `2027 ${name}`);
  });
  // 跨年差异抽查：2028 清明为 4-04、冬至为 12-21
  assert.equal(fmt(api.solarTermDate(2028, 6)), '2028-04-04');
  assert.equal(fmt(api.solarTermDate(2028, 23)), '2028-12-21');
  assert.equal(api.solarTermDate(1900, 0), null);
  assert.equal(api.solarTermDate(2101, 0), null);
});

test('2027 年 16 个中国传统农历节日（含跨公历年腊月与除夕廿九）逐日核验', () => {
  const expected = [
    ['laba', '2027-01-15', '五'],
    ['xiaonian_n', '2027-01-30', '六'],
    ['xiaonian_s', '2027-01-31', '日'],
    ['eve', '2027-02-05', '五'],
    ['spring', '2027-02-06', '六'],
    ['lantern', '2027-02-20', '六'],
    ['longtaitou', '2027-03-09', '二'],
    ['term_6', '2027-04-05', '一'],
    ['dragonboat', '2027-06-09', '三'],
    ['qixi', '2027-08-08', '日'],
    ['zhongyuan', '2027-08-16', '一'],
    ['midautumn', '2027-09-15', '三'],
    ['chongyang', '2027-10-08', '五'],
    ['hanyi', '2027-10-29', '五'],
    ['xiayuan', '2027-11-12', '五'],
    ['term_23', '2027-12-22', '三']
  ];
  for (const [id, wantDate, wantDow] of expected) {
    const hits = api.resolveDefInYear(byId(id), 2027);
    assert.equal(hits.length, 1, `${id} in 2027 应恰好 1 次`);
    assert.equal(fmt(hits[0]), wantDate, `${id} 日期`);
    assert.equal(api.solarWeekdayCn(hits[0].year, hits[0].month, hits[0].day), wantDow, `${id} 星期`);
  }
  // 2027 除夕确实是腊月廿九而非三十
  const eveLunar = plain(api.solarToLunar(2027, 2, 5));
  assert.deepEqual(eveLunar, { year: 2026, month: 12, isLeap: false, day: 29 });
});

test('2027 年按星期推算的可变节日与年度节点（已移除考研与国考，无 tbd 待定项）', () => {
  assert.equal(fmt(api.resolveDefInYear(byId('mother'), 2027)[0]), '2027-05-09');
  assert.equal(fmt(api.resolveDefInYear(byId('father'), 2027)[0]), '2027-06-20');
  assert.equal(fmt(api.resolveDefInYear(byId('thanksgiving'), 2027)[0]), '2027-11-25');
  assert.equal(fmt(api.resolveDefInYear(byId('gaokao'), 2027)[0]), '2027-06-07');
  assert.equal(fmt(api.resolveDefInYear(byId('double11'), 2027)[0]), '2027-11-11');
  assert.equal(fmt(api.resolveDefInYear(byId('double12'), 2027)[0]), '2027-12-12');
  // 考研 / 国考已按用户要求移除，且不再保留任何无法确定日期的 tbd 项
  assert.equal(api.FESTIVAL_DEFS.some((x) => x.id === 'kaoyan' || x.id === 'guokao'), false);
  assert.equal(api.FESTIVAL_DEFS.some((x) => x.kind === 'tbd'), false);
});

test('动态最近节日/时间点推算：覆盖全类型、我的日子优先、自动避开除夕与春节', () => {
  // 2026-11-30 距今最近的是明天 2026-12-01 世界艾滋病日（而非只看节气的大雪）
  const next1 = api.nextUpcomingFestival(2026, 11, 30, [], ['eve', 'spring']);
  assert.equal(next1.name, '世界艾滋病日');
  assert.equal(fmt(next1), '2026-12-01');

  // 过了 12-01、在 12-02 时，动态切换为 12-04 国家宪法日；过了 12-05 切换为 12-07 大雪
  assert.equal(api.nextUpcomingFestival(2026, 12, 2, [], ['eve', 'spring']).name, '国家宪法日');
  assert.equal(api.nextUpcomingFestival(2026, 12, 5, [], ['eve', 'spring']).name, '大雪');

  // 同一天若有「我的日子」，优先级高于内置节日
  const nextMy = api.nextUpcomingFestival(2026, 11, 30, [{ name: '测试纪念日', type: 'solar', m: 12, d: 1 }], ['eve', 'spring']);
  assert.equal(nextMy.name, '测试纪念日');
  assert.equal(nextMy.source, 'my');

  // 2027-02-05 当天是除夕：不排除时返回除夕，快捷按钮排除 eve/spring 时自动顺延至下一最近节点（情人节 2027-02-14）
  assert.equal(api.nextUpcomingFestival(2027, 2, 5, [], null).id, 'eve');
  const skipSpring = api.nextUpcomingFestival(2027, 2, 5, [], ['eve', 'spring']);
  assert.equal(skipSpring.name, '情人节');
  assert.equal(fmt(skipSpring), '2027-02-14');
});

test('近期模式与农历跨年边界：2026-11-29 推算下一次节日与自定义农历生日', () => {
  assert.equal(fmt(api.resolveNextDef(byId('laba'), 2026, 11, 29)), '2027-01-15');
  assert.equal(fmt(api.resolveNextDef(byId('eve'), 2026, 11, 29)), '2027-02-05');
  assert.equal(fmt(api.resolveNextDef(byId('spring'), 2026, 11, 29)), '2027-02-06');
  assert.equal(fmt(api.resolveNextDef(byId('spring'), 2027, 2, 7)), '2028-01-26');
  const nt = api.nextSolarTermFrom(2026, 11, 29);
  assert.equal(nt.name, '大雪');
  assert.equal(fmt(nt), '2026-12-07');

  // 自定义农历小月三十收敛（2026 农历腊月只有 29 天）
  const d30 = api.resolveDefInYear({ kind: 'lunar', m: 12, d: 30 }, 2027);
  assert.equal(d30.length, 1);
  assert.equal(fmt(d30[0]), '2027-02-05');
  assert.equal(d30[0].clamped, true);
});

test('指定日期反查：同日多标签、2027 调休补班与我的日子', () => {
  // 2027-01-31 既是小年（南方）又是春节调休补班
  const hit1 = api.festivalsOnDate(2027, 1, 31, []);
  const names1 = hit1.tags.map((t) => t.text);
  assert.ok(names1.includes('小年（南方）'));
  assert.ok(names1.includes('春节调休补班'));
  assert.ok(hit1.notes.some((n) => n.includes('国办发明电')));

  // 2027-07-01 含建党节 + 香港回归纪念日
  const hit71 = api.festivalsOnDate(2027, 7, 1, []);
  const names71 = hit71.tags.map((t) => t.text);
  assert.ok(names71.includes('建党节'));
  assert.ok(names71.includes('香港回归纪念日'));

  // 2026-12-17 命中自定义农历冬月初九
  const hitMy = api.festivalsOnDate(2026, 12, 17, [{ name: '测试生日', type: 'lunar', m: 11, d: 9 }]);
  assert.ok(hitMy.tags.some((t) => t.text === '测试生日' && t.cls === 'is-myday'));
});

test('#mydays= 编解码往返与非法输入防护', () => {
  const sample = [
    { name: '农历测试', type: 'lunar', m: 11, d: 9 },
    { name: '公历纪念', type: 'solar', m: 2, d: 29 }
  ];
  const token = api.encodeMyDaysPayload(sample);
  assert.ok(/^[A-Za-z0-9_-]+$/.test(token));
  assert.deepEqual(plain(api.decodeMyDaysPayload(token)), sample);
  assert.equal(api.decodeMyDaysPayload('!!!not-base64!!!'), null);
  assert.equal(api.decodeMyDaysPayload(''), null);
  // 越界月日被过滤
  const bad = api.encodeMyDaysPayload([{ name: '坏日期', type: 'solar', m: 13, d: 40 }]);
  assert.equal(api.decodeMyDaysPayload(bad), null);
});

test('FESTIVAL_DEFS 无重复 id，1901–2100 任意年调用 resolveDefInYear 不抛异常', () => {
  const ids = new Set();
  for (const d of api.FESTIVAL_DEFS) {
    assert.ok(!ids.has(d.id), `重复 id: ${d.id}`);
    ids.add(d.id);
  }
  for (const y of [1901, 1954, 2000, 2026, 2027, 2030, 2100]) {
    for (const d of api.FESTIVAL_DEFS) {
      const hits = api.resolveDefInYear(d, y);
      assert.ok(Array.isArray(hits));
    }
  }
});
