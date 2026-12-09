const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const cache = new Map();
function load(file) {
  file = path.resolve(file);
  if (cache.has(file)) return cache.get(file);
  const exports = {}; cache.set(file, exports);
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
  }).outputText;
  new Function('require', 'exports', code)(id => {
    if (id.startsWith('./')) {
      const target = path.resolve(path.dirname(file), id);
      if (id.endsWith('.json')) return JSON.parse(fs.readFileSync(target, 'utf8'));
      return load(target + '.ts');
    }
    assert.ok(id.startsWith('@/data/'), `Unexpected import ${id}`);
    return load(id.slice(2) + '.ts');
  }, exports);
  return exports;
}
const { estimateProducts } = load('data/estimateProducts.ts');
const dayContent = day => ({
  region: day.region ?? '', transport: day.transport ?? '', time: day.time ?? day.duration ?? '',
  schedule: day.schedule?.trim() || [day.title, day.description, (day.places || []).map(p => `▶ ${p}`).join('\n')].filter(Boolean).join('\n'),
  breakfast: day.meals?.breakfast ?? '', lunch: day.meals?.lunch ?? '', dinner: day.meals?.dinner ?? '', hotel: day.hotel ?? '',
});
const presetContent = days => days.map(({ id, ...day }) => day);
let covered = 0;
// Every shared itinerary must be available in the estimate selector. A new
// season's data without a matching preset must fail before publication.
for (const file of fs.readdirSync('data').filter(f => f.endsWith('.ts') && f !== 'estimateProducts.ts')) {
  for (const [name, value] of Object.entries(load(`data/${file}`))) {
    if (!name.startsWith('itinerary') || !Array.isArray(value)) continue;
    const expected = value.map(dayContent);
    assert.ok(estimateProducts.some(p => JSON.stringify(presetContent(p.days)) === JSON.stringify(expected)), `${file}:${name} is missing/stale in the estimate selector`);
    covered++;
  }
}
const current = load('data/zhangjiajie-2027.ts');
for (const [stay, key] of [['3박4일','itinerary3N4D'],['4박5일','itinerary4N5D']]) {
  const matches = estimateProducts.filter(p => p.region === '장가계 2027' && p.stay === stay);
  assert.equal(matches.length, 1);
  const p = matches[0];
  assert.ok(p.productName.includes('2027'));
  assert.deepEqual(presetContent(p.days), current[key].map(dayContent));
  assert.equal(p.includes, current.includes.map(i => `• ${i.text}`).join('\n'));
  assert.equal(p.excludes, current.excludes.map(i => `• ${i.text}`).join('\n'));
  assert.equal(p.shopping, current.shopping.map(i => i.title).join(' · '));
}
assert.equal(new Set(estimateProducts.map(p => p.id)).size, estimateProducts.length);
const baekdu2027 = load('data/baekdu-2027.ts');
for (const course of baekdu2027.baekdu2027Courses) {
  const preset = estimateProducts.find(p => p.id === `baekdu-2027-${course.key}`);
  assert.ok(preset, `Missing 2027 Baekdu course ${course.key}`);
  assert.deepEqual(presetContent(preset.days), course.itinerary.map(dayContent));
}
assert.equal(estimateProducts.filter(p => p.region === '장가계').length, 2);
console.log(`PASS ${covered} shared itineraries covered; 2027 courses, flights, meals, hotels and terms match public source; legacy season retained`);
