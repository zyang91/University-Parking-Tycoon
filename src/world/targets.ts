import type { ParcelType } from '../engine';

/** Selectable things on campus. Kept free of Three.js so the interface can load before the 3D code. */
export type Target = `parcel:${number}` | 'avenue' | 'transit';
export type TimeMode = 'auto' | 'day' | 'dusk' | 'night';
export type Lens = 'none' | 'land' | 'parking';

export const parcelTarget = (id: number): Target => `parcel:${id}`;
export const targetParcel = (t: Target | null): number | null => (t?.startsWith('parcel:') ? Number(t.slice(7)) : null);

export const LAND_COLORS: Record<ParcelType | 'other', number> = {
  academic: 0x3f6fb5, housing: 0xe0a93f, hospital: 0xc9574a, lot: 0x7d848a, garage: 0x3a4046, green: 0x7fae62, vacant: 0xe4d9c3, other: 0xf1eadd,
};
export const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`;
