//! The storyboard's `look` (ADR 48): the default, or `board`, a hand-drawn look on a dark board with two colours.
//! The board redraws what the scenes draw rather than each scene choosing colours: the palette's own colours are
//! swapped in a frame's display list and in svg markup, and every box is drawn by hand (ADR 57), so every scene type
//! takes the look.

use crate::color::Color;
use crate::display::{BoxStyle, Cmd, DisplayList, Item, Paint, Rect, Shadow, Stroke, Transform};
use crate::rough::{self, Hand};
use crate::text::{Face, ShapedRun, Style, shape};
use kurbo::{Affine, BezPath, PathEl, Point, Shape};
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};

static BOARD: AtomicBool = AtomicBool::new(false);

/// Sets the look for what is drawn from now on; a project sets it from its storyboard.
pub fn set_board(on: bool) {
    BOARD.store(on, Ordering::Relaxed);
}

/// Whether the board look is on.
pub fn board() -> bool {
    BOARD.load(Ordering::Relaxed)
}

/// The board itself.
pub const BOARD_BG: Color = Color::rgba8(0x16, 0x17, 0x14, 1.0);
pub const GREEN: Color = Color::rgba8(0x52, 0xd2, 0x8a, 1.0);
pub const ORANGE: Color = Color::rgba8(0xf0, 0x7b, 0x4c, 1.0);
pub const CHALK: Color = Color::rgba8(0xec, 0xe9, 0xe0, 1.0);
pub const CHALK_MUTED: Color = Color::rgba8(0xa6, 0xa3, 0x97, 1.0);
const CHALK_FAINT: Color = Color::rgba8(0x6e, 0x6d, 0x66, 1.0);
const PANEL: Color = Color::rgba8(0x20, 0x21, 0x1d, 1.0);

/// The board's shades for the slices of a pie or the rows of a one-series chart, where its two colours would repeat
/// after the first two: the chalk, then deeper and lighter green, orange and chalk, each told apart from the last.
pub const SLICES: [Color; 8] = [
    GREEN,
    ORANGE,
    CHALK,
    CHALK_MUTED,
    Color::rgba8(0x2a, 0x9d, 0x63, 1.0),
    Color::rgba8(0xc2, 0x5a, 0x33, 1.0),
    Color::rgba8(0xd8, 0xc9, 0xa0, 1.0),
    Color::rgba8(0x9f, 0xe6, 0xbe, 1.0),
];

