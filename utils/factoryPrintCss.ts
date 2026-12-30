/**
 * Print-only styles. Injected by this page instead of living in index.css so
 * they cannot leak into other printable screens (the product catalogue has its
 * own print contract, including full-bleed 210×297 mm pages).
 *
 * Why the rules look like this:
 *  - @page margin 8mm vertically only: continuation pages must not have their
 *    card borders eaten by the printer's unprintable area, while the left and
 *    right white space stays inside FactorySheet's own p-10 padding. Keeping
 *    the full 210 mm content width also stops cards from growing taller.
 *  - The sheet becomes block-level: Chrome's fragmentation of flex containers
 *    is unreliable, and break-inside:avoid on flex items gets ignored, which
 *    slices cards in half.
 *  - The card body loses 8px of vertical padding and 16px of stack gap. A card
 *    that lands a few dozen pixels over one page would otherwise spill a single
 *    table row onto its own page.
 */
export const FACTORY_PRINT_CSS = `
@media print {
  @page {
    size: A4;
    margin: 8mm 0;
  }

  html,
  body {
    margin: 0 !important;
    padding: 0 !important;
    background: #fff !important;
  }

  /* Keep the dark card headers, coloured alert bars and table fills. */
  * {
    -webkit-print-color-adjust: exact !important;
    print-color-adjust: exact !important;
    color-adjust: exact !important;
  }

  .factory-print-toolbar,
  .factory-print-guide,
  .print\\:hidden {
    display: none !important;
  }

  .factory-print-shell {
    display: block !important;
    margin: 0 !important;
    padding: 0 !important;
    background: #fff !important;
  }

  .factory-sheet {
    display: block !important;
    width: 210mm !important;
    max-width: 210mm !important;
    margin: 0 auto !important;
    border: 0 !important;
    box-shadow: none !important;
    padding-top: 0 !important;
    padding-bottom: 0 !important;
  }

  /* The on-screen layout spaces blocks with flex gap-6; block layout needs an
     equivalent margin so the printed rhythm matches the preview. */
  .factory-sheet > * + * {
    margin-top: 1.5rem;
  }

  /* Never slice a card, a table row, a photo or a hole diagram in half. */
  .factory-sheet [data-pdf-block],
  .factory-sheet tr,
  .factory-sheet img,
  .factory-sheet svg {
    break-inside: avoid;
    page-break-inside: avoid;
  }

  /* Long tables may break, but repeat their header row on the next page. */
  .factory-sheet table {
    break-inside: auto;
    page-break-inside: auto;
  }

  .factory-sheet thead {
    display: table-header-group;
  }

  .factory-sheet .factory-card-body {
    padding-top: 1rem !important;
    padding-bottom: 1rem !important;
  }

  .factory-sheet .factory-card-stack > * + * {
    margin-top: 1rem !important;
  }
}
`;
