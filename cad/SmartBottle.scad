part = 0; // [0:Assembly, 1:Dock, 2:LSRBase, 3:Qi2Coil, 4:Spectrometer, 5:OuterShell, 6:BIAStrips, 7:SweatPad, 8:InnerVessel, 9:NeckRing, 10:SealCollar, 11:ORing, 12:SensorLens, 13:LidPCB, 14:LidBody, 15:FlipButton, 16:ButtonAccent, 17:LidLightRing, 18:DisplayModule, 19:DisplayGlass, 20:DisplayLightRing, 21:KnurlRing, 22:AssembledExport, 23:ExplodedExport, 24:MaterialExport]
NAME = "SmartBottle";
$hl = 0;   // set by the web app: draw only part $hl (red in P0); -1 = every part, lifted apart
// openscad-web project wrapper. part=0 honours ASSEMBLY_MODE / EXPORT_PART.
// part=k renders one component. PART_FRAME="global" keeps bottle coordinates so
// exported parts stack correctly in Blender / web viewers; "bed" drops to z=0.
// Deliberately omitted vs. the openscad-web template: "Pk:NAME" engravings and ghost
// blocks, because the source spec forbids logos and render-only geometry.
PART_FRAME = "global"; // [global, bed]
$sub = 0;   // material region of a part (parts 3, 4, 7, 13, 18); 0 = whole part
module show(k) if ($hl == 0 || $hl == k || $hl == -1) translate([0, 0, $hl == -1 ? k * 10000 : 0]) children();

// ============================================================================
// 24 oz PRO-ATHLETIC SMART BOTTLE — PORTFOLIO WEB-DEMO MODEL
// Concept-stage parametric geometry for visualization; NOT a production design.
// Units: millimeters. Global datum: Z=0 is the bottom of the bottle body.
// Front direction: -Y. No materials, colors, logos, or render-only geometry.
//
// Parts 1-8: handoff geometry, nominal dimensions preserved (one bug fix: the
// sweat-pad groove polyhedron winding). Parts 9-21: smart lid stack modeled from
// the reference renders for visual completeness (proportions scaled from the
// render; threads are annular ridges, not a functional helix).
// Known non-production gaps: capacity ~585 mL (not 24 oz), single-wall vessel
// (no vacuum), no functional thread/seal design, no battery or wiring.
// ============================================================================

$fn = 96;

// ---------------------------------------------------------------------------
// GLOBAL TOLERANCE / BOOLEAN SETTINGS
// ---------------------------------------------------------------------------
EPS = 0.02;                       // Boolean overrun used for all subtractive cuts
SECTION_H = 2 * EPS;               // Thin cross-section used by hull() lofts

// ---------------------------------------------------------------------------
// USER CONTROLS
// ---------------------------------------------------------------------------
ASSEMBLY_MODE = "assembled"; // [assembled, exploded]
EXPORT_PART = "all";              // all | dock | lsr_base | qi2_coil | spectrometer
                                  // outer_shell | bia_strips | sweat_pad | inner_vessel
EXPLODE_GAP = 16;                  // Separation between exploded components, mm
EXPLODE_VESSEL_CLEARANCE = 8;      // Clear the entire chassis before raising vessel

// ---------------------------------------------------------------------------
// 1. CHARGING DOCK — part_dock
// ---------------------------------------------------------------------------
DOCK_Z_BOTTOM = -11;
DOCK_Z_TOP = 0;
DOCK_OD = 90;
DOCK_R = DOCK_OD / 2;
DOCK_TOP_BEVEL = 1.5;
DOCK_TOP_FLAT_R = DOCK_R - DOCK_TOP_BEVEL;
DOCK_CRADLE_ID = 73.6;
DOCK_CRADLE_R = DOCK_CRADLE_ID / 2;
DOCK_CRADLE_DEPTH = 2;
DOCK_LED_D = 1.5;
DOCK_LED_DEPTH = 0.7;

// ---------------------------------------------------------------------------
// 2. OVERMOLDED LSR BASE BUMPER — part_lsr_base
// ---------------------------------------------------------------------------
LSR_Z_BOTTOM = 0;
LSR_Z_TOP = 14;
LSR_OD = 72.4;
LSR_R = LSR_OD / 2;
LSR_BOTTOM_CHAMFER = 2.5;
LSR_BOTTOM_FLAT_R = LSR_R - LSR_BOTTOM_CHAMFER;
LSR_CAVITY_ID = 67;
LSR_CAVITY_R = LSR_CAVITY_ID / 2;
LSR_CAVITY_DEPTH = 10;
LSR_CAVITY_BOTTOM_Z = LSR_Z_TOP - LSR_CAVITY_DEPTH;

// ---------------------------------------------------------------------------
// 3. Qi2 COIL / NFC RING — part_qi2_coil
// ---------------------------------------------------------------------------
QI2_OD = 56;
QI2_ID = 30;
QI2_THICKNESS = 2.5;
QI2_Z_BOTTOM = LSR_CAVITY_BOTTOM_Z; // Z=4: the specified Z=3 start would intersect the pocket floor.
QI2_Z_TOP = QI2_Z_BOTTOM + QI2_THICKNESS;
QI2_GROOVE_RADII = [17.5, 21.0, 24.5];
QI2_GROOVE_WIDTH = 0.7;
QI2_GROOVE_DEPTH = 0.35;

// ---------------------------------------------------------------------------
// 4. INTERNAL LIQUID SPECTROMETER PUCK — part_spectrometer
// ---------------------------------------------------------------------------
SPEC_Z_BOTTOM = 14;
SPEC_BODY_HEIGHT = 8;
SPEC_Z_TOP = SPEC_Z_BOTTOM + SPEC_BODY_HEIGHT;
SPEC_OD = 64;
SPEC_R = SPEC_OD / 2;
SPEC_LOWER_STEP_OD = 60;
SPEC_UPPER_STEP_OD = 60;
SPEC_STEP_LOWER_H = 1;
SPEC_STEP_UPPER_H = 1;
SPEC_LENS_D = 16;
SPEC_LENS_HEIGHT = 2;
SPEC_PIN_COUNT = 6;
SPEC_PIN_OD = 1.5;
SPEC_PIN_HEIGHT = 4;
SPEC_PIN_PCD_R = 24;
SPEC_PIN_ARC_START_DEG = -165;
SPEC_PIN_ARC_STEP_DEG = 30;
SPEC_PIN_Z_BOTTOM = SPEC_Z_BOTTOM - SPEC_PIN_HEIGHT;

