import { BOARD_PRODUCT_RULES } from './boardProductRules';

// Shared rates used by the storefront quote editor and printable catalog.
export const PEGBOARD_PRICE_PER_SQM: Record<number, number> = { 1: 780, 2: 1080, 3: 1380, 4: 1680, 5: 1980 };
export const ALUMINUM_PLATE_PRICE_PER_SQM: Record<number, number> = { 1: 500, 2: 700, 3: 1000, 4: 1300, 5: 1600 };
export const VIP_PLUS_PEGBOARD_PRICE_PER_SQM: Record<number, number> = { 1: 400, 2: 520, 3: 720, 4: 920, 5: 1120 };
export const VIP_PLUS_ALUMINUM_PLATE_PRICE_PER_SQM: Record<number, number> = { 1: 300, 2: 420, 3: 600, 4: 780, 5: 960 };
export const MARINE_BOARD_THICKNESSES = BOARD_PRODUCT_RULES.marineBoard.selectableThicknessesMm;
// Temporary 5 mm stock rate. Round the final charge, keeping machining and paint separate.
const marineRates = (twelve: number, eighteen: number) => ({ 5: twelve / 12 * 5, 12: twelve, 18: eighteen });
export const MARINE_BOARD_SPEC_PRICE_PER_SQM: Record<'marine_bbb_uv_film' | 'marine_bbb_plain', Record<number, number>> = {
  marine_bbb_uv_film: marineRates(155, 200),
  marine_bbb_plain: marineRates(136, 176),
};
export const MARINE_BOARD_COLORED_SURCHARGE_PER_SQM = 100;
// P1 drilling is charged separately from the optional wood paint finish.
export const MARINE_PEGBOARD_SURCHARGE_PER_SQM = 100;
export const MIN_BOARD_CHARGE_AREA_SQM = 0.2;
export const MAX_BOARD_WIDTH_MM = 3000;
export const MAX_BOARD_HEIGHT_MM = 1500;
export const MARINE_BOARD_MAX_WIDTH_MM = BOARD_PRODUCT_RULES.marineBoard.maxWidthMm;
export const MARINE_BOARD_MAX_HEIGHT_MM = BOARD_PRODUCT_RULES.marineBoard.maxHeightMm;
export const MAX_DOOR_HEIGHT_MM = 3000;
export const MAX_DOOR_WIDTH_MM = 1500;
export const DOOR_HINGE_UNIT_PRICE = 10;


// Temporarily offered to all customer tiers, including VIP+.
export const ENABLED_METAL_BOARD_THICKNESSES: readonly number[] = [2, 5];

// Galvanized steel (iron) is 1 mm only, flat per-m² rates, no membership tier.
// Packed weight per m²: 600×500 mm (0.3 m²) weighs 3.5 kg packed → ~11.7 kg/m²,
// i.e. the ~7.85 kg/m² bare steel scaled up ~1.49× for packaging.
export const IRON_BOARD_WEIGHT_PER_SQM = 11.7;
export const IRON_PEGBOARD_PRICE_PER_SQM = 300;
export const IRON_PLATE_PRICE_PER_SQM = 250;

// Round per piece before multiplying by quantity. At integer-mm dimensions the
// smallest tariff increment is much larger than floating-point noise at a half-tenth boundary.
export const roundMarineUnitPrice = (amount: number) => Math.round(amount * 10 + 1e-9) / 10;

// Natural BBB full sheets, 2440 × 1220 mm; prices are per sheet, not per m².
export const MARINE_BOARD_FULL_SHEET_PRICE: Record<'marine_bbb_uv_film' | 'marine_bbb_plain', Record<number, number>> = {
  marine_bbb_uv_film: marineRates(258, 388),
  marine_bbb_plain: marineRates(226, 339),
};
