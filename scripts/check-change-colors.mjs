import fs from 'node:fs';
import { aggregateChangeDirection, classifyChangeLine } from '../src/lib/classifyChangeLine.ts';

const snapshot = JSON.parse(fs.readFileSync('src/data/snapshot.json', 'utf8'));

const EXPECTATIONS = [
  ['Giáp Tay Seeker', 'Giáp & Kháng Phép: 10 → 15', 'buff'],
  ['Dị Vật Tai Ương', 'Giá Trị Lá Chắn Được Chuyển Hóa: 40% → 50%', 'buff'],
  ['True Damage', 'Mặt B:: Phạt khi Thua: 20% → 10%', 'buff'],
  ['True Damage', 'Mặt B:: Hào Nhoáng mỗi trận Thua: 20 → 22', 'buff'],
  ['Twisted Fate', '4-of-a-kind Cashouts: 2x 4-costs → 1x 4-cost + 1x 3-cost', 'nerf'],
  ['Twisted Fate', 'Phần Thưởng Ngũ Quý: 2 Twisted Fate + 1 Gói Trang Bị Thành Phần + 5 Vàng → 1 Twisted Fate + 1 Gói Trang Bị Thành Phần + 12 Vàng', 'adjust'],
  ['Yuumi', 'Tỉ Lệ Đổ Sụp Diện Rộng: 45% lượng sát thương → 45% lượng sát thương', 'adjust'],
  ['Lillia', 'Hồi máu: 305/375/575/775 SMPT → 330/400/600/800 SMPT', 'buff'],
  ['Annie', 'Lá Chắn của Annie: 325/375/525 SMPT → 300/350/475 SMPT', 'nerf'],
  ['Jax', 'Sát Thương Đòn Đánh Cường Hóa Kỹ Năng của Jax: 200/300/480 SMPT → 190/285/450 SMPT', 'nerf'],
  ['Aurora', 'Tầm Nhảy Kỹ Năng Tối Đa: 10 ô → 4 ô', 'nerf'],
  ['Heartsteel Nhạc Hội Muôn Màu', 'Damage Mitigated Requirement: 150,000 → 130,000', 'buff'],
  ['Heartsteel Nhạc Hội Muôn Màu', 'Physical Damage Required: 175,000 → 125,000', 'buff'],
  ['Heartsteel Nhạc Hội Muôn Màu', 'Double Up Requirements: Magic Damage Required: 50,000 → 100,000', 'nerf'],
  ['K/DA', '3-Star Level Mana Reduction: 10% → 8%', 'nerf'],
  ['Aphelios', 'Mana: 40/180 → 50/180', 'buff'],
  ['Varus', 'Năng lượng cơ bản: 30/70 → 30/65', 'buff'],
  ['Ấn Phi Thường', 'Mana Per 1% HP: 10 → 15', 'nerf'],
  ['Vòng Kỳ Ngộ Khai Cuộc', 'Số vòng đấu để nhận tướng: 2 → 3', 'nerf'],
  ['Song Kiếm Tai Ương', '200/200/300/400/500/600/600/600 → 175/175/275/375/475/575/575/575', 'nerf'],
  ['Lulu', 'Sát thương hiệu ứng đòn đánh từ Biến Hóa giờ được tính chính xác theo hệ số hiệu quả đòn đánh của các tướng khác.', 'adjust'],
];

let failed = 0;
for (const [target, needle, expected] of EXPECTATIONS) {
  const entry = snapshot.balanceChanges.find(
    (c) => c.targetName === target && c.lines.some((l) => l === needle),
  );
  if (!entry) {
    console.error('MISSING IN SNAPSHOT:', target, needle);
    failed++;
    continue;
  }
  const actual = classifyChangeLine(needle, entry.direction);
  const ok = actual === expected;
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'} [${target}] ${actual} (expected ${expected}) :: ${needle.replace(/::+/g, ':')}`);
}