// ---------------------------------------------------------------------------
// 5. HOLLOW FACETED OUTER CHASSIS — part_outer_shell
// ---------------------------------------------------------------------------
SHELL_Z_BOTTOM = 14;
SHELL_Z_LOWER_END = 92;
SHELL_Z_GRIP_END = 204;
SHELL_Z_TOP = 222;
SHELL_LOWER_OD = 73;
SHELL_LOWER_R = SHELL_LOWER_OD / 2;
SHELL_BODY_CAVITY_ID = 68;
SHELL_NECK_OD = 61;
SHELL_NECK_R = SHELL_NECK_OD / 2;
SHELL_NECK_ID = 58;
// Nominal shell body wall 2.5 mm (handoff value; the wall is set by SHELL_BODY_CAVITY_ID).
SHELL_OCTAGON_OD = 79;             // Maximum finished circumdiameter
SHELL_OCTAGON_CORNER_R = 2.5;      // Rounded vertical corner radius
SHELL_OCTAGON_ROT = 270;           // One octagon vertex points toward the -Y front
SHELL_OCTAGON_VERTEX_REDUCTION = SHELL_OCTAGON_CORNER_R * (1 / cos(22.5) - 1);
SHELL_OCTAGON_RAW_R = SHELL_OCTAGON_OD / 2 + SHELL_OCTAGON_VERTEX_REDUCTION;
SHELL_OCTAGON_APOTHEM = SHELL_OCTAGON_RAW_R * cos(22.5);

// Radius of the outer shell at the center of each flat facet, as a function of Z.
function shell_facet_radius_at_z(z) =
    (z <= SHELL_Z_LOWER_END)
        ? SHELL_LOWER_R
        : (z <= SHELL_Z_GRIP_END)
            ? SHELL_LOWER_R
              + (SHELL_OCTAGON_APOTHEM - SHELL_LOWER_R)
              * (z - SHELL_Z_LOWER_END)
              / (SHELL_Z_GRIP_END - SHELL_Z_LOWER_END)
            : SHELL_OCTAGON_APOTHEM
              + (SHELL_NECK_R - SHELL_OCTAGON_APOTHEM)
              * (z - SHELL_Z_GRIP_END)
              / (SHELL_Z_TOP - SHELL_Z_GRIP_END);

// ---------------------------------------------------------------------------
// 6A. EXTERIOR ELECTRODE STRIPS — part_bia_strips
// ---------------------------------------------------------------------------
BIA_Z_BOTTOM = 96;
BIA_Z_TOP = 202;
BIA_WIDTH = 3.5;
BIA_THICKNESS = 0.7;
BIA_EMBED = 0;                     // audit: flush contact, no interference (was 0.02 overlap)
BIA_END_WIDTH = 1.0;
BIA_TIP_RUN = (BIA_WIDTH - BIA_END_WIDTH) / 2; // 45-degree plan-view end bevel
BIA_LEFT_ANGLE = -90 - 22.5;
BIA_RIGHT_ANGLE = -90 + 22.5;

// ---------------------------------------------------------------------------
// 6B. SIDE THUMB / SWEAT SENSOR PAD — part_sweat_pad
// ---------------------------------------------------------------------------
PAD_Z_BOTTOM = 184;
PAD_Z_TOP = 206;
PAD_HEIGHT = PAD_Z_TOP - PAD_Z_BOTTOM;
PAD_WIDTH = 16;
PAD_END_WIDTH = 11;
PAD_THICKNESS = 1.8;
PAD_POCKET_DEPTH = 1.0;           // pass 9: pad seated in a chamfered shell pocket
PAD_POCKET_GAP = 0.4;              // clearance around the pad at the pocket floor
PAD_POCKET_CHAMFER = 0.8;          // 45-degree pocket wall
PAD_EMBED = PAD_POCKET_DEPTH;      // audit: pad rests on pocket floor (was +0.05 overlap)
PAD_FACET_ANGLE = -90 + 67.5;
PAD_PROFILE_SLICES = 44;
PAD_GROOVE_COUNT = 8;
PAD_GROOVE_WIDTH = 0.6;
PAD_GROOVE_DEPTH = 0.45;

function pad_width_at_z(z) =
    let(t = (z - PAD_Z_BOTTOM) / PAD_HEIGHT)
    PAD_WIDTH - (PAD_WIDTH - PAD_END_WIDTH) * pow(abs(2 * t - 1), 2);

// ---------------------------------------------------------------------------
// 7. INNER VESSEL — part_inner_vessel (single wall; vacuum not modeled)
// ---------------------------------------------------------------------------
VESSEL_Z_BOTTOM = 24;
VESSEL_BODY_Z_TOP = 204;
VESSEL_Z_TOP = 222;
VESSEL_BODY_OD = 65;
VESSEL_BODY_ID = 62;
VESSEL_NECK_OD = 55;
VESSEL_NECK_ID = 52;
VESSEL_BOTTOM_WALL = 1.5;

// ---------------------------------------------------------------------------
// 8. SMART LID STACK — parts 9-21 (visual concept geometry from the renders)
// Stack, bottom to top: steel neck ring, seal collar + O-ring, sensor lens,
// lid PCB, lid body (+ flip button, orange accent, light ring), display
// module, display glass (+ light ring), knurled ring.
// ---------------------------------------------------------------------------
LID_R = 31;                        // Lid stack outer radius (Ø62)

NECK_RING_Z0 = SHELL_Z_TOP + EPS;  // 222.02: shell/vessel top faces carry the +EPS loft overrun
NECK_RING_H = 4;
NECK_RING_Z1 = NECK_RING_Z0 + NECK_RING_H;
NECK_RING_ID = 48;
NECK_RING_CHAMFER = 0.5;

COLLAR_Z0 = NECK_RING_Z1;          // 226
COLLAR_H = 10;
COLLAR_Z1 = COLLAR_Z0 + COLLAR_H;  // 236
COLLAR_OD = 50;
COLLAR_ID = 42;
COLLAR_RIDGE_OD = 52;              // Visual thread ridges (annular, not helical)
COLLAR_RIDGE_H = 1.6;
COLLAR_RIDGE_DZ = [2.5, 5.0, 7.5];

ORING_CS = 1.2;                    // Cross-section diameter
ORING_R = 25.8;                    // Centerline radius
ORING_ZC = COLLAR_Z0 + 0.1 + ORING_CS / 2;

LENS_Z0 = 236.2;
LENS_CAP_D = 24;
LENS_CAP_H = 0.6;
LENS_D = 40;
LENS_FLAT_H = 1.0;
LENS_Z1 = LENS_Z0 + LENS_CAP_H + LENS_FLAT_H;   // 237.8

PCB_Z0 = 238.6;
PCB_D = 52;
PCB_T = 1.6;
PCB_CHIP_UNDER = [5, 5, 0.4];      // Optical sensor chip facing the lens
PCB_COMP_H = 0.6;
PCB_COMPONENTS = [[-9, 5, 7, 7], [9, -6, 10, 6], [0, 14, 4, 3],
                  [-15, -8, 3, 2], [16, 9, 3, 2], [-3, -16, 6, 3]];  // [x, y, w, d]
PCB_ZMIN = PCB_Z0 - PCB_CHIP_UNDER[2];
PCB_ZMAX = PCB_Z0 + PCB_T + PCB_COMP_H;          // 240.8

LID_Z0 = NECK_RING_Z1;             // 226
LID_Z1 = 246;
LID_BOTTOM_CHAMFER = 0.6;
LID_CAVITY_D = 53;
LID_CAVITY_TOP = 241;
LID_RECESS_D = 49;
LID_RECESS_DEPTH = 1.5;
LID_LED_Z0 = 244.7;
LID_LED_Z1 = 245.7;
LID_LED_DEPTH = 0.6;
GRILLE_ANGLES = [-90 - 23, -90 + 23]; // pass 9: two 5x4 arrays flanking the front latch
GRILLE_ROWS = 4;
GRILLE_COLS = 5;
GRILLE_HOLE_D = 1.1;
GRILLE_PITCH = 1.7;
GRILLE_ZC = 236;
GRILLE_DEPTH = 1.4;

