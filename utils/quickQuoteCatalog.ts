// Reuse storefront board tariffs; extra QuickQuote constants only.
export * from '../data/boardPricing';
// Keep the temporary 5 mm mass unrounded until the whole shipment is rated.
const marine12KgPerSqm = 8;
export const MARINE_BOARD_WEIGHT_PER_SQM: Record<number, number> = {
  5: marine12KgPerSqm / 12 * 5, 12: marine12KgPerSqm, 18: 12,
};
export const MAX_PROFILE_LENGTH_MM = 3150;