/// Each palette colour (src/components/theme.ts, tones.ts) and its colour on the board, by RGB.
const SWAPS: &[([u8; 3], Color)] = &[
    ([0x7c, 0x8c, 0xff], GREEN),
    ([0x3d, 0xdc, 0x97], GREEN),
    ([0xff, 0x6b, 0x7a], ORANGE),
    // Two colours only: a warning is part of the problem.
    ([0xfb, 0xbf, 0x24], ORANGE),
    // The pen's own yellow: labels are written in green, as what is normal is.
    ([0xff, 0xe0, 0x66], GREEN),
    ([0xf2, 0xf4, 0xf8], CHALK),
    ([0x90, 0x97, 0xa8], CHALK_MUTED),
    ([0x8f, 0x98, 0xad], CHALK_MUTED),
    ([0x5b, 0x61, 0x72], CHALK_FAINT),
    ([0x07, 0x08, 0x0c], BOARD_BG),
    ([22, 25, 34], PANEL),
    ([0x1a, 0x1d, 0x28], PANEL),
    // The plain look's navy panels and windows.
    ([0x1d, 0x21, 0x36], PANEL),
    ([0x16, 0x1a, 0x2a], PANEL),
    ([0x0d, 0x0f, 0x16], PANEL),
    ([0x0b, 0x0d, 0x13], PANEL),
    ([0x17, 0x1a, 0x23], PANEL),
    ([0x1c, 0x20, 0x33], PANEL),
    ([0x15, 0x18, 0x26], PANEL),
    ([0x24, 0x26, 0x2d], PANEL),
    ([0x1b, 0x1d, 0x24], PANEL),
    ([0x22, 0x24, 0x2b], PANEL),
    ([0x16, 0x1a, 0x30], PANEL),
    ([0x0f, 0x11, 0x18], PANEL),
    ([0x1d, 0x21, 0x40], BOARD_BG),
    ([0x0b, 0x0d, 0x18], BOARD_BG),
    // Its bluish greys and lilacs.
    ([0xc3, 0xc8, 0xd4], CHALK_MUTED),
    ([0xc9, 0xce, 0xdb], CHALK_MUTED),
    ([0x8a, 0x91, 0xad], CHALK_MUTED),
    ([0xb9, 0xc0, 0xd0], CHALK_MUTED),
    ([0xaa, 0xb1, 0xc2], CHALK_MUTED),
    ([0xab, 0xb2, 0xbf], CHALK_MUTED),
    ([0xd5, 0xd9, 0xe3], CHALK),
    ([0xc3, 0xc9, 0xff], CHALK),
    ([0xc7, 0xcd, 0xff], CHALK),
    ([0xc9, 0xa8, 0xff], CHALK),
    ([0xcd, 0xd3, 0xff], CHALK),
    ([0xc4, 0xca, 0xd8], CHALK_MUTED),
    ([0xaa, 0xb2, 0xc8], CHALK_MUTED),
    ([0xc9, 0x8a, 0x93], CHALK_MUTED),
    // A key or a link names a column, which is no problem: chalk, not the warning's orange.
    ([0xe8, 0xc4, 0x6a], CHALK),
    ([0x8f, 0xb4, 0xff], CHALK_MUTED),
    ([0xf1, 0xdc, 0xa0], CHALK),
    ([0x8f, 0xa0, 0xff], CHALK),
    ([0xff, 0x9f, 0x43], ORANGE),
    ([0x26, 0x2b, 0x3c], PANEL),
    ([0x1e, 0x1a, 0x10], PANEL),
    ([0x14, 0x18, 0x34], PANEL),
];

fn rgb8(c: Color) -> [u8; 3] {
    [(c.r * 255.0).round() as u8, (c.g * 255.0).round() as u8, (c.b * 255.0).round() as u8]
}

/// A palette colour as the board draws it, keeping its alpha; any other colour as it is.
pub fn swap(c: Color) -> Color {
    let key = rgb8(c);
    SWAPS.iter().find(|(k, _)| *k == key).map_or(c, |(_, to)| to.alpha(c.a))
}

fn swap_paint(p: &mut Paint) {
    match p {
        Paint::Solid(c) => *c = swap(*c),
        Paint::Linear { stops, .. } | Paint::Radial { stops, .. } => {
            for (_, c) in stops {
                *c = swap(*c);
            }
        }
    }
}

/// Redraws a frame's display list for the board: its colours, its text in the handwriting face and its boxes drawn
/// by hand. Nothing glows.
pub fn swap_list(dl: &mut DisplayList) {
    let cmds = std::mem::take(&mut dl.cmds);
    for mut cmd in cmds {
        match &mut cmd.item {
            Item::Box { rect, style } => {
                by_hand_box(&mut dl.cmds, *rect, style, (cmd.transform, cmd.opacity));
                continue;
            }
            Item::Path { path, fill, stroke } => {
                if let Some(f) = fill {
                    swap_paint(f);
                }
                if let Some(s) = stroke {
                    s.color = swap(s.color);
                }
                if !cmd.penned {
                    by_hand_path(&mut dl.cmds, path, (fill.take(), stroke.take()), (cmd.transform, cmd.opacity));
                    continue;
                }
            }
            Item::Text { run, color, glow, .. } => {
                *run = by_hand(run);
                *color = swap(*color);
                // The only halo kept is the board's own colour, which holds words off what is behind them.
                *glow = glow.and_then(|(blur, g)| Some((blur, swap(g))).filter(|g| rgb8(g.1) == rgb8(BOARD_BG)));
            }
            Item::TextPaint { run, paint, .. } => {
                *run = by_hand(run);
                swap_paint(paint);
            }
            _ => {}
        }
        dl.cmds.push(cmd);
    }
}