BUTTON_W = 13;
BUTTON_Z0 = 229;
BUTTON_Z1 = 243.8;                 // pass 9: lowered so light blade #17 clears the latch
BUTTON_CORNER_R = 2;
BUTTON_T_BOTTOM = 2.0;             // Proud of the lid surface at the bottom
BUTTON_T_TOP = 3.2;                // ... and at the top (flip tab)
BUTTON_ROOT = 1.9;                 // reaches the pocket floor
POCKET_FLOOR = LID_R - 1.6;        // pass 9: front latch pocket floor plane (y = -29.4)
POCKET_GAP = 0.6;
BUTTON_EMBED = 0;                  // audit: latch root touches pocket floor (was 0.05 overlap)

ACCENT_W = 9;                      // pass 9: curved recessed bar
ACCENT_ZC = 240.6;
ACCENT_H = 0.9;
ACCENT_SAG = 0.6;                  // arc rise at the ends
ACCENT_RECESS = 0.15;              // bar face below the latch face
ACCENT_SLOT = 0.6;                 // slot depth
ACCENT_EMBED = 0;                  // audit: bar rests on slot floor (was 0.05 overlap)

LID_LED_RING_R0 = 30.45;
LID_LED_RING_R1 = 31.25;          // ring fix: 0.25 mm proud of the Ø62 lid (was 30.95 + GLB patch x1.004)
LID_LED_RING_Z0 = 244.8;           // pass 9: 0.8 mm light blade
LID_LED_RING_Z1 = 245.6;           // 0.4 mm below the knurl ring's bottom face (246): no coplanar faces
LIGHT_RING_FN = 240;               // ring fix: smooth silhouette on both light blades (was $fn 96)
BLADE_R1 = LID_R + 0.25;           // ring fix: #20 outer face 0.25 mm proud of the knurl teeth and bezel (was LID_R + 0.03)

DISPLAY_D = 48.6;
DISPLAY_Z0 = 244.6;
DISPLAY_Z1 = 254.2;
GLASS_D = 44.6;
GLASS_Z1 = 255.4;
GLASS_CHAMFER = 0.4;
// Display LED ring from the handoff: ID 45 mm, top z 255.0 (not modelled; #20 is the light ring).

KNURL_Z0 = LID_Z1;                 // 246
KNURL_TEETH_Z1 = 252.6;            // pass 9: helical knurl band 246-252.6
KNURL_TWIST = (KNURL_TEETH_Z1 - LID_Z1) / LID_R * 180 / PI; // 45-degree flute lead
BLADE_Z0 = KNURL_TEETH_Z1;         // upper light blade #20, 0.8 mm
BLADE_Z1 = BLADE_Z0 + 0.8;
BLADE_CORE_R = LID_R - 0.7;
RECESS_GLASS = 1.5;                // sapphire sits 1.5 below the bezel top
KNURL_Z1 = GLASS_Z1 + RECESS_GLASS; // 256.9 (was 255; +1.9 mm overall)
BEZEL_CHAMFER = 1.6;
KNURL_ID = 49;
KNURL_TEETH = 199;                 // ring fix: 199 fine helical flutes (was 89); odd count keeps star vertices off the $fn=96 bore. A/B at Act 1/2 distance: no white hatching
KNURL_DEPTH = 0.45;                // ring fix: was 0.55, keeps the flank angle sane at the 0.98 mm pitch

// ---------------------------------------------------------------------------
// EXPLODED-VIEW OFFSETS (full exploded values; multiplied by EXPLODE_ENABLE)
// ---------------------------------------------------------------------------
EXPLODE_ENABLE = (ASSEMBLY_MODE == "exploded") ? 1 : 0;
EXF_VESSEL = SHELL_Z_TOP - VESSEL_Z_BOTTOM + EXPLODE_VESSEL_CLEARANCE;
EXF_RING   = (VESSEL_Z_TOP + EXF_VESSEL + EXPLODE_GAP) - NECK_RING_Z0;
EXF_COLLAR = (NECK_RING_Z1 + EXF_RING + EXPLODE_GAP) - COLLAR_Z0;
EXF_LENS   = (COLLAR_Z1 + EXF_COLLAR + EXPLODE_GAP) - LENS_Z0;
EXF_PCB    = (LENS_Z1 + EXF_LENS + EXPLODE_GAP) - PCB_ZMIN;
EXF_LID    = (PCB_ZMAX + EXF_PCB + EXPLODE_GAP) - LID_Z0;
EXF_DISP   = (LID_Z1 + EXF_LID + EXPLODE_GAP) - DISPLAY_Z0;
EXF_GLASS  = EXF_DISP + EXPLODE_GAP;
EXF_KNURL  = (GLASS_Z1 + EXF_GLASS + EXPLODE_GAP) - KNURL_Z0;

// Index = part number (0 unused).
EXPLODE_FULL_Z = [0,
    -4 * EXPLODE_GAP, -3 * EXPLODE_GAP, -2 * EXPLODE_GAP, -1 * EXPLODE_GAP,
    0, 0, 0, EXF_VESSEL,
    EXF_RING, EXF_COLLAR, EXF_COLLAR, EXF_LENS, EXF_PCB,
    EXF_LID, EXF_LID, EXF_LID, EXF_LID,
    EXF_DISP, EXF_GLASS, EXF_KNURL, EXF_KNURL];
PART_COUNT = 21;


// Capacity (hand calculation from parameters): ~584.95 mL / 19.78 US fl oz gross.

// ---------------------------------------------------------------------------
// SHARED 2D / LOFT HELPERS
// ---------------------------------------------------------------------------
function regular_polygon_points(n, r, rotation_deg) =
    [for (i = [0 : n - 1])
        [r * cos(rotation_deg + i * 360 / n),
         r * sin(rotation_deg + i * 360 / n)]];

module rounded_octagon_2d() {
    offset(r = SHELL_OCTAGON_CORNER_R)
        offset(delta = -SHELL_OCTAGON_CORNER_R)
            polygon(points = regular_polygon_points(
                8, SHELL_OCTAGON_RAW_R, SHELL_OCTAGON_ROT
            ));
}

module circle_section(z, d) {
    translate([0, 0, z])
        linear_extrude(height = SECTION_H, convexity = 4)
            circle(d = d);
}

module octagon_section(z) {
    translate([0, 0, z])
        linear_extrude(height = SECTION_H, convexity = 4)
            rounded_octagon_2d();
}

module ring_groove_cutter(radius, width, depth, z_top) {
    translate([0, 0, z_top - depth])
        difference() {
            cylinder(r = radius + width / 2, h = depth + EPS);
            translate([0, 0, -EPS])
                cylinder(r = radius - width / 2, h = depth + 3 * EPS);
        }
}