// Snapshot-level stored direction & duplicate-suppression regressions (Randuin, Makeshift II, Cloning, etc.)
function assertCheck(label, actual, expected) {
  const ok = actual === expected;
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${label}: ${actual} (expected ${expected})`);
}

const randuin = snapshot.balanceChanges.find((c) => c.patchId === '19.2' && c.targetId === 'DA_RanduinsOmenAugment');
assertCheck('snapshot DA_RanduinsOmenAugment stored direction === buff', randuin?.direction, 'buff');
assertCheck('snapshot DA_RanduinsOmenAugment line === buff', randuin ? classifyChangeLine(randuin.lines[0], randuin.direction) : null, 'buff');

const makeshiftEntries = snapshot.balanceChanges.filter((c) => c.patchId === '19.2' && c.targetId === 'DA_MakeshiftArmorII');
const makeshiftStat = makeshiftEntries.find((c) => c.lines.some((l) => /50\s*→\s*55/.test(l)));
const makeshiftScope = makeshiftEntries.find((c) => c.lines.some((l) => /không phải tướng/i.test(l)));
assertCheck('snapshot DA_MakeshiftArmorII 50->55 stored direction === buff', makeshiftStat?.direction, 'buff');
assertCheck('snapshot DA_MakeshiftArmorII 50->55 line === buff', makeshiftStat ? classifyChangeLine(makeshiftStat.lines[0], makeshiftStat.direction) : null, 'buff');
assertCheck('snapshot DA_MakeshiftArmorII applicability extension retained as adjust', makeshiftScope?.direction, 'adjust');

const cloningEntries = snapshot.balanceChanges.filter((c) => c.patchId === '19.2' && c.targetId === 'DA_Cloning');
assertCheck('snapshot DA_Cloning has exactly 1 entry (no bare duplicate)', cloningEntries.length, 1);
assertCheck('snapshot DA_Cloning stored direction === adjust', cloningEntries[0]?.direction, 'adjust');
assertCheck('snapshot DA_Cloning retains substantive line', /tướng nhiều vàng/i.test(cloningEntries[0]?.lines?.[0] || ''), true);

assertCheck('snapshot Giáp Tay Seeker stored direction === buff', snapshot.balanceChanges.find((c) => c.patchId === '19.2' && c.targetName === 'Giáp Tay Seeker')?.direction, 'buff');
assertCheck('snapshot Dị Vật Tai Ương stored direction === buff', snapshot.balanceChanges.find((c) => c.patchId === '19.2' && c.targetName === 'Dị Vật Tai Ương')?.direction, 'buff');
assertCheck('snapshot True Damage 19.2 stored direction === buff', snapshot.balanceChanges.find((c) => c.patchId === '19.2' && c.targetName === 'True Damage')?.direction, 'buff');
assertCheck('snapshot Twisted Fate 19.1d 4-of-a-kind stored direction === nerf', snapshot.balanceChanges.find((c) => c.patchId === '19.1d' && c.targetName === 'Twisted Fate' && c.lines.some((l) => /4-of-a-kind/i.test(l)))?.direction, 'nerf');

// Shared aggregateChangeDirection policy checks
assertCheck('aggregate mixed buff+nerf -> adjust', aggregateChangeDirection(['Giáp: 30 → 40', 'Sát thương: 100 → 80']), 'adjust');
assertCheck('aggregate bugfix+buff -> buff', aggregateChangeDirection(['Đã sửa lỗi hiển thị.', 'Giáp và Kháng Phép Nhận Được: 33 → 40']), 'buff');
assertCheck('aggregate preserves explicit new', aggregateChangeDirection(['Nội dung mới'], 'new'), 'new');
assertCheck('aggregate preserves explicit bugfix', aggregateChangeDirection(['Giáp: 30 → 40'], 'bugfix'), 'bugfix');

// R2: plus-variant target IDs, Promised Protection nerf, Management Track+ buff, and zero identical augment duplicates
const promised = snapshot.balanceChanges.find((c) => c.patchId === '19.2' && c.targetId === 'DA_PromisedProtection');
assertCheck('snapshot DA_PromisedProtection stored direction === nerf', promised?.direction, 'nerf');
assertCheck('snapshot DA_PromisedProtection line === nerf', promised ? classifyChangeLine(promised.lines[0], promised.direction) : null, 'nerf');
assertCheck('EN Bonus Mana Gained 20% -> 15% === nerf', classifyChangeLine('Bonus Mana Gained: 20% → 15%', 'adjust'), 'nerf');

const mgmtPlus = snapshot.balanceChanges.find((c) => c.patchId === '19.2' && c.targetId === 'DA_Augment19_Manager_ManagementTrackPlus');
assertCheck('snapshot Management Track+ maps to DA_Augment19_Manager_ManagementTrackPlus', Boolean(mgmtPlus), true);
assertCheck('snapshot Management Track+ retains literal + in title', mgmtPlus?.targetName, 'Tiến Trình Quản Lý+');
assertCheck('snapshot Management Track+ stored direction === buff', mgmtPlus?.direction, 'buff');
assertCheck('snapshot Management Track+ line === buff', mgmtPlus ? classifyChangeLine(mgmtPlus.lines[0], mgmtPlus.direction) : null, 'buff');
assertCheck('EN Gold Required for Cashout 25 -> 20 === buff', classifyChangeLine('Gold Required for Cashout: 25 → 20', 'adjust'), 'buff');
assertCheck('no wrong base DA_Augment19_Manager_ManagementTrack entry for 25->20', snapshot.balanceChanges.some((c) => c.patchId === '19.2' && c.targetId === 'DA_Augment19_Manager_ManagementTrack'), false);

const epochBase = snapshot.balanceChanges.filter((c) => c.patchId === '19.2' && c.targetId === 'DA_Epoch');
const epochPlus = snapshot.balanceChanges.filter((c) => c.patchId === '19.2' && c.targetId === 'DA_EpochPlus');
assertCheck('snapshot Kỷ Nguyên (DA_Epoch) count === 1', epochBase.length, 1);
assertCheck('snapshot Kỷ Nguyên+ (DA_EpochPlus) count === 1', epochPlus.length, 1);
assertCheck('snapshot Kỷ Nguyên+ retains literal + in title', epochPlus[0]?.targetName, 'Kỷ Nguyên+');

const kdaPlus = snapshot.balanceChanges.find((c) => c.patchId === '19.2' && c.targetId === 'DA_19_KDAPrismaticTourPlus');
assertCheck('snapshot K/DA Nhạc Hội Muôn Màu+ maps to Plus ID', kdaPlus?.targetName, 'K/DA Nhạc Hội Muôn Màu+');

// Verify no two known augment entries share identical (patchId, targetId, lines)
const seenAugKeys = new Set();
let dupKnownAug = false;
for (const c of snapshot.balanceChanges) {
  if (c.category !== 'augment' || !c.targetId) continue;
  const k = `${c.patchId}|${c.targetId}|${JSON.stringify(c.lines)}`;
  if (seenAugKeys.has(k)) dupKnownAug = true;
  seenAugKeys.add(k);
}
assertCheck('snapshot has zero duplicate identical known augment entries', dupKnownAug, false);

if (failed > 0) {
  console.error(`\n${failed} regression check(s) failed!`);
  process.exit(1);
}
console.log(`\nAll ${EXPECTATIONS.length + 30} semantic & snapshot change-line checks PASSED.`);
