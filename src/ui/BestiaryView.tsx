import React, { useMemo, useState } from 'react';
import { ArrowLeft, BookOpen, Eye, Lock, Skull } from 'lucide-react';
import type { EnemyType, Language, SaveData } from '../core/types';
import {
  BESTIARY_ENTRIES,
  type BestiaryCategory,
  resolveBestiaryEntryView,
} from '../core/BestiaryCatalog';
import { t } from '../i18n/translations';
import { ClairObscurAtmosphere } from './ClairObscurAtmosphere';

interface BestiaryViewProps {
  save: SaveData;
  onClose: () => void;
  onUiClick: () => void;
  onUiHover: () => void;
  backLabel?: string;
}

type CategoryFilter = 'all' | BestiaryCategory;

export const BestiaryView: React.FC<BestiaryViewProps> = ({
  save,
  onClose,
  onUiClick,
  onUiHover,
  backLabel,
}) => {
  const lang: Language = save.language;
  const [filter, setFilter] = useState<CategoryFilter>('all');
  const [selectedId, setSelectedId] = useState<EnemyType>(BESTIARY_ENTRIES[0].id);

  const entries = useMemo(
    () =>
      BESTIARY_ENTRIES.map((def) =>
        resolveBestiaryEntryView(def, save.bestiary?.[def.id], lang)
      ),
    [save.bestiary, lang]
  );

  const filtered = useMemo(() => {
    if (filter === 'all') return entries;
    return entries.filter((e) => e.category === filter);
  }, [entries, filter]);

  const activeEntry =
    filtered.find((e) => e.id === selectedId) ??
    entries.find((e) => e.id === selectedId) ??
    filtered[0] ??
    entries[0];

  const discoveredCount = entries.filter((e) => e.discovered).length;

  const filterTabs: Array<{ id: CategoryFilter; labelKey: string }> = [
    { id: 'all', labelKey: 'bestiaryAll' },
    { id: 'mob', labelKey: 'bestiaryMobs' },
    { id: 'miniboss', labelKey: 'bestiaryMiniBosses' },
    { id: 'boss', labelKey: 'bestiaryBosses' },
  ];

  const phaseOrder: Array<'ability' | 'phase1' | 'phase2'> = ['ability', 'phase1', 'phase2'];

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between overflow-hidden bg-[#060506] p-5 md:p-8 text-[#ebe0cb]">
      <ClairObscurAtmosphere subtle />

      {/* Header */}
      <header className="relative z-10 mx-auto w-full max-w-[1160px]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-4">
            <button
              data-pad-back="true"
              onMouseEnter={onUiHover}
              onClick={() => {
                onUiClick();
                onClose();
              }}
              className="co-btn-ghost flex items-center gap-2 px-3.5 py-2 font-display text-xs tracking-[0.16em] uppercase transition-all whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5 text-[#d4b67d]" />
              <span>{backLabel ?? t(lang, 'backToHub')}</span>
            </button>
            <div className="flex items-center gap-2.5">
              <BookOpen className="h-4 w-4 text-[#d4b67d]" />
              <h2 className="co-title-gold font-display text-xl md:text-2xl font-bold tracking-[0.12em] uppercase">
                {t(lang, 'bestiaryTitle')}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs text-[#cbbca4]">
            <span className="font-mono-num tracking-wider text-[#e9cb8c]">
              {discoveredCount} / {entries.length}
            </span>
          </div>
        </div>
        <div className="co-rule mt-3.5 w-full opacity-65" />
      </header>

      {/* Main Split View */}
      <main className="relative z-10 mx-auto my-4 grid min-h-0 w-full max-w-[1160px] flex-1 grid-cols-1 gap-5 lg:grid-cols-12 items-stretch">
        {/* Left Entry List & Filters */}
        <aside className="co-panel flex min-h-0 flex-col p-4 lg:col-span-5">
          <div data-pad-tab-group="true" className="mb-3 flex flex-wrap gap-1.5 border-b border-[#c7ab76]/20 pb-3">
            {filterTabs.map((tab) => {
              const active = filter === tab.id;
              return (
                <button
                  key={tab.id}
                  data-pad-tab-active={active ? 'true' : 'false'}
                  onMouseEnter={onUiHover}
                  onClick={() => {
                    onUiClick();
                    setFilter(tab.id);
                  }}
                  className={`px-3 py-1.5 font-display text-[11px] tracking-[0.14em] uppercase whitespace-nowrap shrink-0 transition-all ${
                    active ? 'co-btn-gold font-bold' : 'co-btn-ghost'
                  }`}
                >
                  {t(lang, tab.labelKey)}
                </button>
              );
            })}
          </div>

          <div data-ui-scroll className="flex-1 space-y-1.5 overflow-y-auto pr-1">
            {filtered.map((entry) => {
              const isSelected = activeEntry?.id === entry.id;
              return (
                <button
                  key={entry.id}
                  onMouseEnter={onUiHover}
                  onClick={() => {
                    onUiClick();
                    setSelectedId(entry.id);
                  }}
                  className={`relative flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left transition-all ${
                    isSelected ? 'co-card co-card-active text-[#f6ead3]' : 'co-card text-[#b8aa93]'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    {entry.discovered ? (
                      <Skull
                        className={`h-4 w-4 shrink-0 ${
                          entry.category === 'boss'
                            ? 'text-[#de626d]'
                            : entry.category === 'miniboss'
                            ? 'text-[#dfb567]'
                            : 'text-[#9e917d]'
                        }`}
                      />
                    ) : (
                      <Lock className="h-4 w-4 shrink-0 text-[#5e5243]" />
                    )}
                    <div className="min-w-0">
                      <div className="truncate font-display text-sm tracking-wide">
                        {entry.discovered ? t(lang, entry.titleKey) : '???'}
                      </div>
                      <div className="text-xs text-[#8f826e]">
                        {t(
                          lang,
                          entry.category === 'boss'
                            ? 'bestiaryBosses'
                            : entry.category === 'miniboss'
                            ? 'bestiaryMiniBosses'
                            : 'bestiaryMobs'
                        )}{' '}
                        · <span className="font-mono-num">{entry.unlockedTraitCount}/{entry.totalTraitCount}</span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono-num text-xs text-[#d7cab4]">
                      {entry.discovered ? `${entry.kills}` : '—'}
                    </span>
                    {isSelected && <span className="h-1.5 w-1.5 rotate-45 bg-[#d6b676]" />}
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Right Detail Panel */}
        <section
          data-ui-scroll
          className="co-panel flex min-h-0 flex-col justify-between p-5 md:p-6 lg:col-span-7 overflow-y-auto"
        >
          {activeEntry && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#c7ab76]/22 pb-4">
                <div>
                  <div className="font-display text-[11px] uppercase tracking-[0.26em] text-[#d4b67d]">
                    {t(
                      lang,
                      activeEntry.category === 'boss'
                        ? 'bestiaryBosses'
                        : activeEntry.category === 'miniboss'
                        ? 'bestiaryMiniBosses'
                        : 'bestiaryMobs'
                    )}
                  </div>
                  <h3 className="co-title-gold mt-1 font-display text-2xl md:text-3xl font-bold tracking-wide">
                    {activeEntry.discovered ? t(lang, activeEntry.titleKey) : '???'}
                  </h3>
                </div>

                <div className="flex items-center gap-3 font-mono-num text-xs text-[#d6c9b2]">
                  <span>
                    {t(lang, 'bestiaryKills')}:{' '}
                    <strong className="text-[#f0d191]">{activeEntry.kills}</strong>
                  </span>
                  <span className="h-3 w-px bg-[#c7ab76]/35" />
                  <span className="flex items-center gap-1 text-[#cbbca4]">
                    <Eye className="h-3.5 w-3.5 text-[#d4b67d]" />
                    {activeEntry.unlockedTraitCount}/{activeEntry.totalTraitCount}
                  </span>
                </div>
              </div>

              {/* Zones (inline editorial metadata, no pills) */}
              <div className="text-xs leading-relaxed text-[#cbbca4]">
                <span className="font-display uppercase tracking-[0.14em] text-[#9b8d77] mr-2">
                  {t(lang, 'bestiaryZones')}:
                </span>
                {activeEntry.zones.map((zid) => `${zid}. ${t(lang, `zone_${zid}`)}`).join(' · ')}
              </div>

              {/* Lore */}
              <div className="border-t border-b border-[#c7ab76]/18 bg-[#0b0909]/80 px-4 py-3.5">
                <p className="font-sans-body text-base italic leading-relaxed text-[#d9ceb9]">
                  {activeEntry.discovered ? activeEntry.lore : '???'}
                </p>
              </div>

              {/* Traits / Combat Phases */}
              <div className="space-y-3">
                <h4 className="font-display text-xs uppercase tracking-[0.2em] text-[#d4b67d]">
                  {t(lang, 'bestiaryTraitsTitle')}
                </h4>

                {phaseOrder.map((phaseKey) => {
                  const phaseTraits = activeEntry.traits.filter((tr) => tr.phase === phaseKey);
                  if (phaseTraits.length === 0) return null;
                  return (
                    <div key={phaseKey} className="space-y-2">
                      <div className="font-display text-[11px] uppercase tracking-[0.16em] text-[#9e917d]">
                        {t(lang, `bestiaryPhase_${phaseKey}`)}
                      </div>
                      <div className="grid grid-cols-1 gap-2">
                        {phaseTraits.map((tr) => (
                          <div
                            key={tr.id}
                            className={`border px-3.5 py-3 ${
                              tr.unlocked
                                ? 'border-[#c7ab76]/36 bg-[#110e0c]/90'
                                : 'border-[#c7ab76]/12 bg-[#0a0808]/80'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={`font-display text-sm tracking-wide ${
                                  tr.unlocked ? 'text-[#f3e1b9]' : 'text-[#6e6355]'
                                }`}
                              >
                                {tr.unlocked ? tr.title : '???'}
                              </span>
                              {!tr.unlocked && <Lock className="h-3.5 w-3.5 text-[#5e5244]" />}
                            </div>
                            <p
                              className={`mt-1 text-sm leading-relaxed ${
                                tr.unlocked ? 'text-[#c4b69f]' : 'text-[#5e5244]'
                              }`}
                            >
                              {tr.unlocked ? tr.desc : '???'}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="mt-5 border-t border-[#c7ab76]/18 pt-3 text-xs italic text-[#968976]">
            {t(lang, 'bestiaryHint')}
          </div>
        </section>
      </main>
    </div>
  );
};
