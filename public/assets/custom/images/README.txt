Положите сюда свои изображения (.jpg, .png, .webp), а затем пропишите путь в src/config/AssetSlots.ts:

Примеры:
  main_menu_bg.jpg        -> ASSET_SLOTS.images.mainMenuBackdrop = '/assets/custom/images/main_menu_bg.jpg'
  party_vista.jpg         -> ASSET_SLOTS.images.partySetupVista = '/assets/custom/images/party_vista.jpg'
  shop_merchant.jpg       -> ASSET_SLOTS.images.shopMerchantPortrait = '/assets/custom/images/shop_merchant.jpg'
  zone_1.jpg..zone_5.jpg  -> ASSET_SLOTS.images.zonePreviews[1..5] = '/assets/custom/images/zone_1.jpg'
  portrait_paladin.png    -> ASSET_SLOTS.images.heroPortraits.paladin = '/assets/custom/images/portrait_paladin.png'
