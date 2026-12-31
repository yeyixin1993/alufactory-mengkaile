# Mengkaile 3D DIY Designer

## What is implemented

The wardrobe configurator opens directly at `#/product/p8?layout=corner` for one open L-shaped frame. The return shares the main front rail and outer post. The 20-series inside joint uses a countersunk hole into a tapped end. The 3030 frame uses posts and adjustable brackets. It shares shelf heights and fills every bay, including top and bottom. The designer's automatic panel tool uses a local frame for horizontal shelves and vertical panels. Run `npm run test:corner-wardrobe`, `npm run test:designer-panels`, `node scripts/test-designer-shelf-json-validation.mjs` and `node scripts/test-designer-shelf-roundtrip.mjs` to check geometry, attachment ownership and file round trips. The last test uses a temporary Chrome profile.

The library's purple installation markers hide occupied positions. The separate “Edit accessories” mode retains its green installed-joint markers as explicit delete controls; this removal gesture is unchanged.

Nearby purple markers now share a numbered screen-space entry with a large face picker, hover/focus preview, and explicit install button. All physical XY/XZ/YZ corner planes remain available; a successful install removes just that face, with stale-candidate validation before commit.

The designer header has Back to home. It writes the complete editable scene to an account-scoped browser draft before navigation, restores it on the next normal entry, gives explicit furniture-template handoffs priority, and clears stale drafts when leaving an empty scene. Cache failure displays an error and prevents navigation; design JSON remains the portable backup. Run `node scripts/test-designer-draft.mjs` for persistence boundary tests.

Door sizing clarification (2026-09-06): full and half overlay share the same height; only inset reduces height. Each paired leaf is independently editable. Width/height floor to integer millimetres throughout scene/import/export. A fixed opening centre preserves the 3mm pair seam across mixed overlays, with any fractional cutting remainder allocated to the outer edge. This supersedes previous exact-fractional-dimension assumptions below.

Browser regression (2026-09-06): switching only the left leaf of a 1200×600×2200 wardrobe from full to half changes it from 595×2194 to 585×2194mm; its right sibling remains full at 595×2194mm. A three-entry No.2 face cluster drops to two after one install and the item count increases by exactly one. Back to home → return restores all 35 test items and the unchanged ¥682.4 estimate. Production build, the door/draft/import-tapping regression scripts, and repository-wide TypeScript checking (`npm run typecheck` / `npx tsc --noEmit`) all pass with zero errors.

Run `node scripts/test-diy-door-placement.mjs` to check paired-door geometry, JSON metadata recovery, production XLSX metadata, and occupied No.1/No.2 placement markers.

