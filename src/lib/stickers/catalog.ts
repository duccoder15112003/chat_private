// SPDX-License-Identifier: MIT

export interface StickerItem {
  id: string;
  label: string;
  url: string;
}

export const STICKER_CATALOG: readonly StickerItem[] = [
  { id: "cat-hi", label: "Xin chào", url: "/stickers/cat-hi.svg" },
  { id: "cat-heart", label: "Thả tim", url: "/stickers/cat-heart.svg" },
  { id: "cat-laugh", label: "Cười lớn", url: "/stickers/cat-laugh.svg" },
  { id: "cat-wow", label: "Ngạc nhiên", url: "/stickers/cat-wow.svg" },
  { id: "cat-cry", label: "Buồn khóc", url: "/stickers/cat-cry.svg" },
  { id: "cat-ok", label: "Đồng ý", url: "/stickers/cat-ok.svg" },
  { id: "cat-sleep", label: "Buồn ngủ", url: "/stickers/cat-sleep.svg" },
  { id: "cat-coffee", label: "Cà phê", url: "/stickers/cat-coffee.svg" },
  { id: "cat-party", label: "Chúc mừng", url: "/stickers/cat-party.svg" },
  { id: "cat-angry", label: "Giận dỗi", url: "/stickers/cat-angry.svg" },
  { id: "cat-think", label: "Suy nghĩ", url: "/stickers/cat-think.svg" },
  { id: "cat-bye", label: "Tạm biệt", url: "/stickers/cat-bye.svg" },
] as const;

export function findStickerById(id: string): StickerItem | undefined {
  return STICKER_CATALOG.find((sticker) => sticker.id === id);
}