/// The shortest side of a box whose border is drawn by hand, and of one gone over twice.
const ROUGH_MIN: f32 = 8.0;
const TWICE_MIN: f32 = 44.0;
/// How much heavier what a step lights is drawn.
const LIT: f32 = 0.9;
/// How solid a coloured shadow is before it counts as a light: fainter ones only dress a shape.
const LIT_ALPHA: f32 = 0.35;

/// Whether a fill is the plain look's card or panel, which the board leaves open.
fn surface(paint: &Paint) -> bool {
    let plain = |c: &Color| {
        let [r, g, b] = rgb8(*c);
        [rgb8(PANEL), rgb8(BOARD_BG)].contains(&[r, g, b]) || ([r, g, b] == [255, 255, 255] && c.a <= 0.08)
    };
    match paint {
        Paint::Solid(c) => plain(c),
        Paint::Linear { stops, .. } | Paint::Radial { stops, .. } => stops.iter().all(|(_, c)| plain(c)),
    }
}

/// A box as the board draws it: no shadows, its border by hand, a panel left open, and one a step lights gone over in
/// a heavier line of the light's colour.
fn by_hand_box(out: &mut Vec<Cmd>, rect: Rect, style: &BoxStyle, (transform, opacity): (Transform, f32)) {
    let mut fill = style.fill.clone();
    if let Some(f) = &mut fill {
        swap_paint(f);
    }
    // A coloured shadow is the light on what a step points at: the board draws it as a line.
    let lit: Option<Shadow> = style
        .shadows
        .iter()
        // A ring with no blur is an edge however faint.
        .filter(|s| (s.color.r + s.color.g + s.color.b) > 0.3 && s.color.a > 0.0)
        .filter(|s| s.color.a >= LIT_ALPHA || (s.blur <= 0.0 && s.spread > 0.0))
        .max_by(|a, b| a.color.a.total_cmp(&b.color.a))
        .copied();
    // A box that floats over others, such as an output window, has a wide shadow and stays opaque.
    let floats = style.shadows.iter().any(|s| s.blur >= 60.0);
    let mut border = style.border.clone();
    if let Some(b) = &mut border {
        b.color = swap(b.color);
        let [r, g, bl] = rgb8(b.color);
        // A hairline of faint white is a machine's edge; the pen's is a line that can be seen.
        if [r, g, bl] == [255, 255, 255] && b.color.a < 0.3 {
            b.color = CHALK_FAINT;
        }
        b.width = b.width.max(2.0);
    }
    let side = rect.width().min(rect.height());
    if let Some(light) = lit
        && side >= ROUGH_MIN
    {
        let color = swap(light.color);
        let strength = (color.a * 2.0).min(1.0);
        match &mut border {
            Some(b) => b.width *= 1.0 + LIT * strength,
            None if side >= TWICE_MIN / 2.0 => border = Some(Stroke::solid(color.alpha(strength), 2.0 + LIT)),
            None => {}
        }
    }
    if border.is_some() && fill.as_ref().is_some_and(surface) {
        fill = floats.then_some(Paint::Solid(BOARD_BG));
    }
    let push = |out: &mut Vec<Cmd>, item: Item| {
        out.push(Cmd { item, transform, opacity, penned: true });
    };
    // A rule, a rail or a filling bar: a box this thin is a line.
    let long = rect.width().max(rect.height());
    if border.is_none()
        && side <= THIN
        && long >= ROUGH_MIN_LINE
        && let Some(color) = fill.as_ref().map(first_colour)
    {
        let (l, t, r, b) =
            (f64::from(rect.left()), f64::from(rect.top()), f64::from(rect.right()), f64::from(rect.bottom()));
        let ends = if rect.width() >= rect.height() {
            [(l, f64::midpoint(t, b)), (r, f64::midpoint(t, b))]
        } else {
            [(f64::midpoint(l, r), t), (f64::midpoint(l, r), b)]
        };
        let color = if surface(&Paint::Solid(color)) { CHALK_FAINT } else { color };
        let line = Hand::new("line", scale_of(transform)).line(&rough::polyline(&ends, false));
        if let Some(path) = rough::to_skia(&line) {
            let pen = Stroke::solid(color, side.max(2.0)).rounded();
            push(out, Item::Path { path: Arc::new(path), fill: None, stroke: Some(pen) });
        }
        return;
    }
    let drawn = border.as_ref().filter(|_| side >= ROUGH_MIN);
    if let Some(f) = fill {
        let plain = BoxStyle { radius: style.radius, fill: Some(f), border: None, shadows: Vec::new() };
        let plain = if drawn.is_none() { BoxStyle { border: border.clone(), ..plain } } else { plain };
        push(out, Item::Box { rect, style: plain });
    } else if drawn.is_none() && border.is_some() {
        let plain = BoxStyle { radius: style.radius, fill: None, border: border.clone(), shadows: Vec::new() };
        push(out, Item::Box { rect, style: plain });
    }
    let Some(mut pen) = drawn.cloned() else { return };
    pen.round = true;
    let inset = f64::from(pen.width) / 2.0;
    let r = f64::from(style.radius);
    let outline = rough::rect(
        f64::from(rect.x()) + inset,
        f64::from(rect.y()) + inset,
        f64::from(rect.width()) - 2.0 * inset,
        f64::from(rect.height()) - 2.0 * inset,
        r - inset,
        r - inset,
    );
    let twice = side >= TWICE_MIN && pen.dash.is_none();
    for pass in Hand::new("box", 1.0).draw(&outline, f64::from(pen.width), twice) {
        if let Some(path) = rough::to_skia(&pass) {
            push(out, Item::Path { path: Arc::new(path), fill: None, stroke: Some(pen.clone()) });
        }
    }
}

