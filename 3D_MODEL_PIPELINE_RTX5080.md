# Локальный пайплайн 3D-моделей (.glb) для RTX 5080 + 64 GB RAM + ComfyUI + Blender → WebGPU

Движок игры (`AssetModelLoader.ts`) уже умеет загружать твои `.glb` файлы через `/public/models/manifest.json` с автоматическим масштабированием, анимациями (`AnimationMixer`), симуляцией ткани и светящимися рунами (`emissiveMap`).

Ниже — рабочий конвейер под твоё железо (**RTX 5080 16GB + 64GB RAM + WSL/Windows + ComfyUI**), чтобы модели не выглядели «слипшимися» как после сырого автогенератора.

---

## Шаг 1. Генерация чистого меша в ComfyUI (по твоим Turnaround-листам)

У тебя уже есть идеальные 4-сторонние концепт-листы (`Qwen_image` для Святой и `paladin_sheet` для Паладина). Используй именно их, а **не одиночный арт с оружием в руках** (иначе нейросеть приклеит щит, меч и плащ к ногам в единый кусок).

### Что поставить в ComfyUI:
1. **Hunyuan3D 2.1 / 2.0 Multi-View (через `ComfyUI-Hunyuan3DWrapper`)** — идеально влезает в `16 GB VRAM` RTX 5080 с `fp16`, принимает **Front / Back / Left / Right** с одного твоего листа!
2. Альтернатива: **Microsoft TRELLIS** (`ComfyUI-TRELLIS`) для жёсткой брони и оружия/щита отдельно.
3. **Критическое правило генерации:**
   * **Персонаж** генерируется отдельно **в A-позе/T-позе** (как на твоём `paladin_sheet` и `Qwen_image`).
   * **Меч, щит и плащ** генерируются **отдельными файлами** (например, вырезанный фрагмент из `Meshy_AI_GothicKnight`), а не вместе с телом!

---

## Шаг 2. Разделение, чистка и светящиеся руны в Blender (Windows/WSL)

1. Импортируй сырой `.glb` из ComfyUI в **Blender 4.2+**.
2. **Оптимизация сетки под WebGPU (240 FPS):**
   * Выдели меш → модификатор **Decimate (Collapse)** до `15 000 – 28 000` треугольников для героев (боссы `15k`, мобы `3k–6k`).
   * Если сетка с дырками — `Voxel Remesh (0.008)` + `Shrinkwrap` + `Bake` текстур со старого меша на чистый (или оставь Decimate, если UVs уже чистые).
3. **Выдели ткань (плащ, подол юбки, ленты) в отдельные объекты/вершины:**
   * В `Edit Mode` выдели полигоны плаща/накидки → `P → Selection`, назови меш **`Cape`** / **`Cloth_Robe`**.
   * Это позволит либо повесить на плащ цепочку из 3–4 костей (`Cape_01 → Cape_02 → Cape_03`), либо анимировать его напрямую в Three.js WebGPU.
4. **Светящиеся детали (руны на броне, визор, кайма):**
   * Самый качественный и лёгкий способ: открой текстуру `BaseColor.png` в **Krita / Photoshop / Blender Texture Paint**, создай чёрный слой поверх, **нарисуй светящиеся руны/визор нужным цветом (циан `#56d8ff`, золото `#ffd066`, багряный `#ff3b5c`)** и сохрани как `rune_emissive.png`.
   * В Blender в `Shader Editor` (`Principled BSDF`):
     * Подключи `rune_emissive.png` в **`Emission Color`**.
     * Поставь **`Emission Strength = 2.5 – 4.0`** (Blender экспортирует это с расширением `KHR_materials_emissive_strength`, которое WebGPURenderer понимает нативно!).
   * Или назови отдельный материал/объект рун словом `rune` — загрузчик игры сам поднимет ему свечение.

---

## Шаг 3. Риггинг и анимации (`Idle`, `Walk`, `Attack`, `Pray`, `Inspect`)

### Вариант А — Быстрый (без ручного риггинга): **AccuRIG** + **Mixamo / Blender NLA**
1. Загрузи очищенного персонажа в A-позе в **ActorCore AccuRIG** (бесплатный на Windows — в 5 раз лучше распознаёт латную броню и пальцы, чем Mixamo).
2. Расставь 5–6 маркеров суставов → нажми `Rig Body` → `Rig Hands` → экспорт в `.fbx` / `.glb`.
3. В **Blender** добавь 3 дополнительные кости под плащ/косу Святой (с автоматическими весами `With Automatic Weights`) или плагин **Wiggle 2** и запеки физику ткани прямо в ключевые кадры (`Bake Action`)!
4. Скачай анимации (`Idle`, `Walk`, `Slash`, `Pray`, `Look Around`) и сложи их в Blender в **NLA Editor** с точными именами клипов:
   * `idle`
   * `walk`
   * `attack`
   * `pray`
   * `inspect`

### Экспорт из Blender в `.glb`:
* **File → Export → glTF 2.0 (.glb)**
* `Include`: Selected Objects / Visible Objects
* `Transform`: **+Y Up** (галочка включена)
* `Data → Mesh`: UVs, Normals, Tangents (если есть normal map)
* `Material → Materials`: Export (`Principled BSDF` + `Emission`)
* `Animation`: ✅ Animation · ✅ Group by NLA Track (все твои позы для меню Паузы поедут внутри одного `.glb`!)
* `Compression`: по желанию Draco отключи для мгновенного старта или оставь стандарт.

---

## Шаг 4. Подключение в игру (без единой строчки кода)

1. Положи готовые файлы в папку проекта:
   * `public/models/heroes/paladin.glb`
   * `public/models/heroes/saint.glb`
   * `public/models/heroes/astrologer.glb`
2. Пропиши их в `public/models/manifest.json`:
   ```json
   {
     "heroes": {
       "paladin": "/models/heroes/paladin.glb",
       "saint": "/models/heroes/saint.glb",
       "astrologer": "/models/heroes/astrologer.glb"
     },
     "enemies": {}
   }
   ```
3. При следующем запуске движок автоматически подменит процедурного героя на твою `.glb` модель с анимациями, тканью и светящимися рунами!