- New `#/diy-designer` route linked from the catalog and desktop navigation.
- Three.js scene with orbit camera, lighting, shadows, grid, selection, six signed world-axis move handles, and direct in-scene 90-degree rotation controls. The scene intentionally has no distance fog: profiles, panels, doors, and accessories retain their normal color and contrast when the customer zooms out. Left-drag always orbits; after selection, left-dragging a ±X/±Y/±Z arrow performs constrained movement, while right-click without dragging keeps the rotate/delete menu. Every accessory—including generated attached brackets—uses the same translation gizmo; moving one releases its old attachment. The colored translation gizmo stays at the selected item's geometric centre (the midpoint for profiles), while black end-resize handles remain profile-only and stay at the two ends.
- The bottom-right control guide is an opaque high-contrast card: orbit, pan, and zoom are separate chips, and selected-part axis/right-click actions are kept on their own line for reliable readability over the 3D scene.
- A selected profile carries camera-following assembly dimensions for its length, connection-end clearances, and nearest unobstructed axis gaps. Actual non-interfering profile contacts stay highlighted in amber until the connection is broken. Shift-dragging a colored movement axis preserves the source profile and commits a moved copy; ordinary axis movement does not copy.
- Free draw supports live X/Y/Z world-axis turning, stable construction-plane starts, exact endpoint continuation/closure, and hard rejection of overlapping new members. Each existing profile end has a centre top/end-face hotspot plus four side-edge hotspots: centre starts a perpendicular top member, while a side hotspot locks to its side normal and aligns the new member's outside end flush. The initial 40mm ghost runs through the same anchor/section-offset transform as the committed part, so top and side previews stay perpendicular and do not jump by half a section after the first click. At a snapped structural start only the intended perpendicular axes remain eligible; collision scoring cannot substitute a misleading parallel preview. Shift-click toggles individual members and Shift-drag from empty canvas adds intersecting projected parts through a visible marquee. Ordinary property, rotation, and deletion edits preserve the current inspection camera; automatic frame fitting occurs only when scene membership gains a new item.
- Restore cursor is a contextual purple control in the 3D canvas upper-left while free draw, pointer-based accessory placement, or point-drilling is active. It is intentionally absent from the parts library and ordinary movement mode; clicking it or pressing Esc exits the active pointer tool.
- Persistent “Edit accessories” mode for real aligned 2020/3030-system perpendicular contacts: first choose No.1 outside corner bracket, No.5 groove connector, or drill-and-tap, then click purple points to add or orange points to replace. A successfully occupied position is removed immediately from the purple add-candidate set; explicit item deletion and delete-all remain available. Add-all and delete-all operate on the current type across eligible joints. Profiles turn translucent during editing; generated relationships remain geometry-positioned, locked, and idempotent.
- Flat No.7 T/L plates are accepted only when both target profiles expose one coplanar exterior mounting face. Both resolve from the true 90-degree contact, fill the matched profile module, and require every corner of each real arm to remain supported: L starts both arms at the contact; T moves its visual origin half a module from the perpendicular butt face to the continuous profile centreline, centres its complete crossbar there, and starts its complete stem there. Each arm keeps two fasteners over its assigned profile. Third-profile blocking tests the real L/T footprints rather than their empty bounding rectangles. No.1 is a full-width die-cast corner seat (2020: 20/28mm legs and 20mm width; 3030: 30/30/30mm) with two face-normal socket fasteners. No.2 shares No.1's persistent purple-hotspot, repeated-installation interaction but keeps its own 50×50mm leg-clearance and collision checks. Both bracket types install only at the true inside corner of two perpendicular contacting profiles, where both seating faces remain flush and the body stays outside both extrusions. Their neighbouring half-module collision probes are compacted to one stable customer-facing purple hotspot per real profile-pair/orientation; already-installed attachment keys remain the preferred representative so repeat clicks replace rather than duplicate.
- No.9 is an exact three-way end-connector cube: 1515/2020/3030 render as 15/20/30mm on every axis. Three mutually perpendicular profile ends seat flush on three mating faces; the opposite three exposed faces carry the circular installation openings. Legacy/imported dimensions are normalized to the selected series cube before rendering and export.
- MayCAD-style non-blocking collision feedback: movement and rotation stay applied while interfering profiles and project nodes are highlighted red until separated.
- Parts library for:
  - aluminum profiles through an inline all-model dropdown and direct two-click free draw, with no add-profile modal or loose default-length part,
  - aluminum plates,
  - aluminum pegboards,
  - marine boards,
  - corner brackets,
  - leveling feet.