// ---------------------------------------------------------------------------
// COMPONENT 1 — CHARGING DOCK
// ---------------------------------------------------------------------------
module part_dock() {
    difference() {
        rotate_extrude(convexity = 10)
            polygon(points = [
                [0, DOCK_Z_BOTTOM],
                [DOCK_R, DOCK_Z_BOTTOM],
                [DOCK_R, DOCK_Z_TOP - DOCK_TOP_BEVEL],
                [DOCK_TOP_FLAT_R, DOCK_Z_TOP],
                [0, DOCK_Z_TOP]
            ]);
        translate([0, 0, DOCK_Z_TOP - DOCK_CRADLE_DEPTH])
            cylinder(r = DOCK_CRADLE_R, h = DOCK_CRADLE_DEPTH + EPS);
        // LED dimple on the front (-Y) 45-degree bevel, 0.7 mm deep along the normal.
        let(
            bevel_r = DOCK_R - DOCK_TOP_BEVEL / 2,
            bevel_z = DOCK_Z_TOP - DOCK_TOP_BEVEL / 2,
            normal_offset = DOCK_LED_DEPTH / sqrt(2)
        )
            translate([0, -(bevel_r - normal_offset), bevel_z - normal_offset])
                rotate([45, 0, 0])
                    cylinder(d = DOCK_LED_D, h = DOCK_LED_DEPTH + EPS);
    }
}

// ---------------------------------------------------------------------------
// COMPONENT 2 — OVERMOLDED LSR BASE BUMPER
// ---------------------------------------------------------------------------
module part_lsr_base() {
    difference() {
        rotate_extrude(convexity = 10)
            polygon(points = [
                [0, LSR_Z_BOTTOM],
                [LSR_BOTTOM_FLAT_R, LSR_Z_BOTTOM],
                [LSR_R, LSR_Z_BOTTOM + LSR_BOTTOM_CHAMFER],
                [LSR_R, LSR_Z_TOP],
                [0, LSR_Z_TOP]
            ]);
        translate([0, 0, LSR_CAVITY_BOTTOM_Z])
            cylinder(r = LSR_CAVITY_R, h = LSR_CAVITY_DEPTH + EPS);
    }
}

// ---------------------------------------------------------------------------
// COMPONENT 3 — Qi2 COIL / NFC RING
// ---------------------------------------------------------------------------
QI2_FERRITE_T = 0.8;   // dark ferrite backing layer under the copper winding (material split only)
module part_qi2_coil() {
    if ($sub == 0) qi2_body();
    else if ($sub == 1)   // copper winding
        intersection() { qi2_body(); translate([0, 0, QI2_Z_BOTTOM + QI2_FERRITE_T]) cylinder(d = QI2_OD + 2, h = QI2_THICKNESS); }
    else if ($sub == 2)   // ferrite shield
        intersection() { qi2_body(); translate([0, 0, QI2_Z_BOTTOM - 1]) cylinder(d = QI2_OD + 2, h = 1 + QI2_FERRITE_T); }
}
module qi2_body() {
    difference() {
        translate([0, 0, QI2_Z_BOTTOM])
            cylinder(d = QI2_OD, h = QI2_THICKNESS);
        translate([0, 0, QI2_Z_BOTTOM - EPS])
            cylinder(d = QI2_ID, h = QI2_THICKNESS + 2 * EPS);
        for (r = QI2_GROOVE_RADII)
            ring_groove_cutter(r, QI2_GROOVE_WIDTH, QI2_GROOVE_DEPTH, QI2_Z_TOP);
    }
}

// ---------------------------------------------------------------------------
// COMPONENT 4 — INTERNAL LIQUID SPECTROMETER PUCK
// ---------------------------------------------------------------------------
module part_spectrometer() {
    if ($sub == 0) spec_whole();
    else if ($sub == 1) spec_housing();
    else if ($sub == 2) spec_pins();
    else if ($sub == 3) spec_lens();
}
module spec_housing()
    rotate_extrude(convexity = 8)
        polygon(points = [
            [0, SPEC_Z_BOTTOM],
            [SPEC_LOWER_STEP_OD / 2, SPEC_Z_BOTTOM],
            [SPEC_R, SPEC_Z_BOTTOM + SPEC_STEP_LOWER_H],
            [SPEC_R, SPEC_Z_TOP - SPEC_STEP_UPPER_H],
            [SPEC_UPPER_STEP_OD / 2, SPEC_Z_TOP],
            [0, SPEC_Z_TOP]
        ]);
module spec_lens() translate([0, 0, SPEC_Z_TOP]) cylinder(d = SPEC_LENS_D, h = SPEC_LENS_HEIGHT);
module spec_pins()
    for (i = [0 : SPEC_PIN_COUNT - 1])
        rotate([0, 0, SPEC_PIN_ARC_START_DEG + i * SPEC_PIN_ARC_STEP_DEG])
            translate([SPEC_PIN_PCD_R, 0, SPEC_PIN_Z_BOTTOM])
                cylinder(d = SPEC_PIN_OD, h = SPEC_PIN_HEIGHT);
module spec_whole() {
    union() {
        rotate_extrude(convexity = 8)
            polygon(points = [
                [0, SPEC_Z_BOTTOM],
                [SPEC_LOWER_STEP_OD / 2, SPEC_Z_BOTTOM],
                [SPEC_R, SPEC_Z_BOTTOM + SPEC_STEP_LOWER_H],
                [SPEC_R, SPEC_Z_TOP - SPEC_STEP_UPPER_H],
                [SPEC_UPPER_STEP_OD / 2, SPEC_Z_TOP],
                [0, SPEC_Z_TOP]
            ]);
        translate([0, 0, SPEC_Z_TOP - EPS])
            cylinder(d = SPEC_LENS_D, h = SPEC_LENS_HEIGHT + EPS);
        // Six probes across a 150-degree arc centered on -Y.
        for (i = [0 : SPEC_PIN_COUNT - 1])
            rotate([0, 0, SPEC_PIN_ARC_START_DEG + i * SPEC_PIN_ARC_STEP_DEG])
                translate([SPEC_PIN_PCD_R, 0, SPEC_PIN_Z_BOTTOM])
                    cylinder(d = SPEC_PIN_OD, h = SPEC_PIN_HEIGHT + EPS);
    }
}

// ---------------------------------------------------------------------------
// COMPONENT 5 — HOLLOW FACETED OUTER CHASSIS
// ---------------------------------------------------------------------------
module part_outer_shell() {
    difference() {
        union() {
            translate([0, 0, SHELL_Z_BOTTOM])
                cylinder(d = SHELL_LOWER_OD, h = SHELL_Z_LOWER_END - SHELL_Z_BOTTOM + EPS);
            hull() {
                circle_section(SHELL_Z_LOWER_END - EPS, SHELL_LOWER_OD);
                octagon_section(SHELL_Z_GRIP_END - EPS);
            }
            hull() {
                octagon_section(SHELL_Z_GRIP_END - EPS);
                circle_section(SHELL_Z_TOP - EPS, SHELL_NECK_OD);
            }
        }
        translate([0, 0, SHELL_Z_BOTTOM - EPS])
            cylinder(d = SHELL_BODY_CAVITY_ID, h = (SHELL_Z_GRIP_END - SHELL_Z_BOTTOM) + 2 * EPS);
        hull() {
            circle_section(SHELL_Z_GRIP_END - EPS, SHELL_BODY_CAVITY_ID);
            circle_section(SHELL_Z_TOP - EPS, SHELL_NECK_ID);
        }
        rotate([0, 0, PAD_FACET_ANGLE + 90]) pad_pocket_cutter();
    }
}

