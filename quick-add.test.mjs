// Run with: node --test
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';

// index.html has no modules, so the functions under test are cut out of the page.
const html = readFileSync(new URL('./index.html',import.meta.url),'utf8');
const take = name => html.match(new RegExp('^  (?:function ' + name + '\\([\\s\\S]*?\\n  }|const ' + name + ' = .*)$','m'))[0];
const source = ['pad','dayKey','timeKey','fromDay','startOfDay','today','addDays','submittedDate','parseQuickLine','parseQuickAdd','parseImport'].map(take).join('\n');
const {parseQuickAdd,dayKey,addDays,today,parseImport} = new Function('selected','state',source + '\nreturn {parseQuickAdd,dayKey,addDays,today,parseImport};')(new Date(2027,0,15),{calendars:[]});

const local = value => {
  const date = new Date(value);
  return dayKey(date) + ' ' + date.toTimeString().slice(0,5);
};
const read = text => parseQuickAdd(text).map(row => row.error || [local(row.event.start),local(row.event.end),row.event.title].join('|'));

test('dates apply to the lines below, or only to their own line', () => {
  assert.deepEqual(read('08:00 A\n1/20（三）\n06:30-07:15 起床、盥洗\n\n2027/1/21 09:00 B\n21:30 熄燈\n2028年2月29日\n10:00 C'),[
    '2027-01-15 08:00|2027-01-15 08:00|A',
    '2027-01-20 06:30|2027-01-20 07:15|起床、盥洗',
    '2027-01-21 09:00|2027-01-21 09:00|B',
    '2027-01-20 21:30|2027-01-20 21:30|熄燈',
    '2028-02-29 10:00|2028-02-29 10:00|C',
  ]);
  assert.deepEqual(read('1/20\n08:00 A\n2028-01-20\n08:00 B\n1/21\n08:00 C').map(row => row.slice(0,10)),['2027-01-20','2028-01-20','2028-01-21']);
  const tomorrow = dayKey(addDays(today(),1));
  assert.deepEqual(read('明天 14:00-15:00 開會'),[tomorrow + ' 14:00|' + tomorrow + ' 15:00|開會']);
});

test('separators, full-width text, overnight events and Excel columns', () => {
  for (const line of ['6:30-7:15 A','06:30 – 07:15 A','06:30~07:15 A','06:30至07:15 A','０６：３０－０７：１５　A','06:30\t07:15\tA']) {
    assert.deepEqual(read(line),['2027-01-15 06:30|2027-01-15 07:15|A'],line);
  }
  assert.deepEqual(read('23:00-01:00 （晚）：Ａ'),['2027-01-15 23:00|2027-01-16 01:00|（晚）：Ａ']);
  assert.deepEqual(read('2027/1/20\t06:30\t07:15\tA\r\n\t08:00\t\tB'),['2027-01-20 06:30|2027-01-20 07:15|A','2027-01-20 08:00|2027-01-20 08:00|B']);
});

test('a leading dash starts when the event above ends', () => {
  assert.deepEqual(read('1/20\n09:00-10:00 A\n-10:30 B\n\n－11:00 C'),[
    '2027-01-20 09:00|2027-01-20 10:00|A',
    '2027-01-20 10:00|2027-01-20 10:30|B',
    '2027-01-20 10:30|2027-01-20 11:00|C',
  ]);
  assert.deepEqual(read('1/20 23:00-01:00 A\n-02:00 B')[1],'2027-01-21 01:00|2027-01-21 02:00|B');
  // No event above, no end time above, a new date, or an unreadable line above.
  for (const text of ['-10:30 B','09:00 A\n-10:30 B','09:00-10:00 A\n1/21\n-10:30 B','09:00-10:00 A\n1/21 -10:30 B','08:00-09:00 A\n旅行\n-10:30 B']) {
    assert.equal(read(text).at(-1),'找不到上一項的結束時間',text);
  }
  assert.equal(read('09:00-10:00 A\n-10:30-11:00 B').at(-1),'結束時間無效');
});

test('lines it cannot read are reported, never guessed', () => {
  for (const line of ['1/20 旅行','20/1 09:00 A','2027-02-29','25:00 A','09:00-24:00 A','09:00-10 A','09:00-10:00:00 A','6:30:00 A','09:00','09:00 ' + 'A'.repeat(101)]) {
    assert.equal(typeof parseQuickAdd(line)[0].error,'string',line);
  }
});

test('favorites in a JSON import are optional, trimmed and checked', () => {
  const favorites = value => parseImport({version:1,calendars:[],events:[],favorites:value}).favorites;
  assert.deepEqual(favorites(undefined),[]);
  assert.deepEqual(favorites(['A',' A ','B']),['A','B']);
  for (const value of ['A',[1],[' ']]) assert.throws(() => favorites(value),/收藏名稱/);
});