- Live profile length, model, finish, color, quantity, position, and rotation editing.
- Live board width, height, thickness, color, quantity, position, and rotation editing.
- Profile drilling by face, position, and hole type, including threaded hole size.
- Left/right end tapping options.
- Shared profile/production previews mirror multi-port end-tapping markers on D using the drilling `physicalGrooveToDisplay` mapping. Saved arrays and toggle callbacks retain physical port indices, so a B-slot drill and its corresponding tapped end port stay matched from either view. Run `node scripts/test-profile-tapping-view.mjs` for rendered-marker and click-mapping regressions.
- JSON and MayCAD profile imports share a post-import both-end-tapping choice. JSON offers “keep existing tapping” rather than clearing source machining. Append/replace resolves first; tapping targets only the actual imported profile IDs and remains undoable.
- Colored 3D rendering using the existing Mengkaile color catalog.
- Pegboard hole pattern and marine-board grain visualization.
- Undo/redo, duplicate/delete, local save/load, and JSON export/import support. JSON, STEP / STP and MayCAD imports into a non-empty canvas use an explicit add/replace/cancel dialog; appended assemblies receive fresh item/hole IDs with their internal profile, screw, hole, joint, and accessory relationships remapped as one batch. Sending a design to a non-empty cart uses the same add/replace/cancel decision instead of silently appending or clearing customer goods.
- Local-only native APS SketchUp handoff through a loopback-only, random one-time `apsImport` descriptor. The designer fetches the same editable schema-v2 JSON, validates it, passes it through the ordinary non-destructive import decision, and removes the descriptor from the URL. This has not been deployed to the public site; manual JSON remains available and the public `apsBridge` parameter stays isolated for the optional legacy browser extension.
- The maintained external-AI prompt supports exact `assembly` JSON and coordinate-free `bom-staging` JSON. Staging expands every BOM quantity into independent `quantity=1` profiles, keeps their exact machining/end-tapping data, and lays them out as non-interfering 150mm-spaced rows. These records use ordinary supported scene items, so current pricing, color editing, cart conversion, and production-PDF grouping work without claiming that the staged row positions reproduce the source assembly. The prompt also documents the verified SketchUp 20-series metadata and axis conversion.
- Demo workbench generator for onboarding and QA.
- Live pricing using the storefront's current profile, plate, pegboard, and marine-board rules.
- Conversion of a complete 3D assembly into the existing cart item formats, including production remarks, board area metadata, machining data, hardware quantities, and checkout compatibility.
- Designer screws preserve customer-edited quantities and export through the legacy factory reminder as compact rows grouped by profile model/series, head, length, color, and price; they do not stack with the ordinary per-hole 304-screw add-on.
- Designer and PDF screw specifications share catalog lengths: 2020 M6×30 cylinder / M6×20 button, and 3030 M8×45 cylinder / M8×20 button plus elastic fastener. The internal 3D shaft uses the same catalog length.
- The special 2047 section renders one sealed 20mm A face, with the opposite 20mm edge and both 47mm faces grooved, matching its drilling-side map and retaining three independent tapping ports per end.
- Opaque assemblies render a linked counterbore/countersunk connection as a realistic silver seated socket head with only its exposed top lip visible; its amber/black machining helper, shaft, and spring fastener are hidden. Empty holes keep their machining symbols. Profile translucency reveals the complete internal shaft, fastener, and receiving tapped-profile relationship. This visual inspection rule applies to generated furniture and manually built projects without changing machining or BOM data.
- Linked through-hole connections show only the single camera-visible circular wrench/access opening while profiles are opaque; the opposite wall remains occluded. Their button head is seated internally at the mating slot, and the head, full shaft, receiving relation, and 3030 spring T-slot fastener are revealed only in translucent inspection mode. The 3030 elastic fastener is rendered as the physical shallow rectangular slot nut rather than a washer ring.
- Lazy-loaded 3D bundle so regular catalog and checkout visitors do not download Three.js.
- Build-time Tailwind CSS, local catalog artwork, lazy on-demand swatch photography, on-demand Japanese webfont loading (`language === 'jp'`), and lazy route/editor/PDF/preview chunks so the storefront does not wait for runtime CSS generation, unused font families, or export libraries. Factory-sheet raster export uses the same stable sans-serif CJK font stack as its preview, explicit line boxes for long summary rows, and an integer 2× capture scale so downloaded PDF glyphs retain their preview baseline instead of shifting or clipping.
- Critical inline startup progress UI appears before the application bundle loads, reaches 100% only after React paints the first usable frame, and then fades away.
- MayCAD import: deterministic, editable `.scene` XML conversion. Customer-facing PDF/AI reconstruction is disabled until a future AI provider configuration and review workflow are ready.
- Parametric furniture entry points for the IKEA calligraphy-basket cabinet (`p7`), wardrobe (`p8`), and 3.0 display rack (`p9`). Both `p7` and `p8` configurators provide live SVG structural previews, live completed-assembly material & hardware estimates, province shipping previews, and collapsible engineering specifications before opening the 3D designer. They share a `finished_furniture` quote category while retaining product-specific geometry. Their complete editable material/BOM detail remains visible, but component prices are hidden on the summary row and only the finished-furniture total is presented. The 3.0 rack defaults to natural profiles plus original marine board at ¥4500 (or ¥4200 cabinet-only), with +¥500 colored profiles, +¥400 colored marine board, custom overall width/height/depth/base-cabinet-height service at ¥80 per started 100mm of the largest baseline deviation, upper display shelves at ±¥100 each from three, and lower drawers at ±¥200 each from five. The calligraphy cabinet is limited to 3150mm overall length and 1600mm overall height; its 12mm marine-board top stays one piece through 2440mm and otherwise splits on a supported profile divider. Every generated wardrobe column receives an inset 12mm UV board (or 18mm marine board for 3030 frames) at the bottom frame, every selected storage level, and the top frame, each with 1mm clearance on all four sides and eight dedicated shelf support kits (¥2/kit for 12mm, ¥2.5/kit for 18mm). Equal-column divisions retain exact centred frame coordinates, while every resulting marine-board cut length/depth is rounded to the nearest whole millimetre so three-column and other uneven divisions never export decimal panels. Storage-level frames use complete four-rail 2020 rectangles and flush No.1 rail-to-post corner brackets rather than the former drill-and-tap post connection. Every generated wardrobe profile is capped at 3150mm. All templates hand a fully editable scene, machining data, and production remarks into the same 3D designer.
- Each finished-furniture design becomes one cart/order row with the catalog furniture name, complete-product price, and readable 3D parameters. Its config carries the complete hidden production-item snapshot. Cart shipping and service calculations plus factory-sheet/PDF rendering expand that snapshot in memory, so customer cart presentation stays compact while the factory still receives every profile, panel, hole, fastener, and accessory line. Increasing the furniture quantity scales both ordinary material quantities and nested accessory-line quantities; ordinary DIY rows and historical carts still pass through unchanged.
- The backend admin has a dedicated `展示架订单管理` category alongside the wardrobe and IKEA TROFAST/calligraphy-cabinet categories. `p9` / `DISPLAY_RACK_3_0` order rows are classified into it and show the complete rack dimensions, base-cabinet height, display-shelf and drawer counts, profile/marine-board colors, fixed price, and task progress while retaining the full order config snapshot.
- Round ordinary profile hole positions and marine-board cut length and width to the nearest millimetre. Preserve fractional positions and dimensions for measured cuts through import, cart, JSON, factory sheets and PDF output. Custom holes from a file are read-only. Fractional scene centre coordinates remain available for accurate assembly placement.
- Other hardware now includes a fixed-black threaded-stem caster (M6/M8/M10/M12, brake/no-brake), the fixed-gold referenced 70×70mm adjustable foot (60-68mm, Ø28mm post, M8 adjustment point), and a color-selectable aluminum profile end cap bound to a specific profile end. The end cap automatically adds missing end tapping and only removes tapping that it added itself. Confirmed prices are caster ¥18 base and adjustable foot ¥10; existing caster option surcharges remain brake +¥4, M10 +¥2, and M12 +¥4. Confirmed end-cap prices are 2020 ¥3 retail / ¥2.7 bulk and 3030 ¥4 retail / ¥3.5 bulk, with every color at the same price and the existing 20-piece same-line bulk threshold. Other end-cap sizes keep the clearly labelled provisional ¥6 natural / ¥8 colored fallback until confirmed.
- Complete front profile frames automatically enable an auto-fit cabinet-door tool. Each detected column can generate either one single-opening leaf or a left/right pair. Pair doors keep a 3mm centre seam and hinge on the two outside edges. Full-overlay leaves keep 3mm clearance around the outside frame and a 3mm total seam between neighboring leaves; restored half-overlay leaves cover half of the profile width and retain the same 3mm clearance; inset/large-bend leaves fit inside each column's clear opening with a 3mm-per-side perimeter gap. Doors can switch among aluminum, marine board, and aluminum pegboard; full overlay, half overlay, and inset/large-bend hinges; and single-leaf left/right opening. Aluminum-frame and aluminum-pegboard doors both use an 18mm finished door depth in the 3D scene and manufacturing data; the pegboard door still uses the established 2mm pegboard material rate for pricing. The normal closed view keeps concealed hinges hidden and shows them only in translucent-profile inspection mode; handles remain visible, and a selected door always receives a clear cyan outline. JSON/XLSX/cart/factory data retain the door material, overlay, single/pair layout, pair side, opening direction, hinge positions, frame relationship, and price metadata. The final production-sheet/PDF projection groups physically identical panels and door leaves by complete manufacturing specification and sums their quantities; generated location remarks are retained but do not split identical rows, while the editable designer scene, cart, JSON, and XLSX remain per-piece.
- Repository pre-push packaging: after `npm run setup:git-hooks`, each local push first rebuilds `dist` and replaces `~/Downloads/mengkaile-dist-latest.zip` with the current upload bundle.