// Pass 9: chamfered pocket for the sweat pad (floor PAD_POCKET_DEPTH below the facet).
POCKET_SLICES = 24;
function pocket_z(i, grow) = (PAD_Z_BOTTOM - grow) + i / POCKET_SLICES * (PAD_HEIGHT + 2 * grow);
module pocket_slab(i, grow, depth) {
    let(z = pocket_z(i, grow),
        w = pad_width_at_z(min(max(z, PAD_Z_BOTTOM), PAD_Z_TOP)) + 2 * grow,
        r = shell_facet_radius_at_z(z))
        if (depth > 0)
            translate([-w / 2, -r, z - EPS]) cube([w, depth, SECTION_H]);     // y from -r to -(r-depth)
        else
            translate([-w / 2, -(r + 1), z - EPS]) cube([w, 1 + EPS, SECTION_H]);
}
module pad_pocket_cutter()
    for (i = [0 : POCKET_SLICES - 1])
        hull() {
            for (j = [i, i + 1]) {
                pocket_slab(j, PAD_POCKET_GAP, PAD_POCKET_DEPTH);               // floor (inside the facet)
                pocket_slab(j, PAD_POCKET_GAP + PAD_POCKET_CHAMFER, -EPS);      // outer lip, 45 deg wall
            }
        }

// ---------------------------------------------------------------------------
// COMPONENT 6A — TWO EXTERIOR ELECTRODE / BIA STRIPS
// ---------------------------------------------------------------------------
module bia_strip_section(z, width) {
    let(r = shell_facet_radius_at_z(z) - BIA_EMBED)
        translate([-width / 2, -(r + BIA_THICKNESS), z - EPS])
            cube([width, BIA_THICKNESS, SECTION_H]);
}

module one_bia_strip(angle_deg) {
    rotate([0, 0, angle_deg + 90])
        hull() {
            bia_strip_section(BIA_Z_BOTTOM, BIA_END_WIDTH);
            bia_strip_section(BIA_Z_BOTTOM + BIA_TIP_RUN, BIA_WIDTH);
            bia_strip_section(BIA_Z_TOP - BIA_TIP_RUN, BIA_WIDTH);
            bia_strip_section(BIA_Z_TOP, BIA_END_WIDTH);
        }
}

module part_bia_strips() {
    union() {
        one_bia_strip(BIA_LEFT_ANGLE);
        one_bia_strip(BIA_RIGHT_ANGLE);
    }
}

// ---------------------------------------------------------------------------
// COMPONENT 6B — SIDE THUMB / SWEAT SENSOR PAD
// ---------------------------------------------------------------------------
module pad_profile_section(i) {
    let(
        t = i / PAD_PROFILE_SLICES,
        z = PAD_Z_BOTTOM + t * PAD_HEIGHT,
        w = pad_width_at_z(z),
        r = shell_facet_radius_at_z(z) - PAD_EMBED
    )
        translate([-w / 2, -(r + PAD_THICKNESS), z - EPS])
            cube([w, PAD_THICKNESS, SECTION_H]);
}

module pad_blank() {
    // Pairwise hulls follow the Z=204 shell-profile kink without bridging it.
    union() {
        for (i = [0 : PAD_PROFILE_SLICES - 1])
            hull() {
                pad_profile_section(i);
                pad_profile_section(i + 1);
            }
    }
}

module pad_v_groove(z_center) {
    let(
        z1 = z_center - PAD_GROOVE_WIDTH / 2,
        z2 = z_center + PAD_GROOVE_WIDTH / 2,
        xh = pad_width_at_z(z_center) / 2 + EPS,
        face_r1 = shell_facet_radius_at_z(z1) - PAD_EMBED + PAD_THICKNESS,
        face_r2 = shell_facet_radius_at_z(z2) - PAD_EMBED + PAD_THICKNESS,
        face_rc = shell_facet_radius_at_z(z_center) - PAD_EMBED + PAD_THICKNESS,
        y1 = -face_r1 - EPS,
        y2 = -face_r2 - EPS,
        yc = -(face_rc - PAD_GROOVE_DEPTH)
    )
        // Faces wound clockwise seen from outside (OpenSCAD convention). The
        // handoff winding was inverted, so the grooves were ADDED, not cut.
        polyhedron(
            points = [
                [-xh, y1, z1], [ xh, y1, z1],
                [ xh, y2, z2], [-xh, y2, z2],
                [-xh, yc, z_center], [xh, yc, z_center]
            ],
            faces = [
                [4, 3, 0],
                [2, 5, 1],
                [3, 2, 1, 0],
                [4, 5, 2, 3],
                [0, 1, 5, 4]
            ],
            convexity = 6
        );
}

// Micro-electrode contact pins at the floor of each thumb groove (illustrative, material split).
PAD_PIN_COUNT = 5;                 // pass 9: one straight row of 5 gold dots on the upper groove
PAD_PIN_D = 0.7;
PAD_PIN_PITCH = 1.7;
function pad_groove_z(i) = PAD_Z_BOTTOM + 3.0 + i * ((PAD_HEIGHT - 6.0) / (PAD_GROOVE_COUNT - 1));
module pad_pins()
    rotate([0, 0, PAD_FACET_ANGLE + 90])
        for (j = [0 : PAD_PIN_COUNT - 1])
            let(zc = pad_groove_z(PAD_GROOVE_COUNT - 2),
                face_rc = shell_facet_radius_at_z(zc) - PAD_EMBED + PAD_THICKNESS,
                x = (j - (PAD_PIN_COUNT - 1) / 2) * PAD_PIN_PITCH)
                translate([x, -(face_rc - 0.3), zc])
                    rotate([90, 0, 0])
                        cylinder(d = PAD_PIN_D, h = 0.42, $fn = 20);
module part_sweat_pad() {
    if ($sub == 0) union() { sweat_pad_body(); pad_pins(); }
    else if ($sub == 1) sweat_pad_body();
    else if ($sub == 2) pad_pins();
}
module sweat_pad_body() {
    difference() {
        rotate([0, 0, PAD_FACET_ANGLE + 90])
            pad_blank();
        rotate([0, 0, PAD_FACET_ANGLE + 90])
            for (i = [0 : PAD_GROOVE_COUNT - 1]) {
                let(zc = PAD_Z_BOTTOM + 3.0
                        + i * ((PAD_HEIGHT - 6.0) / (PAD_GROOVE_COUNT - 1)))
                    pad_v_groove(zc);
            }
    }
}

