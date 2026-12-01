import React, { useMemo, useState } from 'react';
import { ArrowLeft, BookOpen, Eye, Lock, Skull } from 'lucide-react';
import type { EnemyType, Language, SaveData } from '../core/types';
import {
  BESTIARY_ENTRIES,
  type BestiaryCategory,
  resolveBestiaryEntryView,
} from '../core/BestiaryCatalog';
import { t } from '../i18n/translations';

interface BestiaryViewProps {
  save: SaveData;
  onClose: () => void;
  onUiClick: () => void;
  onUiHover: () => void;
}

type CategoryFilter = 'all' | BestiaryCategory;

export const BestiaryView: React.FC<BestiaryViewProps> = ({
  save,
  onClose,
  onUiClick,
  onUiHover,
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
    <div className="fixed inset-0 z-20 flex flex-col justify-between bg-[#0c0a09] p-4 md:p-7 text-[#e8decb]">
      {/* Header */}
      <header className="mx-auto flex w-full max-w-[1160px] flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            onMouseEnter={onUiHover}
            onClick={() => {
              onUiClick();
              onClose();
            }}
            className="df-btn-iron flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs md:text-sm font-medium transition-all"
          >
            <ArrowLeft className="h-4 w-4 text-[#c89d54]" />
            <span>{t(lang, 'backToHub')}</span>
          </button>
          <div className="flex items-center gap-2.5">
            <BookOpen className="h-5 w-5 text-[#d9b574]" />
            <h2 className="font-display text-xl md:text-2xl font-bold text-[#efe4cf]">
              {t(lang, 'bestiaryTitle')}
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-2.5 text-xs text-[#cfc3ae]">
          <span className="rounded border border-[#7c5f35]/45 bg-[#17120e] px-3 py-1 font-mono-num text-[#e6be72]">
            {discoveredCount} / {entries.length}
          </span>
        </div>
      </header>

      {/* Main Split View */}
      <main className="mx-auto my-4 grid min-h-0 w-full max-w-[1160px] flex-1 grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left Entry List & Filters */}
        <aside className="df-panel flex min-h-0 flex-col rounded-xl p-3 lg:col-span-5">
          <div className="mb-3 flex flex-wrap gap-1.5 border-b border-[#7c5f35]/30 pb-3">
            {filterTabs.map((tab) => (
              <button
                key={tab.id}
                onMouseEnter={onUiHover}
                onClick={() => {
                  onUiClick();
                  setFilter(tab.id);
                }}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-all ${
                  filter === tab.id ? 'df-btn-brass font-bold' : 'df-btn-iron'
                }`}
              >
                {t(lang, tab.labelKey)}
              </button>
            ))}
          </div>

          <div className="flex-1 space-y-1.5 overflow-y-auto pr-1">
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
                  className={`flex w-full items-center justify-between gap-2 rounded-lg border px-3.5 py-2.5 text-left transition-colors ${
                    isSelected
                      ? 'border-[#d9b574] bg-[#2a2014] text-[#f2e6cf]'
                      : 'border-[#5e472d]/30 bg-[#120f0d] text-[#a89b87] hover:border-[#b88f4c]/55'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    {entry.discovered ? (
                      <Skull
                        className={`h-4 w-4 shrink-0 ${
                          entry.category === 'boss'
                            ? 'text-[#d9616b]'
                            : entry.category === 'miniboss'
                            ? 'text-[#d9a154]'
                            : 'text-[#9e917d]'
                        }`}
                      />
                    ) : (
                      <Lock className="h-4 w-4 shrink-0 text-[#5e5243]" />
                    )}
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold">
                        {entry.discovered ? t(lang, entry.titleKey) : '???'}
                      </div>
                      <div className="text-[11px] text-[#8f826e]">
                        {t(
                          lang,
                          entry.category === 'boss'
                            ? 'bestiaryBosses'
                            : entry.category === 'miniboss'
                            ? 'bestiaryMiniBosses'
                            : 'bestiaryMobs'
                        )}{' '}
                        · {entry.unlockedTraitCount}/{entry.totalTraitCount}
                      </div>
                    </div>
                  </div>
                  <span className="shrink-0 font-mono-num text-xs text-[#cfc3ae]">
                    {entry.discovered ? `${entry.kills}` : '—'}
                  </span>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Right Detail Panel */}
        <section className="df-panel flex min-h-0 flex-col justify-between rounded-xl p-5 md:p-6 lg:col-span-7 overflow-y-auto">
          {activeEntry && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#7c5f35]/30 pb-4">
                <div>
                  <div className="text-[11px] uppercase tracking-[0.2em] text-[#c89d54] font-semibold">
                    {t(
                      lang,
                      activeEntry.category === 'boss'
                        ? 'bestiaryBosses'
                        : activeEntry.category === 'miniboss'
                        ? 'bestiaryMiniBosses'
                        : 'bestiaryMobs'
                    )}
                  </div>
                  <h3 className="mt-1 font-display text-2xl md:text-3xl font-bold text-[#efe4cf]">
                    {activeEntry.discovered ? t(lang, activeEntry.titleKey) : '???'}
                  </h3>
                </div>

                <div className="flex items-center gap-2 font-mono-num text-xs">
                  <span className="rounded border border-[#7c5f35]/45 bg-[#15110d] px-2.5 py-1 text-[#d8ab5d]">
                    {t(lang, 'bestiaryKills')}: {activeEntry.kills}
                  </span>
                  <span className="rounded border border-[#7c5f35]/45 bg-[#15110d] px-2.5 py-1 text-[#bdb09c]">
                    <Eye className="mr-1 inline h-3.5 w-3.5 text-[#c89d54]" />
                    {activeEntry.unlockedTraitCount}/{activeEntry.totalTraitCount}
                  </span>
                </div>
              </div>

              {/* Zones */}
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="text-[#8f826e] mr-1">{t(lang, 'bestiaryZones')}:</span>
                {activeEntry.zones.map((zid) => (
                  <span
                    key={zid}
                    className="rounded border border-[#5e472d]/45 bg-[#15110d] px-2 py-0.5 text-[#cfc3ae]"
                  >
                    {zid}. {t(lang, `zone_${zid}`)}
                  </span>
                ))}
              </div>

              {/* Lore */}
              <div className="rounded-lg border border-[#5e472d]/40 bg-[#120f0d] p-4">
                <p className="text-sm leading-relaxed text-[#cfc3ae]">
                  {activeEntry.discovered ? activeEntry.lore : '???'}
                </p>
              </div>

              {/* Traits / Combat Phases */}
              <div className="space-y-3">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-[#c89d54]">
                  {t(lang, 'bestiaryTraitsTitle')}
                </h4>

                {phaseOrder.map((phaseKey) => {
                  const phaseTraits = activeEntry.traits.filter((tr) => tr.phase === phaseKey);
                  if (phaseTraits.length === 0) return null;
                  return (
                    <div key={phaseKey} className="space-y-2">
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-[#9e917d]">
                        {t(lang, `bestiaryPhase_${phaseKey}`)}
                      </div>
                      <div className="grid grid-cols-1 gap-2">
                        {phaseTraits.map((tr) => (
                          <div
                            key={tr.id}
                            className={`rounded-lg border p-3 ${
                              tr.unlocked
                                ? 'border-[#8e6f41]/60 bg-[#18130e]'
                                : 'border-[#3d3022]/50 bg-[#100d0b]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={`text-sm font-semibold ${
                                  tr.unlocked ? 'text-[#f0dcb4]' : 'text-[#736759]'
                                }`}
                              >
                                {tr.unlocked ? tr.title : '???'}
                              </span>
                              {!tr.unlocked && <Lock className="h-3.5 w-3.5 text-[#665a4c]" />}
                            </div>
                            <p
                              className={`mt-1 text-xs leading-relaxed ${
                                tr.unlocked ? 'text-[#bdb09c]' : 'text-[#665a4c]'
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

          <div className="mt-4 border-t border-[#7c5f35]/25 pt-3 text-xs text-[#8f826e]">
            {t(lang, 'bestiaryHint')}
          </div>
        </section>
      </main>
    </div>
  );
};