## Run locally

```bash
npm install
npm run setup:local
npm run dev
```

Open `http://localhost:3000/#/diy-designer`.

### Account projects

Run the local Flask service and Vite as described below. Startup creates the `designer_projects` table in the configured user database. Owner-scoped CRUD uses `/api/designer/projects` and `/api/designer/projects/<id>`. Updates and deletions require the current revision. The administrator can search and inspect JSON at `/admin/designer-projects.html`. Save is manual, browser recovery is separate and guest login returns to the open design. Re-adding a design replaces the matching cart group. The stored order snapshot remains independent.

Test with `(cd alufactory-backend && python -m unittest discover -s tests -p test_designer_projects.py)`, `npm run test:designer-cart-restore`, `node scripts/test-designer-draft.mjs`, then `npm run build` and `node scripts/test-designer-projects-ui.mjs` with Playwright and Chrome. The browser test mocks accounts, projects and carts.

### STEP / STP exchange

STEP / STP replaces the designer Excel menu between JSON and MayCAD. On phones, open More to access STEP / STP. The JSON menu still saves and opens editable designs and exports production JSON. Keep the shared production workbook utilities for existing consumers.

Use Python 3.11 with the pinned Open CASCADE dependency in the backend requirements. Run the following from the repository root in a virtual environment.

