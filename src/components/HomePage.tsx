import { ArrowRight } from 'lucide-react';
import type { BalanceChange, PatchInfo, TftSnapshot } from '../data/types';
import {
  formatDateVi,
  formatPercent,
  formatPlace,
  getLatestVerifiedCompPatchPair,
} from '../lib/compare';
import { buildHref, isPlainLeftClick, type RoutePage } from '../lib/router';
import { COMP_ENRICHMENTS } from '../data/consensusSnapshot';
import {
  buildCurrentComps,
  compareCardsDefault,
  evaluateUnifiedConsensus,
  getCardTierEvidence,
} from '../lib/consensus';
import { ChampionAvatar } from './EntityIcons';
import { PatchChangeLine } from './PatchChangeLine';

const OFFICIAL_SET19_KEY_ART =
  'https://cmsassets.rgpub.io/sanity/images/dsfx7636/news_live/c31535ee876aaaa636616f9144e49734b34fee82-1920x1080.jpg';

interface HomePageProps {
  snapshot: TftSnapshot;
  fromPatch: PatchInfo;
  toPatch: PatchInfo;
  onNavigate: (page: RoutePage, compId?: string | null) => void;
  onPresetAndGo: (fromId: string, toId: string, page: RoutePage) => void;
}

export function HomePage({
  snapshot,
  fromPatch,
  toPatch,
  onNavigate,
  onPresetAndGo,
}: HomePageProps) {
  const defaultFrom = snapshot.meta.defaultFromPatch;
  const defaultTo = snapshot.meta.defaultToPatch;

  const linkTo = (page: RoutePage, compId?: string | null) => ({
    href: buildHref(page, {
      compId,
      fromPatchId: fromPatch.id,
      toPatchId: toPatch.id,
      defaultFrom,
      defaultTo,
    }),
    onClick: (e: React.MouseEvent<HTMLAnchorElement>) => {
      if (!isPlainLeftClick(e)) return;
      e.preventDefault();
      onNavigate(page, compId);
    },
  });

  // Curated verified spotlight patch notes: 19.2b nerfs (red) + 19.2 buffs (green) + 19.2 adjust (yellow)
  const spotlightNerfs: BalanceChange[] = snapshot.balanceChanges
    .filter((c) => c.patchId === '19.2b' && c.direction === 'nerf')
    .slice(0, 2);
  const spotlightBuffs: BalanceChange[] = snapshot.balanceChanges
    .filter((c) => c.patchId === '19.2' && c.category === 'champion' && c.direction === 'buff')
    .slice(0, 2);
  const spotlightAdjust: BalanceChange[] = snapshot.balanceChanges
    .filter((c) => c.patchId === '19.2' && c.targetName === 'Lulu')
    .slice(0, 1);

  const compPatch = getLatestVerifiedCompPatchPair(snapshot).toPatchId;
  const allUnified = buildCurrentComps(snapshot, COMP_ENRICHMENTS, compPatch);
  const unifiedCompsCount = allUnified.length;
  const featuredCards = allUnified
    .map((card) => ({ card, eval: evaluateUnifiedConsensus(card, compPatch, true) }))
    .sort((a, b) => compareCardsDefault(a, b, 'all'))
    .slice(0, 6);

  const directoryItems: Array<{ page: RoutePage; title: string; meta: string; desc: string }> = [
    {
      page: 'compare',
      title: 'So sánh phiên bản',
      meta: `${snapshot.balanceChanges.length} mục Riot`,
      desc: 'Theo dõi tăng, giảm sức mạnh và biến động thứ hạng giữa bản chính với hotfix.',
    },
    {
      page: 'comps',
      title: 'Đội hình & xếp cờ',
      meta: `${unifiedCompsCount} đội hình`,
      desc: 'Xếp hạng 3 nguồn (TFTAcademy, TFT Flex, MetaTFT), kèm số liệu Tactics.Tools, bàn cờ 4×7 và đồ chủ lực.',
    },
    {
      page: 'augments',
      title: 'Lõi nâng cấp',
      meta: `${snapshot.editorialTiers192.augments.length} lõi`,
      desc: 'Tra cứu hạng Bạc, Vàng, Kim Cương theo từng vòng chọn 2-1, 3-2 và 4-2.',
    },
    {
      page: 'items',
      title: 'Trang bị',
      meta: `${Object.keys(snapshot.statsByPatch['19.2']?.items || {}).length} trang bị`,
      desc: 'Xem chỉ số trang bị ghép, Tạo Tác, Ánh Sáng, Ấn và tướng cầm hiệu quả nhất.',
    },
    {
      page: 'champions',
      title: 'Đồ theo tướng',
      meta: `${Object.keys(snapshot.dictionaries.champions).length} tướng`,
      desc: 'Tìm nhanh bộ đồ chuẩn, hiệu quả 3 sao và thay đổi cân bằng của từng tướng.',
    },
  ];

  return (
    <div className="home-page">
      {/* Editorial Hero with Crisp Official 1920x1080 Riot Set 19 Key Art */}
      <section className="hero-editorial">
        <img
          src={OFFICIAL_SET19_KEY_ART}
          alt="ĐTCL Mùa 19 — Nhạc Hội Muôn Màu"
          className="hero-art"
        />
        <div className="hero-scrim" aria-hidden="true" />
        <div className="hero-content">
          <div className="hero-meta-line mono">
            Mùa 19 · Nhạc Hội Muôn Màu · {formatDateVi(snapshot.meta.capturedAt)}
          </div>
          <h1 className="hero-title">
            Meta ĐTCL Mùa 19
            <br />
            &amp; cách xếp đội hình
          </h1>
          <p className="hero-lead">
            Tra cứu thay đổi qua từng bản vá, đội hình mạnh, sơ đồ xếp cờ 4×7 và trang bị chuẩn cho chủ lực — tổng hợp từ Riot, Tactics.Tools, TFTAcademy, TFT Flex và MetaTFT.
          </p>
          <div className="hero-actions">
            <a {...linkTo('compare')} className="btn-primary">
              Xem so sánh <ArrowRight size={16} aria-hidden="true" />
            </a>
            <a {...linkTo('comps')} className="btn-secondary">
              Xem đội hình
            </a>
          </div>
        </div>
      </section>

      {/* Main Directory Menu */}
      <section className="home-section" aria-label="Danh mục tra cứu">
        <div className="home-section-head">
          <h2>Danh mục tra cứu</h2>
        </div>
        <div className="directory-list">
          {directoryItems.map((item) => (
            <a key={item.page} {...linkTo(item.page)} className="directory-row">
              <div className="directory-main">
                <span className="directory-title">{item.title}</span>
                <span className="directory-desc">{item.desc}</span>
              </div>
              <div className="directory-side">
                <span className="directory-meta mono">{item.meta}</span>
                <ArrowRight size={16} aria-hidden="true" className="directory-arrow" />
              </div>
            </a>
          ))}
        </div>
      </section>

      {/* Two-Column Overview */}
      <section className="home-split">
        <div className="home-panel">
          <div className="home-section-head">
            <h2>Điểm nhấn cân bằng</h2>
            <button
              type="button"
              className="text-link-btn"
              onClick={() => onPresetAndGo('19.2', '19.2b', 'compare')}
            >
              Mở hotfix 19.2b <ArrowRight size={13} aria-hidden="true" />
            </button>
          </div>
          <p className="panel-note">
            <strong className="chg-inline-buff">Xanh lá: tăng</strong> ·{' '}
            <strong className="chg-inline-nerf">Đỏ: giảm</strong> ·{' '}
            <strong className="chg-inline-adjust">Vàng: chỉnh sửa</strong>
          </p>
          <ul className="chg-list home-chg-list">
            {spotlightNerfs.map((ch) => (
              <PatchChangeLine
                key={ch.id}
                line={ch.lines[0]}
                fallbackDirection={ch.direction}
                prefix={<span className="chg-prefix mono">[{ch.patchId}] {ch.targetName} — </span>}
              />
            ))}
            {spotlightBuffs.map((ch) => (
              <PatchChangeLine
                key={ch.id}
                line={ch.lines[0]}
                fallbackDirection={ch.direction}
                prefix={<span className="chg-prefix mono">[{ch.patchId}] {ch.targetName} — </span>}
              />
            ))}
            {spotlightAdjust.map((ch) => (
              <PatchChangeLine
                key={ch.id}
                line={ch.lines[0]}
                fallbackDirection={ch.direction}
                prefix={<span className="chg-prefix mono">[{ch.patchId}] {ch.targetName} — </span>}
              />
            ))}
          </ul>
        </div>

        <div className="home-panel">
          <div className="home-section-head">
            <h2>Đội hình nổi bật (3 nguồn)</h2>
            <a {...linkTo('comps')} className="text-link-btn">
              Tất cả ({unifiedCompsCount}) <ArrowRight size={13} aria-hidden="true" />
            </a>
          </div>
          <div className="featured-comp-rows">
            {featuredCards.map(({ card, eval: ev }) => {
              const tierEv = getCardTierEvidence(card, 'all', compPatch, ev, true);
              const badgeTier = tierEv.aggregateTier ?? tierEv.lowTier;
              const pillClass = badgeTier === 'D' ? 'C' : badgeTier;
              const sourceNames = [
                card.tftAcademy ? 'Academy' : null,
                card.tftFlex ? 'Flex' : null,
                card.metaTft ? 'MetaTFT' : null,
              ]
                .filter(Boolean)
                .join(' · ');
              return (
                <a
                  key={card.id}
                  {...linkTo('compDetail', card.detailCompId)}
                  className="featured-comp-row"
                  title={tierEv.tooltip}
                >
                  <span className={`tier-pill is-sm ${tierEv.subLabel ? 'is-range' : ''} tier-${pillClass}`}>
                    <span className="tier-pill-main">{tierEv.label}</span>
                    {tierEv.subLabel && <span className="tier-pill-sub">{tierEv.subLabel}</span>}
                  </span>
                  <div className="featured-comp-avatars">
                    {(card.carries.length > 0 ? card.carries : card.board).slice(0, 2).map((c) => (
                      <ChampionAvatar
                        key={c.unitId}
                        id={c.unitId}
                        champ={snapshot.dictionaries.champions[c.unitId]}
                        size="sm"
                      />
                    ))}
                  </div>
                  <div className="featured-comp-info">
                    <div className="featured-comp-name">
                      {card.name}
                      {card.aliasVi ? ` · ${card.aliasVi}` : ''}
                    </div>
                    <div className="featured-comp-sub">
                      {sourceNames || 'Chưa xếp hạng'}
                      {card.tacticsTools ? (
                        <>
                          {' '}· TT TB <span className="mono">{formatPlace(card.tacticsTools.avgPlace)}</span> · Top 4{' '}
                          <span className="mono">{formatPercent(card.tacticsTools.top4Rate)}</span>
                        </>
                      ) : card.metaTft ? (
                        <>
                          {' '}· MetaTFT TB <span className="mono">{formatPlace(card.metaTft.avgPlace)}</span>
                        </>
                      ) : (
                        <> · {card.playstyle}</>
                      )}
                    </div>
                  </div>
                  <ArrowRight size={15} className="directory-arrow" aria-hidden="true" />
                </a>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