// ---------------------------------------------------------------------------
// COMPONENT 7 — INNER VESSEL (single wall placeholder)
// ---------------------------------------------------------------------------
module part_inner_vessel() {
    difference() {
        union() {
            translate([0, 0, VESSEL_Z_BOTTOM])
                cylinder(d = VESSEL_BODY_OD, h = VESSEL_BODY_Z_TOP - VESSEL_Z_BOTTOM + EPS);
            hull() {
                circle_section(VESSEL_BODY_Z_TOP - EPS, VESSEL_BODY_OD);
                circle_section(VESSEL_Z_TOP - EPS, VESSEL_NECK_OD);
            }
        }
        translate([0, 0, VESSEL_Z_BOTTOM + VESSEL_BOTTOM_WALL])
            cylinder(d = VESSEL_BODY_ID,
                     h = VESSEL_BODY_Z_TOP - VESSEL_Z_BOTTOM - VESSEL_BOTTOM_WALL + 2 * EPS);
        hull() {
            circle_section(VESSEL_BODY_Z_TOP - EPS, VESSEL_BODY_ID);
            circle_section(VESSEL_Z_TOP - EPS, VESSEL_NECK_ID);
        }
    }
}

// ---------------------------------------------------------------------------
// COMPONENTS 9-21 — SMART LID STACK
// ---------------------------------------------------------------------------
module part_neck_ring() {
    rotate_extrude(convexity = 4)
        polygon(points = [
            [NECK_RING_ID / 2, NECK_RING_Z0],
            [LID_R - NECK_RING_CHAMFER, NECK_RING_Z0],
            [LID_R, NECK_RING_Z0 + NECK_RING_CHAMFER],
            [LID_R, NECK_RING_Z1 - NECK_RING_CHAMFER],
            [LID_R - NECK_RING_CHAMFER, NECK_RING_Z1],
            [NECK_RING_ID / 2, NECK_RING_Z1]
        ]);
}

module part_seal_collar() {
    union() {
        rotate_extrude(convexity = 4)
            polygon(points = [
                [COLLAR_ID / 2, COLLAR_Z0], [COLLAR_OD / 2, COLLAR_Z0],
                [COLLAR_OD / 2, COLLAR_Z1], [COLLAR_ID / 2, COLLAR_Z1]
            ]);
        for (dz = COLLAR_RIDGE_DZ)
            rotate_extrude(convexity = 4)
                polygon(points = [
                    [COLLAR_OD / 2 - 0.1, COLLAR_Z0 + dz - COLLAR_RIDGE_H / 2],
                    [COLLAR_RIDGE_OD / 2, COLLAR_Z0 + dz],
                    [COLLAR_OD / 2 - 0.1, COLLAR_Z0 + dz + COLLAR_RIDGE_H / 2]
                ]);
    }
}

module part_o_ring() {
    rotate_extrude(convexity = 4)
        translate([ORING_R, ORING_ZC])
            circle(d = ORING_CS, $fn = 24);
}

module part_sensor_lens() {
    hull() {
        translate([0, 0, LENS_Z0])
            cylinder(d = LENS_CAP_D, h = 0.01);
        translate([0, 0, LENS_Z0 + LENS_CAP_H])
            cylinder(d = LENS_D, h = LENS_FLAT_H);
    }
}

// Gold ENIG features (illustrative): component end pads, traces, edge pads, header pins.
PCB_TOP = PCB_Z0 + PCB_T;
PCB_GOLD_T = 0.05;
module pcb_gold() {
    for (c = PCB_COMPONENTS, sx = [-1, 1])     // end-terminal pads, 0.5 visible past each end
        translate([c[0] + sx * (c[2] / 2) - 0.7, c[1] - c[3] * 0.4, PCB_TOP - EPS])
            cube([1.4, c[3] * 0.8, PCB_GOLD_T + EPS]);
    for (c = PCB_COMPONENTS)                    // traces to the central via ring
        hull() {
            translate([c[0], c[1], PCB_TOP - EPS]) cylinder(d = 0.3, h = PCB_GOLD_T * 0.8 + EPS, $fn = 8);
            translate([0, 0, PCB_TOP - EPS]) cylinder(d = 0.3, h = PCB_GOLD_T * 0.8 + EPS, $fn = 8);
        }
    translate([0, 0, PCB_TOP - EPS])
        difference() { cylinder(d = 3.2, h = PCB_GOLD_T + EPS, $fn = 32); translate([0, 0, -1]) cylinder(d = 1.4, h = 2, $fn = 24); }
    for (a = [0 : 22.5 : 359])                  // edge pads
        rotate([0, 0, a + 11.25]) translate([23.6, -0.6, PCB_TOP - EPS]) cube([1.6, 1.2, PCB_GOLD_T + EPS]);
    for (i = [0 : 5])                           // header pins
        translate([-5 + i * 2, -20.5, PCB_TOP - EPS]) cylinder(d = 0.7, h = PCB_COMP_H + EPS, $fn = 16);
}
module part_lid_pcb() {
    if ($sub == 0) union() { pcb_board(); pcb_gold(); }
    else if ($sub == 1) pcb_board();
    else if ($sub == 2) pcb_gold();
}
module pcb_board() {
    union() {
        translate([0, 0, PCB_Z0])
            cylinder(d = PCB_D, h = PCB_T);
        translate([-PCB_CHIP_UNDER[0] / 2, -PCB_CHIP_UNDER[1] / 2, PCB_ZMIN])
            cube([PCB_CHIP_UNDER[0], PCB_CHIP_UNDER[1], PCB_CHIP_UNDER[2] + EPS]);
        for (c = PCB_COMPONENTS)
            translate([c[0] - c[2] / 2, c[1] - c[3] / 2, PCB_Z0 + PCB_T - EPS])
                cube([c[2], c[3], PCB_COMP_H + EPS]);
    }
}

module part_lid_body() {
    grille_deg = GRILLE_PITCH / LID_R * 180 / PI;
    difference() {
        rotate_extrude(convexity = 6)
            polygon(points = [
                [0, LID_Z0],
                [LID_R - LID_BOTTOM_CHAMFER, LID_Z0],
                [LID_R, LID_Z0 + LID_BOTTOM_CHAMFER],
                [LID_R, LID_Z1],
                [0, LID_Z1]
            ]);
        // Underside cavity for collar, O-ring, lens and PCB.
        translate([0, 0, LID_Z0 - EPS])
            cylinder(d = LID_CAVITY_D, h = LID_CAVITY_TOP - LID_Z0 + EPS);
        // Top recess for the display module.
        translate([0, 0, LID_Z1 - LID_RECESS_DEPTH])
            cylinder(d = LID_RECESS_D, h = LID_RECESS_DEPTH + EPS);
        // Groove for the lid light ring.
        translate([0, 0, LID_LED_Z0])
            difference() {
                cylinder(r = LID_R + 1, h = LID_LED_Z1 - LID_LED_Z0);
                translate([0, 0, -EPS])
                    cylinder(r = LID_R - LID_LED_DEPTH, h = LID_LED_Z1 - LID_LED_Z0 + 2 * EPS);
            }
        // Pass 9: front latch pocket (flat floor, rounded corners).
        hull()
            for (sx = [-1, 1], zc = [BUTTON_Z0 - POCKET_GAP + BUTTON_CORNER_R, BUTTON_Z1 + POCKET_GAP - BUTTON_CORNER_R])
                translate([sx * (BUTTON_W / 2 + POCKET_GAP - BUTTON_CORNER_R), -POCKET_FLOOR, zc])
                    rotate([90, 0, 0]) cylinder(r = BUTTON_CORNER_R, h = 4, $fn = 32);
        // Breath / WBGT grilles: two 5x4 arrays flanking the latch.
        for (ga = GRILLE_ANGLES, i = [0 : GRILLE_ROWS - 1], j = [0 : GRILLE_COLS - 1])
            rotate([0, 0, ga + (j - (GRILLE_COLS - 1) / 2) * grille_deg])
                translate([LID_R - GRILLE_DEPTH, 0,
                           GRILLE_ZC + (i - (GRILLE_ROWS - 1) / 2) * GRILLE_PITCH])
                    rotate([0, 90, 0])
                        cylinder(d = GRILLE_HOLE_D, h = GRILLE_DEPTH + 1, $fn = 16);
    }
}