```bash
python -m pip install -r alufactory-backend/requirements.txt
python alufactory-backend/run_local.py
```

In a second terminal, start the frontend with `VITE_API_URL=/api npm run dev -- --port 3000 --strictPort`. Vite proxies the STEP requests to the isolated SQLite backend on port 5001. The designer and `/#/pegboard-cad` need this service for CAD conversion. Deploy the Flask routes and dependency together with the frontend. Allow for the 20 MiB STEP input limit, 8 MiB export request, 64 MiB output and 45-second worker timeout when configuring any reverse proxy. A large exported assembly may need to be split before re-import.

The designer opens a review dialog before applying catalog items. Verify sealed faces, entry faces, offsets, end distances, depths and recesses. For the optional four 3030-N2 samples, set DESIGNER_STEP_SAMPLE_DIR to their directory for the backend and Node round-trip tests. Run npm run test:custom-holes to check pricing and PDF rendering. The cart and order follow the existing flow. Section 14 of `docs/DIY_DESIGNER_PROJECT_KNOWLEDGE.md` describes the recognition limits and the SketchUp extension requirement.

Run the regressions with the backend virtual environment active. The last command needs the local servers and Playwright with Chromium. Set `CHROME_PATH` for an existing Chrome executable.

```bash
(cd alufactory-backend && python -m unittest discover -s tests -p 'test_*step*.py')
STEP_PYTHON="$(command -v python)" node scripts/test-designer-step.mjs
STEP_PYTHON="$(command -v python)" node scripts/test-pegboard-step.mjs
STEP_PYTHON="$(command -v python)" node scripts/test-designer-step-ui.mjs
```


Enable the one-time local Git hook for automatic release ZIP generation:

```bash
npm run setup:git-hooks
```

The hook runs `npm run package:dist` before every push. A failed build or ZIP operation stops the push so the Downloads bundle cannot silently fall behind the source being pushed.

## Production roadmap

1. Replace the simplified box-based profiles with exact CAD cross-sections generated from the production profile catalog.
2. Continue refining snapping constraints: endpoint, midpoint, slot, coplanar, perpendicular, equal spacing, and penetration-free snap candidates while preserving non-blocking manual transforms.
3. Promote the initial generated connection keys into full editable joint entities, then expand automatic brackets, screws, taps, and BOM rules beyond No.1/No.5/drill-and-tap and the 2020/3030 systems.
4. Add a project API and database models so designs can be saved to user accounts and reopened across devices.
5. Store assembly relationships and stable part UUIDs on orders instead of relying only on cart remarks.
6. Add server-side price validation so browser estimates can never be used as authoritative checkout prices.
7. Generate production drawings, exploded views, cut lists, and drill-coordinate sheets from the saved assembly.
8. Extend assembly STEP coverage for exact manufacturing features and evaluate DXF and GLTF exchange.
9. Create a proper accessory catalog mapping for every connector, fastener, foot, hinge, handle, and panel mounting system.
10. Continue splitting route-specific storefront/editor code while preserving the completed Vite/PostCSS Tailwind build and on-demand PDF libraries.
11. Extend the constrained MayCAD scene schema into natural-language scene operations and image/sketch-assisted modeling, with human review before ordering.

