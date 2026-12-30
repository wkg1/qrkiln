// QRKiln | Desktop sorting tray for one layer of rounded tags.
// SPDX-License-Identifier: MIT
// The clipped corner is top left. Follow the arrow, then move down a row.

/* [Grid] */
// Pockets across the tray
columns = 3; // [1:1:6]
// Pockets from top to bottom
rows = 3; // [1:1:6]
// Horizontal center spacing in mm. First center is half a pitch from the left.
pitch_x = 60; // [42:0.1:144]
// Vertical center spacing in mm. First center is half a pitch from the top.
pitch_y = 60; // [40:0.1:144]

/* [One finished tag] */
// Actual width, before adding clearance (mm)
tag_width = 40; // [24:0.1:96]
// Actual height, including the caption band (mm)
tag_height = 48.2; // [32:0.1:116]
// Radius of each corner on the tag (mm)
tag_radius = 4.08; // [0:0.01:30]
// Overall thickness of one tag (mm)
tag_thickness = 3; // [1.6:0.05:8]
// Gap on EACH edge of the tag (mm)
clearance = 0.4; // [0.15:0.05:1.2]

/* [Handling] */
// How much of the tag stands above the rim (mm)
exposure = 0.75; // [0.3:0.05:1.5]
// Thickness below the tag (mm)
floor_thickness = 1.8; // [1.4:0.1:3]
// Extent of the two finger scoops beyond the sides of the pocket (mm)
finger_reach = 6.8; // [4:0.1:10]
// Width of the ledge under each edge of the tag, around the push-out hole (mm)
ledge = 6.5; // [4:0.1:10]

/* [Hidden] */
width = columns * pitch_x;
height = rows * pitch_y;
depth = tag_thickness - exposure;
rim = floor_thickness + depth;
pocket_w = tag_width + 2 * clearance;
pocket_h = tag_height + 2 * clearance;
pocket_r = tag_radius + clearance;
side = (pitch_x - pocket_w) / 2;
scoop_r = finger_reach + 3;
bevel = 0.4;
eps = 0.01;
$fn = 64;

function within(v, lo, hi) = is_num(v) && v >= lo && v <= hi;
function count_ok(v) = within(v, 1, 6) && floor(v) == v;

module validate() {
    assert(count_ok(rows) && count_ok(columns), "Use 1 to 6 whole rows and columns.");
    assert(within(pitch_x,42,144) && within(pitch_y,40,144), "Check the grid spacing.");
    assert(within(tag_width,24,96) && within(tag_height,32,116), "Check the tag size.");
    assert(within(tag_thickness,1.6,8) && within(exposure,0.3,1.5) && depth >= 1.25,
           "Leave a pocket at least 1.25 mm deep.");
    assert(within(clearance,0.15,1.2) && within(floor_thickness,1.4,3),
           "Check the gap and floor thickness.");
    assert(within(finger_reach,4,10) && within(ledge,4,10), "Check scoop reach and ledge width.");
    assert(within(tag_radius,0,min(30,tag_width/2-1,tag_height/2-scoop_r-1)),
           "Reduce the corner radius or scoop reach to keep straight sides.");
    assert(min(tag_width,tag_height) - 2*ledge >= 14, "Reduce ledge width for a 14 mm opening.");
    assert(side >= max(9,finger_reach+2.4), "Increase X spacing for the scoops and numbers.");
    assert(pitch_y >= max(pocket_h+6.4, 2*(scoop_r+15)), "Increase Y spacing for the arrow and scoops.");
    children();
}

module round_rect(w,h,r) {
    hull() for (x=[-1,1], y=[-1,1]) translate([x*(w/2-r),y*(h/2-r)]) circle(r);
}

// One clipped corner gives a tactile origin. All other corners are R5.
module outline(inset) {
    hull() {
        for (p=[[5,5],[width-5,5],[width-5,height-5]]) translate(p) circle(5-inset);
        for (p=[[1.2,height-8],[8,height-1.2]]) translate(p) circle(1.2-inset);
    }
}