/// The widest box drawn as a line, and the shortest.
const THIN: f32 = 4.0;
const ROUGH_MIN_LINE: f32 = 30.0;
/// The largest shape that moves with the lines as one piece: an arrow head or a dot.
const DOT: f64 = 30.0;

fn scale_of(t: Transform) -> f64 {
    f64::from(t.sx.hypot(t.ky))
}

fn first_colour(paint: &Paint) -> Color {
    match paint {
        Paint::Solid(c) => *c,
        Paint::Linear { stops, .. } | Paint::Radial { stops, .. } => stops.first().map_or(CHALK_FAINT, |s| s.1),
    }
}

/// The tip and the two other corners of a small filled triangle, an arrow head; the tip is where its equal sides meet.
fn head(shape: &BezPath) -> Option<[Point; 3]> {
    let mut corners: Vec<Point> = Vec::new();
    for el in shape.elements() {
        match *el {
            PathEl::MoveTo(p) if corners.is_empty() => corners.push(p),
            PathEl::LineTo(p) => corners.push(p),
            PathEl::ClosePath => {}
            _ => return None,
        }
    }
    corners.dedup_by(|a, b| a.distance(*b) < 1e-3);
    let [a, b, c] = corners[..] else { return None };
    let skew = |tip: Point, x: Point, y: Point| (tip.distance(x) - tip.distance(y)).abs();
    [[a, b, c], [b, c, a], [c, a, b]]
        .into_iter()
        .min_by(|p, q| skew(p[0], p[1], p[2]).total_cmp(&skew(q[0], q[1], q[2])))
}