module part_flip_button() {
    // Front (-Y) flip tab; inner face sits on the latch-pocket floor plane.
    difference() {
        hull()
            for (sx = [-1, 1], zc = [BUTTON_Z0 + BUTTON_CORNER_R, BUTTON_Z1 - BUTTON_CORNER_R])
                let(t = (zc < (BUTTON_Z0 + BUTTON_Z1) / 2) ? BUTTON_T_BOTTOM : BUTTON_T_TOP)
                    translate([sx * (BUTTON_W / 2 - BUTTON_CORNER_R), -(LID_R - BUTTON_ROOT), zc])
                        rotate([90, 0, 0])
                            cylinder(r = BUTTON_CORNER_R, h = BUTTON_ROOT + t, $fn = 32);
        translate([-20, -(POCKET_FLOOR - BUTTON_EMBED), BUTTON_Z0 - 1])
            cube([40, 40, BUTTON_Z1 - BUTTON_Z0 + 2]);
        accent_arc(ACCENT_H + 0.3, -1, ACCENT_SLOT);   // slot for the orange bar
    }
}

// Latch front face: y = -(LID_R + t(z)), t linear between the corner-circle centers.
function button_t(z) = let(z0 = BUTTON_Z0 + BUTTON_CORNER_R, z1 = BUTTON_Z1 - BUTTON_CORNER_R)
    BUTTON_T_BOTTOM + (BUTTON_T_TOP - BUTTON_T_BOTTOM) * (z - z0) / (z1 - z0);
ACCENT_SEGS = 16;
function accent_z(x) = ACCENT_ZC + ACCENT_SAG * pow(2 * x / ACCENT_W, 2);
// Smile-curved bar following the latch face; depth measured inward from (face - offset).
module accent_arc(h, y_out, y_in)
    // Band between (face + y_out) and (face + y_in); positive = into the latch.
    for (k = [0 : ACCENT_SEGS - 1])
        hull()
            for (x = [-ACCENT_W / 2 + k * ACCENT_W / ACCENT_SEGS, -ACCENT_W / 2 + (k + 1) * ACCENT_W / ACCENT_SEGS])
                let(z = accent_z(x), yf = -(LID_R + button_t(z)))
                    translate([x, yf + y_out, z]) rotate([-90, 0, 0]) cylinder(d = h, h = y_in - y_out, $fn = 16);

module part_button_accent()   // recessed ACCENT_RECESS below the latch face, sits on the slot floor
    accent_arc(ACCENT_H, ACCENT_RECESS, ACCENT_SLOT + ACCENT_EMBED);

module part_lid_light_ring() {
    rotate_extrude(convexity = 4, $fn = LIGHT_RING_FN)
        polygon(points = [
            [LID_LED_RING_R0, LID_LED_RING_Z0], [LID_LED_RING_R1, LID_LED_RING_Z0],
            [LID_LED_RING_R1, LID_LED_RING_Z1], [LID_LED_RING_R0, LID_LED_RING_Z1]
        ]);
}

DISPLAY_FRAME_W = 1.0;   // stainless frame ring around the AMOLED panel (material split only)
module part_display_module() {
    if ($sub == 0 || $sub == 1)   // panel (0 = whole module, same solid as before)
        translate([0, 0, DISPLAY_Z0])
            cylinder(d = ($sub == 0) ? DISPLAY_D : DISPLAY_D - 2 * DISPLAY_FRAME_W, h = DISPLAY_Z1 - DISPLAY_Z0);
    else if ($sub == 2)
        translate([0, 0, DISPLAY_Z0])
            difference() {
                cylinder(d = DISPLAY_D, h = DISPLAY_Z1 - DISPLAY_Z0);
                translate([0, 0, -1]) cylinder(d = DISPLAY_D - 2 * DISPLAY_FRAME_W, h = DISPLAY_Z1 - DISPLAY_Z0 + 2);
            }
}

module part_display_glass() {
    // Hull of two discs (a revolved profile reported non-manifold in the engine).
    hull() {
        translate([0, 0, DISPLAY_Z1])
            cylinder(d = GLASS_D, h = GLASS_Z1 - GLASS_CHAMFER - DISPLAY_Z1);
        translate([0, 0, DISPLAY_Z1])
            cylinder(d = GLASS_D - 2 * GLASS_CHAMFER, h = GLASS_Z1 - DISPLAY_Z1);
    }
}

module part_display_light_ring()   // pass 9: upper 0.8 mm light blade under the bezel
    rotate_extrude(convexity = 4, $fn = LIGHT_RING_FN)
        polygon(points = [
            [BLADE_CORE_R + 0.05, BLADE_Z0 + 0.02], [BLADE_R1, BLADE_Z0 + 0.02],
            [BLADE_R1, BLADE_Z1 - 0.02], [BLADE_CORE_R + 0.05, BLADE_Z1 - 0.02]
        ]);

function knurl_points() =
    [for (i = [0 : 2 * KNURL_TEETH - 1])
        let(a = i * 180 / KNURL_TEETH, r = (i % 2 == 0) ? LID_R : LID_R - KNURL_DEPTH)
            [r * cos(a), r * sin(a)]];

module part_knurl_ring() {
    union() {
        // 45-degree helical flutes, 246 - 252.6
        difference() {
            translate([0, 0, KNURL_Z0])
                linear_extrude(height = KNURL_TEETH_Z1 - KNURL_Z0 + EPS, twist = -KNURL_TWIST, slices = 24, convexity = 4)
                    polygon(points = knurl_points());
            translate([0, 0, KNURL_Z0 - EPS])
                cylinder(d = KNURL_ID, h = KNURL_TEETH_Z1 - KNURL_Z0 + 3 * EPS);
        }
        // blade groove core + smooth gunmetal bezel; sapphire recessed RECESS_GLASS
        rotate_extrude(convexity = 6)
            polygon(points = [
                [KNURL_ID / 2, KNURL_TEETH_Z1], [BLADE_CORE_R, KNURL_TEETH_Z1],
                [BLADE_CORE_R, BLADE_Z1], [LID_R, BLADE_Z1],
                [LID_R, KNURL_Z1 - BEZEL_CHAMFER], [LID_R - BEZEL_CHAMFER, KNURL_Z1],
                [GLASS_D / 2 + 2.1, KNURL_Z1], [GLASS_D / 2 + 0.6, GLASS_Z1 + 0.05],
                [KNURL_ID / 2, GLASS_Z1 + 0.05]
            ]);
    }
}

