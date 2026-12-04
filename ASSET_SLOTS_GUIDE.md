# Шаблон замены картинок и звуков (Asset Template Guide)

После скачивания проекта вы можете легко поместить свои изображения и аудиофайлы в любую область игры без правки логики.

## 1. Куда класть файлы
- **Картинки** (`.jpg`, `.png`, `.webp`): `public/assets/custom/images/`
- **Музыка** (`.wav`, `.mp3`, `.ogg`): `public/assets/custom/music/`
- **Звуковые эффекты** (`.wav`, `.mp3`, `.ogg`): `public/assets/custom/sfx/`

Всё, что лежит внутри `public/`, доступно в игре по пути без префикса `public` (например, `public/assets/custom/images/bg.jpg` -> `'/assets/custom/images/bg.jpg'`).

## 2. Где подключать слоты
Откройте один файл: **`src/config/AssetSlots.ts`**.

### Слоты картинок (`ASSET_SLOTS.images`)
| Слот | Область в игре |
|---|---|
| `mainMenuBackdrop` | Фон главного меню (если `null`, отображается шейдер с пеплом и углями) |
| `partySetupVista` | Далёкий ночной пейзаж с отражением в воде на экране выбора отряда |
| `shopMerchantPortrait` | Портрет в Кузнице Брогга |
| `zonePreviews[1..5]` | Карточки зон 1–5 на карте экспедиции и в архиве |
| `heroPortraits.paladin / saint / astrologer` | 2D-портреты героев в UI (если `null`, рисуется герб класса) |

### Слоты музыки (`ASSET_SLOTS.music`)
| Слот | Когда играет |
|---|---|
| `menu.main_menu` | Главное меню |
| `menu.prep_hub` | Хаб подготовки, осмотр героя, оружейная |
| `menu.party_setup` | Экран выбора отряда для вылазки |
| `menu.shop_forge` | Кузница Брогга (лавка) |
| `menu.archive_map` | Карта экспедиции, Бестиарий, Загрузка, Настройки |
| `combatByZone[1..5]` | Боевая музыка для зон 1–5 (если `null`, играет встроенный синт) |
| `paused` | Музыка в меню паузы во время вылазки |

### Слоты звуковых эффектов (`ASSET_SLOTS.sfx`)
Каждый ключ (`ui_click`, `ui_hover`, `menu_open`, `hero_switch_paladin`, `hero_switch_saint`, `hero_switch_astrologer`, `forge_craft`, `book_slam`, `shield_knock`, `slash`, `shoot`, `hit`, `crit_hit`, `pickup`, `level_up`, `heavy_impact`, `dash`, `break_prop`, `victory`, `defeat`) по умолчанию равен `null` и использует встроенный синтез. Укажите путь к аудиофайлу — и он сразу заменит звук.