/// A path as the board draws it: a line by hand; a filled arrow head as two strokes of the pen; a dot where the line
/// under it went; an outlined shape's edge gone round by hand. A glow is a heavier line, and a faint one nothing.
fn by_hand_path(
    out: &mut Vec<Cmd>,
    path: &Arc<tiny_skia::Path>,
    (fill, stroke): (Option<Paint>, Option<Stroke>),
    (transform, opacity): (Transform, f32),
) {
    let stroke = match stroke {
        Some(s) if s.width >= 8.0 && s.color.a < 0.65 => {
            (s.color.a >= 0.12).then(|| Stroke { width: 5.0, color: s.color.alpha((s.color.a * 2.0).min(1.0)), ..s })
        }
        s => s,
    };
    if fill.is_none() && stroke.is_none() {
        return;
    }
    let mut push = |path: Option<tiny_skia::Path>, fill: Option<Paint>, stroke: Option<Stroke>| {
        if let Some(path) = path {
            let item = Item::Path { path: Arc::new(path), fill, stroke };
            out.push(Cmd { item, transform, opacity, penned: true });
        }
    };
    let shape = rough::from_skia(path);
    let scale = scale_of(transform);
    let bounds = shape.bounding_box();
    let size = bounds.width().max(bounds.height()) * scale;
    let closed = shape.elements().last() == Some(&PathEl::ClosePath);
    let pen = Hand::new("line", scale);
    if closed && size <= DOT {
        let centre = bounds.center();
        let moved = Affine::translate(pen.at(centre) - centre);
        match head(&shape).filter(|_| fill.is_some()) {
            Some([tip, a, b]) => {
                let moved = Affine::translate(pen.at(tip) - tip);
                let v = rough::polyline(&[a, tip, b].map(|p| (p.x, p.y)), false);
                let width = (size * 0.2).clamp(2.0, 3.5) / scale.max(1e-6);
                let color = fill.as_ref().map_or(CHALK, first_colour);
                push(rough::to_skia(&(moved * v)), None, Some(Stroke::solid(color, width as f32).rounded()));
            }
            None => push(rough::to_skia(&(moved * shape)), fill, stroke),
        }
    } else if let Some(mut s) = stroke {
        s.round = true;
        if closed {
            // Its filling stays where it was put; its edge is the pen's.
            if fill.is_some() {
                push(Some((**path).clone()), fill, None);
            }
            for pass in Hand::new("box", scale).draw(&shape, f64::from(s.width), s.dash.is_none()) {
                push(rough::to_skia(&pass), None, Some(s.clone()));
            }
        } else {
            push(rough::to_skia(&pen.line(&shape)), fill, Some(s));
        }
    } else {
        push(Some((**path).clone()), fill, None);
    }
}

/// The handwriting face is smaller for its size than the sans.
pub const HAND_SCALE: f32 = 1.22;

/// A sans style as the board writes it: the handwriting face, a little larger. Any other face as it is.
pub fn hand(style: Style) -> Style {
    if style.face != Face::Sans {
        return style;
    }
    let weight = if style.weight >= 600.0 { 700.0 } else { 600.0 };
    Style::new(Face::Hand, weight, style.size * HAND_SCALE)
}

/// The style `style` is drawn in: by hand on the board, itself off it.
pub fn drawn(style: Style) -> Style {
    if board() { hand(style) } else { style }
}

/// Sans text written by hand: the same words in the handwriting face, a little larger. Code stays in its mono face.
fn by_hand(run: &Arc<ShapedRun>) -> Arc<ShapedRun> {
    if run.style.face != Face::Sans || run.text.is_empty() {
        return run.clone();
    }
    shape(&crate::markup::raised_powers(&run.text), hand(run.style))
}

fn hex(c: Color) -> String {
    let [r, g, b] = rgb8(c);
    format!("#{r:02x}{g:02x}{b:02x}")
}

/// Svg markup with the palette's hex colours swapped for the board's.
pub fn swap_markup(svg: &str) -> String {
    let mut out = svg.to_string();
    for (k, to) in SWAPS {
        let from = format!("#{:02x}{:02x}{:02x}", k[0], k[1], k[2]);
        if out.contains(&from) {
            out = out.replace(&from, &hex(*to));
        }
    }
    out
}
