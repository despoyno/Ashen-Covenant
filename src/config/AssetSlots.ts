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
    partySetupVista: '/assets/aistudio/Gemini_Generated_Image_g416pig416pig416_73df9106.jpg',

    /** Портрет кузнеца/торговца в кузнице Брогга */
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
    /** Музыкальные темы экранов меню и хаба */
    menu: {
      main_menu: '/music/main_menu.wav',
      prep_hub: '/music/prep_hub.wav',
      party_setup: '/music/party_setup.wav',
      shop_forge: '/music/shop_forge.wav',
      archive_map: '/music/archive_map.wav',
    } as Record<MenuTrackId, string | null>,

    /** Музыка боя по зонам 1–5 (если null — звучит встроенный оркестровый синт) */
    combatByZone: {
      1: null,
      2: null,
      3: null,
      4: null,
      5: null,
    } as Record<number, string | null>,

    /** Музыка паузы во время вылазки (если null — тихий эмбиент паузы) */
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