// ============================================================================
// ASSEMBLY CONTROLLER, EXPLODED VIEW, AND EXPORT SELECTOR
// ============================================================================
module part_by_index(k) {
    if (k == 1) part_dock();
    else if (k == 2) part_lsr_base();
    else if (k == 3) part_qi2_coil();
    else if (k == 4) part_spectrometer();
    else if (k == 5) part_outer_shell();
    else if (k == 6) part_bia_strips();
    else if (k == 7) part_sweat_pad();
    else if (k == 8) part_inner_vessel();
    else if (k == 9) part_neck_ring();
    else if (k == 10) part_seal_collar();
    else if (k == 11) part_o_ring();
    else if (k == 12) part_sensor_lens();
    else if (k == 13) part_lid_pcb();
    else if (k == 14) part_lid_body();
    else if (k == 15) part_flip_button();
    else if (k == 16) part_button_accent();
    else if (k == 17) part_lid_light_ring();
    else if (k == 18) part_display_module();
    else if (k == 19) part_display_glass();
    else if (k == 20) part_display_light_ring();
    else if (k == 21) part_knurl_ring();
    else if (k == 22) assembly_layout(0);
    else if (k == 23) assembly_layout(1);
    else if (k == 24) material_export_layout();
}

// Every material region in bottle-global Z, spread on a 150 mm XY grid so one STL
// carries all of them; the web pipeline splits by grid cell and removes the offset.
MATERIAL_REGIONS = [[1,0],[2,0],[3,1],[3,2],[4,1],[4,2],[4,3],[5,0],[6,0],[7,1],[7,2],[8,0],[9,0],
                    [10,0],[11,0],[12,0],[13,1],[13,2],[14,0],[15,0],[16,0],[17,0],[18,1],[18,2],
                    [19,0],[20,0],[21,0]];
MATERIAL_GRID_PITCH = 150;
MATERIAL_GRID_COLS = 6;
module material_export_layout() {
    echo(EXPLODE_FULL_Z = EXPLODE_FULL_Z);
    // read by pipeline/export_geo.py, which splits this layout into per-region STLs
    echo(MATERIAL_REGIONS = MATERIAL_REGIONS);
    echo(MATERIAL_GRID_PITCH = MATERIAL_GRID_PITCH);
    echo(MATERIAL_GRID_COLS = MATERIAL_GRID_COLS);
    for (i = [0 : len(MATERIAL_REGIONS) - 1])
        translate([(i % MATERIAL_GRID_COLS) * MATERIAL_GRID_PITCH, floor(i / MATERIAL_GRID_COLS) * MATERIAL_GRID_PITCH, 0])
            part_by_index(MATERIAL_REGIONS[i][0], $sub = MATERIAL_REGIONS[i][1]);
}

// enable = 0: assembled; 1: exploded. Every component wrapped in show(k).
module assembly_layout(enable) {
    for (k = [1 : PART_COUNT])
        show(k) translate([0, 0, EXPLODE_FULL_Z[k] * enable]) part_by_index(k);
}

module assembly_assembled() assembly_layout(0);
module assembly_exploded() assembly_layout(1);

// Legacy string selector from the handoff file (bottle-global coordinates).
module selected_component() {
    if (EXPORT_PART == "dock") part_dock();
    else if (EXPORT_PART == "lsr_base") part_lsr_base();
    else if (EXPORT_PART == "qi2_coil") part_qi2_coil();
    else if (EXPORT_PART == "spectrometer") part_spectrometer();
    else if (EXPORT_PART == "outer_shell") part_outer_shell();
    else if (EXPORT_PART == "bia_strips") part_bia_strips();
    else if (EXPORT_PART == "sweat_pad") part_sweat_pad();
    else if (EXPORT_PART == "inner_vessel") part_inner_vessel();
    else if (EXPORT_PART == "all") {
        if (ASSEMBLY_MODE == "exploded") assembly_exploded();
        else assembly_assembled();
    } else echo(str("ERROR: Unknown EXPORT_PART selector: ", EXPORT_PART));
}

// Lowest Z of each part in bottle-global coordinates (for PART_FRAME="bed").
PART_Z_MIN = [0, DOCK_Z_BOTTOM, LSR_Z_BOTTOM, QI2_Z_BOTTOM, SPEC_PIN_Z_BOTTOM,
              SHELL_Z_BOTTOM, BIA_Z_BOTTOM - EPS, PAD_Z_BOTTOM - EPS, VESSEL_Z_BOTTOM,
              NECK_RING_Z0, COLLAR_Z0, ORING_ZC - ORING_CS / 2, LENS_Z0, PCB_ZMIN,
              LID_Z0, BUTTON_Z0, ACCENT_ZC - ACCENT_H, LID_LED_RING_Z0, DISPLAY_Z0, DISPLAY_Z1,
              BLADE_Z0, KNURL_Z0, 0, 0];

if (ASSEMBLY_MODE != "assembled" && ASSEMBLY_MODE != "exploded")
    echo(str("ERROR: Unknown ASSEMBLY_MODE: ", ASSEMBLY_MODE));

// ---------------------------------------------------------------------------
// QA: INTERFERENCE CHECKS (honour ASSEMBLY_MODE). Empty result = no overlap.
// QA_PAIR: one pair. QA_LID: union of every lid-stack pair that must not touch
// volumetrically (audit: embeds removed, so latch-lid and accent-latch are checked too).
// ---------------------------------------------------------------------------
QA_PAIR = 0; // [0:Off, 1:Dock-LSR, 2:LSR-Qi2, 3:LSR-Spectrometer, 4:LSR-Shell, 5:Qi2-Spectrometer, 6:Spectrometer-Shell, 7:Spectrometer-Vessel, 8:Shell-Strips, 9:Shell-Pad, 10:Shell-Vessel]
QA_PAIRS = [[0, 0], [1, 2], [2, 3], [2, 4], [2, 5], [3, 4], [4, 5], [4, 8], [5, 6], [5, 7], [5, 8]];
QA_LID = false;
QA_LID_PAIRS = [[9, 5], [9, 8], [9, 10], [9, 11], [9, 14], [10, 8], [10, 11], [10, 12], [10, 14],
                [11, 14], [12, 13], [12, 14], [12, 8], [13, 14], [14, 5], [14, 8], [14, 17],
                [14, 18], [14, 21], [15, 5], [15, 17], [15, 21], [16, 21], [17, 21], [18, 19],
                [18, 20], [18, 21], [19, 20], [19, 21], [20, 21], [14, 15], [15, 16]];
module placed_part(k) translate([0, 0, EXPLODE_FULL_Z[k] * EXPLODE_ENABLE]) part_by_index(k);

if (QA_LID)
    union() {
        for (p = QA_LID_PAIRS)
            intersection() {
                placed_part(p[0]);
                placed_part(p[1]);
            }
    }
else if (QA_PAIR > 0)
    intersection() {
        placed_part(QA_PAIRS[QA_PAIR][0]);
        placed_part(QA_PAIRS[QA_PAIR][1]);
    }
else if (part == 0)
    selected_component();
else
    translate([0, 0, (PART_FRAME == "bed" && part <= PART_COUNT) ? -PART_Z_MIN[part] : 0])
        part_by_index(part);