## Validation completed

- `npm run build` passes.
- The designer component passes a targeted TypeScript check.
- Browser-tested empty state, demo assembly generation, WebGL rendering, part selection, profile length update, drilling, live repricing, and full cart conversion. Mouse regression coverage also verifies that left-drag orbits without changing the selected part's coordinates, all six signed axis entries are present, and exact movement changes only the chosen coordinate.
- Browser-tested accessory editing on the demo assembly: type selection closes the picker; purple/orange/green joint states support single add, replace, and delete; a replacement does not increase the part count; add-all installs all four eligible joints; delete-all returns all four to addable state and the original part count. Drill-and-tap single deletion also removes its linked screw and returns the joint to addable state.
- Browser-tested board areas and accessory quantities in the existing cart/production sheet.
- Browser-tested the default 1200×600×2200 wardrobe: the empty designer keeps the door disabled and the generated front frame enables it. With the current 3mm-per-side and equal full/half-height rules, a single-column full/half/inset leaf produces 1194×2194 / 1174×2194 / 1154×2154mm. Integer cutting and all mixed pair-overlay combinations are covered by the door geometry regression script.
- Browser-tested `clothing_rack_2020.scene` import: 9 editable profiles, verified `2020`/`2020-N1` lengths, 12 imported Q11 countersunk holes, and a non-destructive review warning for four unsupported Q2 blind bores.

Repository-wide `npm run typecheck` (`npx tsc --noEmit`) passes with zero errors.


## Stool import fix (2026-10-02)

The supplied 20260930 fix is integrated selectively through `utils/stoolDesignerEngine.ts` rather than replacing the current designer. Exact imported source geometry is rendered by `utils/importedSourceMesh.ts`; generator assets live in `public/models/stool`. `StoolGenerator` uses the existing append/replace flow, and `StoolAssemblyReviewPanel` explains the remaining physical assembly checks. Manufacturing values remain whole millimetres, overriding the supplier's fractional hole stations. These drafts can be saved/reopened but are blocked from manufacturing export/cart pending physical approval; existing regular designs keep their order flow.

Run `npm run test:stool-all` for the eight geometry, source asset, connection, rendering/save/append and assembly-review checks. `scripts/fixtures/stool-import-20260930.json.gz` preserves the exact supplied import for regression testing. `npm run generate:stool` writes a new editable JSON and validation report under `outputs/stool-import-fix-20260930`. Use the existing port 3000 dev server for browser verification, and `npm run build` for the production bundle.

Display rack (2026-10-03): set upper shelves to 0 for a base cabinet alone. Overall height then follows cabinet height; posts shorten to cabinet height minus the 18mm tabletop, and upper-only rails, shelves, shafts, fittings and passages are omitted. Existing drawers and base connections remain. `npm run test:display-rack-connections` covers cabinet-only default/minimum/tall configurations alongside the existing full rack.

Cabinet-only pricing clarification (2026-10-03): default price is ¥4200. Automatically shortened overall height incurs no dimension-customization fee; width, depth, base-cabinet height, finishes and drawer-count adjustments retain their existing rules.

Wardrobe frame options (2026-10-11): the configurator offers 2040+2020, 2047+2020 (closed front, standard M8 casters), and 3030 (18mm boards). `utils/parametricCabinetFrame.ts` shares the 3030 post/rail skeleton between the rack and wardrobe builders. `completeParametricFurnitureTemplate` runs the same connection pipeline for the designer and regression checks. Wardrobe keeps `p8` / component-total pricing and excludes rack drawers. The 2047 top depth-rail holes are 17mm from the ends, matching the catalog's 27mm outer-bore spacing. 3030 wardrobe boards are all inset with eight dedicated `board_18mm` support kits at ¥2.5/kit. Top/bottom frame joints have no drilling: wardrobe brackets stay in vertical planes; the 3.0 rack also includes horizontal brackets around top/bottom rectangles. 2047 front/rear width rails both use N1 and lower rails align to the outside edges. Run `npm run test:wardrobe-options` and `npm run test:display-rack-connections` for geometry, materials, machining and connection checks.

