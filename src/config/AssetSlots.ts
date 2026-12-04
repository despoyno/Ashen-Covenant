import type { HeroId } from '../core/types';
import type { MenuTrackId } from '../systems/AudioSystem';
import dwarfBlacksmithImg from '../assets/images/shop_dwarf_blacksmith_1795947868890.jpg';
import zoneImg1 from '../assets/images/zone_plague_outskirts_1795534397808.jpg';
import zoneImg2 from '../assets/images/zone_shattered_abbey_1795534398075.jpg';
import zoneImg3 from '../assets/images/zone_ash_catacombs_1795534398066.jpg';
import zoneImg4 from '../assets/images/zone_blighted_bastion_1795534399013.jpg';
import zoneImg5 from '../assets/images/zone_void_core_1795534399433.jpg';

export type SfxSlotKey =
  | 'ui_click'
  | 'ui_hover'
  | 'menu_open'
  | 'hero_switch_paladin'
  | 'hero_switch_saint'
  | 'hero_switch_astrologer'
  | 'forge_craft'
  | 'book_slam'
  | 'shield_knock'
  | 'slash'
  | 'shoot'
  | 'hit'
  | 'crit_hit'
  | 'pickup'
  | 'level_up'
  | 'heavy_impact'
  | 'dash'
  | 'break_prop'
  | 'victory'
  | 'defeat';

/**
 * ============================================================================
 * ШАБЛОН СЛОТОВ ДЛЯ ВАШИХ КАРТИНОК И ЗВУКОВ (ASSET SLOTS TEMPLATE)
 * ============================================================================
 * После скачивания проекта положите свои файлы в папки:
 *   - Картинки: /public/assets/custom/images/...
 *   - Музыка:   /public/assets/custom/music/...
 *   - Звуки:    /public/assets/custom/sfx/...
 *
 * Затем просто замените значение `null` (или стандартный путь) на путь вида:
 *   '/assets/custom/images/my_bg.jpg'
 *   '/assets/custom/music/combat_1.mp3'
 *   '/assets/custom/sfx/click.wav'
 *
 * Поддерживаемые форматы:
 *   - Картинки: .jpg, .jpeg, .png, .webp
 *   - Аудио:    .wav, .mp3, .ogg, .m4a
 *
 * Если слот равен `null`, игра автоматически использует встроенную графику/синтез.
 * ============================================================================
 */
export const ASSET_SLOTS = {
  images: {
    /** Фон главного меню (если null — используется атмосферный шейдер с углями и пеплом) */
    mainMenuBackdrop: null as string | null,
    // Пример: mainMenuBackdrop: '/assets/custom/images/main_menu_bg.jpg',

    /** Далёкая ночная панорама в меню выбора отряда на вылазку (отражается в воде) */
    partySetupVista: '/assets/aistudio/party_choose_6597c69f.png',

    /** Фоновая карта экспедиции на экране выбора локации (zone_select) */
    campaignMapBackdrop: '/assets/aistudio/location_choose_1a5057a7.png' as string | null,

    /** Пользовательский файл магазина (если положен в /public/assets/custom/images/shop.png — подхватится автоматически) */
    shopCustomPortrait: '/assets/custom/images/shop.png' as string | null,

    /** Портрет кузнеца/торговца в кузнице Брогга (резерв, если shop.png не задан) */
    shopMerchantPortrait: dwarfBlacksmithImg as string,

    /** Превью локаций (зоны 1–5) на карте экспедиции и в архиве */
    zonePreviews: {
      1: zoneImg1,
      2: zoneImg2,
      3: zoneImg3,
      4: zoneImg4,
      5: zoneImg5,
    } as Record<number, string>,

    /** Необязательные 2D-портреты героев в UI (если null — рисуется золотой герб класса) */
    heroPortraits: {
      paladin: null,
      saint: null,
      astrologer: null,
    } as Record<HeroId, string | null>,
  },

  music: {
    /** Всего 3 композиции: меню/хаб, магазин (кузница), и бой */
    menu: {
      main_menu: '/assets/custom/music/main_menu.wav',
      shop: '/assets/custom/music/shop.wav',
    } as Record<MenuTrackId, string | null>,

    /** Встроенный резерв из public/music/, пока свои файлы ещё не закинуты в custom/music */
    menuFallback: {
      main_menu: '/music/main_menu.wav',
      shop: '/music/shop_forge.wav',
    } as Record<MenuTrackId, string | null>,

    /** Единый трек в бою (без переключений между зонами) */
    combat: '/assets/custom/music/in_game.wav' as string | null,

    /** Музыка паузы во время вылазки (если null — боевой трек просто приглушается) */
    paused: null as string | null,
  },

  sfx: {
    ui_click: null,
    ui_hover: null,
    menu_open: null,
    hero_switch_paladin: null,
    hero_switch_saint: null,
    hero_switch_astrologer: null,
    forge_craft: null,
    book_slam: null,
    shield_knock: null,
    slash: null,
    shoot: null,
    hit: null,
    crit_hit: null,
    pickup: null,
    level_up: null,
    heavy_impact: null,
    dash: null,
    break_prop: null,
    victory: null,
    defeat: null,
  } as Record<SfxSlotKey, string | null>,
};
