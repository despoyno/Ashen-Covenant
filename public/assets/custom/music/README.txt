Положите сюда свои музыкальные треки (.wav, .mp3, .ogg), а затем пропишите путь в src/config/AssetSlots.ts:

Примеры:
  menu_theme.mp3     -> ASSET_SLOTS.music.menu.main_menu = '/assets/custom/music/menu_theme.mp3'
  hub_theme.mp3      -> ASSET_SLOTS.music.menu.prep_hub = '/assets/custom/music/hub_theme.mp3'
  party_theme.mp3    -> ASSET_SLOTS.music.menu.party_setup = '/assets/custom/music/party_theme.mp3'
  forge_theme.mp3    -> ASSET_SLOTS.music.menu.shop_forge = '/assets/custom/music/forge_theme.mp3'
  map_theme.mp3      -> ASSET_SLOTS.music.menu.archive_map = '/assets/custom/music/map_theme.mp3'
  combat_zone_1.mp3  -> ASSET_SLOTS.music.combatByZone[1] = '/assets/custom/music/combat_zone_1.mp3'
  pause_ambient.mp3  -> ASSET_SLOTS.music.paused = '/assets/custom/music/pause_ambient.mp3'