Calligraphy cabinet rear ties (2026-10-11): each intermediate basket level includes one segmented rear 2020 rail per bay, joined to rear posts with two No.1 brackets. New ties are not drilled/tapped and use actual-component pricing. Covered by `npm run test:calligraphy-opening`.

Wardrobe base accessories (2026-10-12): builder seventh argument is caster/foot/none. 2047 and 3030 allow four-corner casters or all-post feet; 2040 forces none. Summary records baseOption, casterCount and footCount. Verified by test:wardrobe-options.

Wardrobe sealed faces (2026-10-13): builder eighth argument sealed/open; 2047 forces sealed. Front/rear N1 faces point outward; depth rails stay standard. Sealed 2040 omits M6×8 rail cross-holes; 3030 connection planning skips paths through closed faces and uses brackets. Regression: test:wardrobe-options.

3030 inset-door clearance (2026-10-13): intermediate front rails default to a 30mm setback, with shorter inset boards and relocated supports. No.5 hidden brackets attach these rails to depth rails; joint selection excludes offset post fastening. Top/bottom frames stay unchanged. test:wardrobe-options checks geometry and completed connections.

Automatic door sheets (2026-10-14, updated 2026-12-14): enforce metal door sheet limits of short edge ≤1500mm and long edge ≤3000mm (marine doors retain 1220×2440mm). Automatic generation searches single/paired leaves and stacked rows, preserving 3mm seams and existing post hinge locations. Row subdivision persists in attachment keys across sync and JSON/XLSX. Covered by scripts/test-diy-door-placement.mjs.

数字编辑统一使用 `components/DraftNumberInput.tsx`：输入时保留可清空的草稿，仅把可用数字传给业务状态；生成/确认/保存按钮使用 `NumericActionButton`，并在所属配置容器标记 `data-numeric-scope`。避免在输入事件里用默认值覆盖空白。需要延后几何更新的字段可设 `deferCommit`，在失焦/Enter 时提交。独立配置区各自校验，取消、删除、切换和重置操作不受阻。

Wardrobe clearance (2026-10-14): sealed 2040+2020 intermediate fronts recess 20mm; 2047+2020 recess 27mm. Both align with the inner post groove and retain No.1 brackets. Boards shorten and supports follow; top/bottom and rear frames stay fixed. Unsealed 2040 stays flush. `test:wardrobe-options` covers single/multiple columns, bracket resolution, board/support positions and static inset-door clearance. Regenerate existing templates to apply; deploy a rebuilt frontend `dist/`, not only backend files.

Profile face rendering (2026-10-19): 2D and 3D share visible-slot rules in `utils/profileMachining.ts`, distinct from drilling stations. Corrected wide-face N1 closures and N2/N3/R orientation against canonical A/B/C/D faces. Run `npm run test:profile-visible-faces` for all 27 catalog models (including `6630R`), including actual mesh ray checks.

Designer 2D machining (2026-10-19): `DesignerProfileMachining` reuses P2 `ProfileVisualizer` for face/slot selection, blue uncommitted preview, linked start/end distances, and existing-hole editing. The card precedes color/transform controls. Changes use `updateSelected`/commit for undo/redo; 3D picking remains available.

Screw packing estimate (2026-10-20): shared `utils/screwEstimate.ts` computes eligible holes × profile quantity + 2 spares/spec directly (owner revision; saved screw quantities no longer affect the estimate). Cart/PDF use `estimateDiyScrewCartItems`; original pricing snapshots stay unchanged. Linked auto screws now account for profile quantity and hole edits fill missing links when auto screws are already present.

Accessory installation kits (2026-10-20): shared `utils/accessoryKit.ts` / `AccessoryKitOption` defaults to matching hardware in storefront and designer. No.1/3 include screws and nuts in existing prices (No.1 has explicit pending-spec placeholders; No.3 shares No.7 hardware); No.2/7/9 kit screws and nuts both cost 50% of the applicable standalone tier. 4040 is disabled. Nested kit lines scale with cart quantity and print even at zero surcharge; historical included hardware annotations are repaired only in the factory projection. Kit parts do not enter hole-driven screw estimates. JSON/XLSX retain opt-out. Run `npm run test:accessory-kits`, `npm run test:screw-estimate`, and `npm run build`.

