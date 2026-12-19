import fs from 'node:fs';
import { classifyChangeLine } from '../src/lib/classifyChangeLine.ts';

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

if (failed > 0) {
  console.error(`\n${failed} regression check(s) failed!`);
  process.exit(1);
}
console.log(`\nAll ${EXPECTATIONS.length} semantic change-line checks PASSED.`);
