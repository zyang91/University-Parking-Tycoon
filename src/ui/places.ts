import { NEIGHBORHOOD_PARCELS, hasCommitment, l, parcelById, type GameState, type L, type ParcelType } from '../engine';
import { parcelTarget, targetParcel, type Target } from '../world/targets';

export const TYPE_NAMES: Record<ParcelType, L> = {
  academic: l('Academic building', '教学楼'),
  housing: l('Student residence', '学生宿舍'),
  hospital: l('Medical center', '医学中心'),
  lot: l('Surface lot', '地面停车场'),
  garage: l('Parking garage', '停车楼'),
  green: l('Green space', '绿地'),
  vacant: l('Open land', '空地'),
};
const GREENS: Record<number, L> = { 3: l('Mill Pond', '磨坊池塘'), 7: l('The Quadrangle', '中央草坪'), 12: l('Founders Garden', '创校者花园'), 16: l('The Bowl', '露天剧场') };

export function targetName(s: GameState, t: Target): L {
  if (t === 'avenue') return hasCommitment(s, 'pedestrianCore') ? l('College Promenade', '学院步行街') : l('College Avenue', '学院大道');
  if (t === 'transit') return l('Westbridge Avenue bus stops', '西桥大道公交站');
  const id = targetParcel(t)!;
  const p = parcelById(s, id);
  if (!p) return NEIGHBORHOOD_PARCELS.includes(id) ? l(`Elm Street, block ${id - 19}`, `榆树街第${id - 19}街区`) : l(`Rail yard, ${id === 24 ? 'north' : 'south'} parcel`, `铁路场${id === 24 ? '北' : '南'}地块`);
  if (p.name) return p.name;
  // The original greens have names; ones laid out later do not.
  if (p.type === 'green' && GREENS[id] && p.since === 1948) return GREENS[id];
  return l(`Parcel ${id + 1}`, `${id + 1}号地块`);
}

const landmark = (s: GameState, variant: string, fallback: Target = 'avenue'): Target => {
  const p = s.parcels.find((x) => x.variant === variant);
  return p ? parcelTarget(p.id) : fallback;
};
const first = (s: GameState, types: ParcelType[], fallback: Target = 'avenue'): Target => {
  for (const type of types) {
    const p = s.parcels.find((x) => x.type === type);
    if (p) return parcelTarget(p.id);
  }
  return fallback;
};

/** Where on campus an event is happening. */
export function eventPlace(s: GameState, id: string): Target {
  switch (id) {
    case 'streetcar': case 'transit_crisis': case 'route_cuts': case 'rideshare': case 'oil_crisis': return 'transit';
    case 'neighborhood_rebellion': case 'expansion_opposition': case 'urban_renewal': case 'freedom_petition': return parcelTarget(21);
    case 'hospital': case 'medical_expansion': return landmark(s, 'hospital');
    case 'stadium': return landmark(s, 'fieldhouse');
    case 'nobel': case 'mainframe': return landmark(s, 'science');
    case 'historic': return landmark(s, 'classical');
    case 'sit_in': case 'fee_protest': case 'enrollment': case 'climate_audit': return landmark(s, 'union');
    case 'gi_surge': return landmark(s, 'quad');
    case 'donor': case 'garage_empty': case 'empty_decks': case 'sustainable_garage': case 'cost_overrun': case 'ev': case 'parking_tax': return first(s, ['garage', 'lot']);
    case 'tailfins': case 'lottery': case 'parking_app': case 'parking_minimums': case 'snow': return first(s, ['lot', 'garage']);
    default: return landmark(s, 'oldmain');
  }
}