Wardrobe inset-door clearance (2026-10-20): generators now default to flush shelves for every frame/finish. `wardrobeDoorClearance` records differences from the inset layout; `syncWardrobeDoorClearance` applies/reverses them only where an installed, attached inset door overlaps that column and level. Full/half doors never recess shelves. The designer resynchronizes affected 3030 front-rail brackets (No.1 flush / No.5 recessed). Existing snapshots without this metadata stay unchanged; regenerate from the wardrobe section for the new behavior. JSON/XLSX preserve state. Run `test:wardrobe-door-clearance` and `test:wardrobe-options`.


2026-10-24: 3030 wardrobe storage joints now use adjustable brackets without fixed post drilling. Designer drafts auto-save with furniture/provenance metadata and a visible Save button. Cart/order configs carry compressed `designerSnapshot` plus `designerProjectId`; cart/history links reopen one complete design, or lay out catalog rows. Catalog items without designer geometry retain their original row and use labelled schematic previews. Browser drafts remain local; order snapshots use the existing order config persistence. Test with `scripts/verify-designer-cart-restore.ts`, `scripts/test-designer-draft.mjs`, `test:wardrobe-options`, and `test:wardrobe-door-clearance`.


2026-11-28 动态定价与开票：共享计价数据位于 data/profileMaterialPricing.json（与含包装运费重量分离），后端 app/profile_pricing.py 持久化自动/手动价与9个加工常数。后台入口 /admin/profile-pricing.html；生产环境可在 alufactory-backend 目录设置每天报价发布后运行 .venv/bin/flask --app wsgi refresh-profile-pricing（按实际虚拟环境路径调整，建议北京时间工作日11:30和15:30）。当前公开数据源只提供每日报价，初始需要累计5个交易日；未完成及异常时保留备用/上次有效价，不伪造历史数据。部署前后端后无需外部DDL，启动自动建表/迁移。账户开票信息和订单开票快照由 app/invoice.py 管理。普通/增票加收1%/10%，默认不开票且允许空信息，计费基数含运费。验证包含 scripts/verify-profile-material-pricing.ts、scripts/verify-invoices.tsx、后端 test_profile_pricing.py/test_invoices.py，及 npm run build。

2026-12-05 内置静态颜色工艺目录与后台鉴权（取代早期数据库颜色后台）：前端、离线画册与后端 AI/订单校验共用静态种子 `alufactory-backend/app/profile_colors_seed.json`（后端无 DB 表，由 `app/profile_colors.py` 直接提供只读注册表；原 `/admin/profile-colors.html` 已移除）。常规型材编辑、快速报价、设计器及展示架均先选颜色再选允许工艺（`喷砂阳极氧化` / `喷砂高定水性漆` / `喷涂砂纹`）。所有现存后台管理页（`/admin/login.html`、`ai.html`、`ai-faq.html`、`ai-conversations.html`、`profile-pricing.html`、`designer-projects.html`）统一通过 `POST /api/auth/admin/login` 与加固版 `@admin_required`（强制 `is_admin && is_active`）鉴权。验证：`node scripts/test-color-process-frontend.mjs`、`node scripts/test-color-production.mjs`、后端 `test_profile_colors.py` / `test_ai_color_process.py` / `test_admin_auth.py` 与 `npm run build`。

Product surface controls now cover plates, pegboards, marine boards and eligible accessories using data/productSurfaceProcesses.ts. Bulk edits are grouped by product surface kind; production release checks both board axes and accessory exceptions. Historical untagged items remain readable.


2026-12-09：铝型材通用单根最大长度由3000mm调整为3150mm（含边界）；配置器、快速报价、设计器绘制/编辑、家具型材上限及后端AI报价与颜色目录同步更新。原有更严格的颜色/工艺长度限制（如1500mm）继续生效。门板、板材、轴件及展示架整体尺寸限制不随型材上限调整。此前文档中的型材3000mm上限以本条为准。

2026-12-14 金属平板、洞洞板（铝、镀锌板）最大单张为1500×3000mm，允许旋转，短边和长边均须合规。商品页、快速报价、CAD、设计器配板及金属柜门自动拆分、AI 和订单校验采用此上限，取代此前1200×2400mm限制。颜色工艺可有更低上限。海洋板与海洋板门沿用各自原规格。
