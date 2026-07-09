export type ShopAvatarAsset = Readonly<{
  id: string;
  name: string;
  src: string;
  alt: string;
}>;

export const defaultShopAvatarItemId = 'avatar-simit';

export const shopAvatarAssets: readonly ShopAvatarAsset[] = [
  { id: 'avatar-simit', name: 'Simit', src: '/shop/avatars/avatar-simit.png', alt: 'Simit Avatar' },
  { id: 'avatar-lahmacun', name: 'Lahmacun', src: '/shop/avatars/avatar-lahmacun.png', alt: 'Lahmacun Avatar' },
  { id: 'avatar-doner', name: 'Döner', src: '/shop/avatars/avatar-doner.png', alt: 'Döner Avatar' },
  { id: 'avatar-baklava', name: 'Baklava', src: '/shop/avatars/avatar-baklava.png', alt: 'Baklava Avatar' },
  { id: 'avatar-cay', name: 'Çay', src: '/shop/avatars/avatar-cay.png', alt: 'Çay Avatar' },
];

export function findShopAvatarAsset(avatarId: string): ShopAvatarAsset | undefined {
  const normalizedAvatarId = avatarId.startsWith('avatar-') ? avatarId : `avatar-${avatarId}`;

  return shopAvatarAssets.find((asset) => asset.id === normalizedAvatarId);
}

export function getShopAvatarAsset(avatarId: string | null | undefined): ShopAvatarAsset {
  return findShopAvatarAsset(avatarId?.trim() || defaultShopAvatarItemId) ?? shopAvatarAssets[0];
}