// A 0.4 mm lead-in keeps the nominal clearance along the straight walls.
module tapered(z,extra=0) {
    translate([0,0,z]) linear_extrude(rim-z-bevel) children(0);
    hull() {
        translate([0,0,rim-bevel-eps]) linear_extrude(eps) children(0);
        translate([0,0,rim-eps]) linear_extrude(eps+extra) children(1);
    }
}

module pocket() {
    translate([0,0,-eps]) linear_extrude(floor_thickness+2*eps)
        round_rect(tag_width-2*ledge,tag_height-2*ledge,max(3,tag_radius-ledge));
    // Extend cutters just past the top to avoid coplanar faces.
    tapered(floor_thickness,eps) {
        round_rect(pocket_w,pocket_h,pocket_r);
        round_rect(pocket_w+2*bevel,pocket_h+2*bevel,pocket_r+bevel);
    }
    for (s=[-1,1]) translate([s*(pocket_w/2-3),0,0])
        tapered(floor_thickness,eps) {
            circle(scoop_r);
            circle(scoop_r+bevel);
        }
}

// Draw the recessed slot numbers with round strokes. No font files needed.
function strokes(n) = [
    [[1,0],[2,0],[3,1],[3,4],[2,5],[1,5],[0,4],[0,1],[1,0]],
    [[0.3,4],[1.6,5],[1.6,0],[-1,-1],[0.4,0],[2.8,0]],
    [[0,4],[1,5],[2,5],[3,4.2],[3,3.3],[0,0],[3,0]],
    [[0,5],[3,5],[1.2,2.8],[2,2.8],[3,2],[3,1],[2,0],[1,0],[0,0.7]],
    [[2.4,0],[2.4,5],[0,1.6],[3,1.6]],
    [[3,5],[0,5],[0,2.8],[2.2,2.8],[3,2],[3,1],[2,0],[1,0],[0,0.7]],
    [[2.6,5],[1.5,5],[0,3],[0,1],[1,0],[2,0],[3,1],[3,2],[2.2,2.8],[0,2.8]],
    [[0,5],[3,5],[0.8,0]],
    [[1,2.5],[0,3.3],[0,4.2],[1,5],[2,5],[3,4.2],[3,3.3],[2,2.5],[1,2.5],
     [0,1.7],[0,0.8],[1,0],[2,0],[3,0.8],[3,1.7],[2,2.5]],
    [[0.4,0],[1.5,0],[3,2],[3,4],[2,5],[1,5],[0,4],[0,3],[0.8,2.2],[3,2.2]]
][n];

module digit(n) {
    line = strokes(n);
    translate([-1.35,-2.5])
        for (i=[1:len(line)-1]) if (min(line[i-1].x,line[i].x) >= 0)
            hull() for (j=[i-1,i]) translate([0.9*line[j].x,line[j].y]) circle(0.46,$fn=16);
}

module number(n) {
    if (n < 10) digit(n);
    else scale([0.86,1]) {
        translate([-2.1,0]) digit(floor(n/10));
        translate([ 2.1,0]) digit(n%10);
    }
}

module marks() {
    translate([side/2,height-10.5])
        polygon([[-3.2,-1],[0,-1],[0,-3.2],[3.5,0],[0,3.2],[0,1],[-3.2,1]]);
    for (r=[0:rows-1], c=[0:columns-1])
        translate([c*pitch_x+side/2,height-(r+1)*pitch_y+6.5]) number(1+r*columns+c);
}

module tray() {
    difference() {
        tapered(0) {
            outline(0);
            outline(bevel);
        }
        for (r=[0:rows-1], c=[0:columns-1])
            translate([(c+0.5)*pitch_x,height-(r+0.5)*pitch_y,0]) pocket();
        translate([0,0,rim-0.95]) linear_extrude(0.95+eps) marks();
    }
}

validate() tray();
