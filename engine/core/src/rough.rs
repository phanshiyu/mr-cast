//! The board's one hand: a drawing's shapes and the cards' borders are all redrawn as a pen would draw them
//! (ADR 57). The pen strays from the true line by a smooth field over the shape, seeded by the shape's key, so a
//! finished shape holds still from frame to frame, one that grows or morphs changes smoothly, and a small part moves
//! almost as one piece instead of losing its shape.

use kurbo::{Affine, BezPath, ParamCurve, ParamCurveArclen, PathEl, PathSeg, Point, Shape, Vec2};

/// How far, in screen px, the pen strays from the true line, and how far a long straight side bows.
const STRAY_PX: f64 = 3.0;
const BOW_PX: f64 = 7.0;
/// How far a second pass over a heavy line sits from the first: further, and the line reads as a wedge.
const RETRACE_PX: f64 = 1.5;
/// A line this wide or wider is heavy.
const HEAVY_PX: f64 = 3.0;
/// The longest stretch of a curve and of a straight side drawn as one movement.
const CURVE_PX: f64 = 120.0;
const SIDE_PX: f64 = 340.0;
/// How far the pen runs on past where a closed shape started.
const OVERSHOOT_PX: f64 = 12.0;
/// A shape smaller than this is gone over once.
const SMALL_PX: f64 = 30.0;
/// An outline of more segments than this is a detailed one.
const DETAILED: usize = 24;
/// An arrow head's strokes, either side of the shaft.
const HEAD_ANGLE: f64 = 28.0;

const ACCURACY: f64 = 0.1;

/// The pen for one shape.
pub struct Hand {
    /// Screen px per unit of the shape's coordinates.
    scale: f64,
    phases: [f64; 8],
}

/// A rect as an outline, its corners rounded by `rx` and `ry`, starting at its top left and going round clockwise.
pub fn rect(x: f64, y: f64, w: f64, h: f64, rx: f64, ry: f64) -> BezPath {
    // A border wider than its box leaves less than nothing inside it.
    let (rx, ry) = (rx.min(w / 2.0).max(0.0), ry.min(h / 2.0).max(0.0));
    let (r, b) = (x + w, y + h);
    let mut p = BezPath::new();
    if rx <= 0.0 || ry <= 0.0 {
        p.move_to((x, y));
        p.line_to((r, y));
        p.line_to((r, b));
        p.line_to((x, b));
    } else {
        p.move_to((x + rx, y));
        p.line_to((r - rx, y));
        p.quad_to((r, y), (r, y + ry));
        p.line_to((r, b - ry));
        p.quad_to((r, b), (r - rx, b));
        p.line_to((x + rx, b));
        p.quad_to((x, b), (x, b - ry));
        p.line_to((x, y + ry));
        p.quad_to((x, y), (x + rx, y));
    }
    p.close_path();
    p
}

/// An ellipse as an outline.
pub fn ellipse(cx: f64, cy: f64, rx: f64, ry: f64) -> BezPath {
    let unit = kurbo::Circle::new((0.0, 0.0), 1.0).to_path(1e-4);
    Affine::translate((cx, cy)) * Affine::scale_non_uniform(rx, ry) * unit
}

/// A polyline, or a polygon when `closed`.
pub fn polyline(points: &[(f64, f64)], closed: bool) -> BezPath {
    let mut p = BezPath::new();
    for (i, &q) in points.iter().enumerate() {
        if i == 0 {
            p.move_to(q);
        } else {
            p.line_to(q);
        }
    }
    if closed && points.len() > 2 {
        p.close_path();
    }
    p
}

impl Hand {
    pub fn new(key: &str, scale: f64) -> Hand {
        let mut seed = key.bytes().fold(0x811c_9dc5_u32, |h, b| (h ^ u32::from(b)).wrapping_mul(0x0100_0193));
        let phases = std::array::from_fn(|_| {
            seed = seed.wrapping_mul(1_664_525).wrapping_add(1_013_904_223);
            f64::from(seed >> 8) / f64::from(1u32 << 24) * std::f64::consts::TAU
        });
        Hand { scale: scale.max(1e-6), phases }
    }

    /// The field at `p` (screen px) for one pass, each part in -1 to 1.
    fn stray(&self, pass: usize, p: Point) -> Vec2 {
        let [a, b, c, d] = [0, 1, 2, 3].map(|i| self.phases[pass * 4 + i]);
        Vec2::new(
            0.65 * (p.x * 0.021 + p.y * 0.037 + a).sin() + 0.35 * (p.x * 0.083 - p.y * 0.059 + b).sin(),
            0.65 * (p.y * 0.023 - p.x * 0.031 + c).sin() + 0.35 * (p.x * 0.067 + p.y * 0.091 + d).sin(),
        )
    }

    /// `shape` as the pen draws it, each pass a path of its own: once, and again a little off it when `twice` and the
    /// shape is big enough to show two lines. `stroke` is the line's width in the shape's units.
    pub fn draw(&self, shape: &BezPath, stroke: f64, twice: bool) -> Vec<BezPath> {
        let px = Affine::scale(self.scale) * shape.clone();
        let back = Affine::scale(1.0 / self.scale);
        let mut passes = vec![BezPath::new()];
        for part in subpaths(&px) {
            let bounds = part.bounding_box();
            let closed = part.elements().last() == Some(&PathEl::ClosePath);
            // A box is as small as its short side; a line, as its length.
            let size = if closed { bounds.width().min(bounds.height()) } else { bounds.width().max(bounds.height()) };
            // A detailed outline, such as a coast, keeps its detail: it strays less than a segment is long, once.
            let segments = part.segments().count();
            let detailed = segments > DETAILED;
            let step = part.segments().map(|s| s.arclen(ACCURACY)).sum::<f64>() / segments.max(1) as f64;
            let amp = (size * 0.04).clamp(0.5, STRAY_PX).min(if detailed { (step * 0.15).max(0.5) } else { STRAY_PX });
            let bow = (size * 0.04).min(BOW_PX);
            let heavy = stroke * self.scale >= HEAVY_PX;
            let first = move |p: Point| self.stray(0, p) * amp;
            let second = move |p: Point| {
                if heavy { first(p) + self.stray(1, p) * amp.min(RETRACE_PX) } else { self.stray(1, p) * amp }
            };
            self.pass(&part, &first, bow, &mut passes[0]);
            if closed {
                // The pen runs on a little past where it started.
                let mut left = OVERSHOOT_PX.min(size / 2.0);
                let mut tail = Vec::new();
                for seg in part.segments() {
                    let len = seg.arclen(ACCURACY);
                    if len >= left {
                        tail.push(seg.subsegment(0.0..seg.inv_arclen(left, ACCURACY)));
                        break;
                    }
                    left -= len;
                    tail.push(seg);
                }
                for seg in tail {
                    passes[0].push(map_seg(seg, &second).as_path_el());
                }
            }
            if twice && !detailed && bounds.width().max(bounds.height()) >= SMALL_PX {
                if passes.len() < 2 {
                    passes.push(BezPath::new());
                }
                self.pass(&part, &second, bow, &mut passes[1]);
            }
        }
        passes.into_iter().map(|p| back * p).collect()
    }

    /// One pass over a subpath (in screen px), appended to `out`.
    fn pass(&self, part: &BezPath, stray: &dyn Fn(Point) -> Vec2, bow: f64, out: &mut BezPath) {
        let mut at = None;
        for seg in part.segments() {
            let straight = matches!(seg, PathSeg::Line(_));
            let len = seg.arclen(ACCURACY);
            if len <= 0.0 {
                continue;
            }
            let pieces = (len / if straight { SIDE_PX } else { CURVE_PX }).ceil().max(1.0);
            for i in 0..pieces as usize {
                let piece = seg.subsegment(i as f64 / pieces..(i + 1) as f64 / pieces);
                let start = piece.start();
                if at != Some(start) {
                    out.move_to(start + stray(start));
                }
                at = Some(piece.end());
                match piece {
                    // A straight side bows, more the longer it is.
                    PathSeg::Line(l) => {
                        let along = l.p1 - l.p0;
                        let across = Vec2::new(-along.y, along.x) / along.hypot().max(1e-9);
                        let mid = l.p0.midpoint(l.p1);
                        let lean = self.stray(1, Point::new(mid.y, mid.x)).x * bow * (len / 300.0).clamp(0.3, 1.0);
                        out.quad_to(mid + stray(mid) + across * lean, l.p1 + stray(l.p1));
                    }
                    other => out.push(map_seg(other, stray).as_path_el()),
                }
            }
        }
    }

    /// The two strokes of an arrow head whose tip is at `tip`, pointing along `dir`, each `len` long (both in the
    /// shape's units), as one movement of the pen through the tip.
    pub fn head(&self, tip: Point, dir: Vec2, len: f64) -> BezPath {
        let back = -dir / dir.hypot().max(1e-9) * len;
        let turn = HEAD_ANGLE.to_radians();
        let spread = self.stray(0, Point::new(tip.x * self.scale, tip.y * self.scale)).x * 0.06;
        let barb = |angle: f64| {
            let (sin, cos) = angle.sin_cos();
            tip + Vec2::new(back.x * cos - back.y * sin, back.x * sin + back.y * cos)
        };
        let mut p = BezPath::new();
        p.move_to(barb(turn + spread));
        p.line_to(tip);
        p.line_to(barb(-turn + spread));
        p
    }
}

/// Each subpath of a path on its own.
fn subpaths(path: &BezPath) -> Vec<BezPath> {
    let mut out: Vec<BezPath> = Vec::new();
    for el in path.elements() {
        if matches!(el, PathEl::MoveTo(_)) || out.is_empty() {
            out.push(BezPath::new());
        }
        if let Some(last) = out.last_mut() {
            last.push(*el);
        }
    }
    out.retain(|p| p.segments().next().is_some());
    out
}

/// A segment moved by the field: each end by what the field is there, and its handles with their ends, so the curve
/// keeps its direction into and out of each end.
fn map_seg(seg: PathSeg, stray: &dyn Fn(Point) -> Vec2) -> PathSeg {
    match seg {
        PathSeg::Line(l) => PathSeg::Line(kurbo::Line::new(l.p0 + stray(l.p0), l.p1 + stray(l.p1))),
        PathSeg::Quad(q) => {
            PathSeg::Quad(kurbo::QuadBez::new(q.p0 + stray(q.p0), q.p1 + stray(q.p1), q.p2 + stray(q.p2)))
        }
        PathSeg::Cubic(c) => {
            let (a, b) = (stray(c.p0), stray(c.p3));
            PathSeg::Cubic(kurbo::CubicBez::new(c.p0 + a, c.p1 + a, c.p2 + b, c.p3 + b))
        }
    }
}

/// The first `share` of the paths' length, drawn one after another as a pen would.
pub fn partial(paths: &[BezPath], share: f64) -> BezPath {
    let lengths: Vec<Vec<f64>> = paths.iter().map(|p| p.segments().map(|s| s.arclen(ACCURACY)).collect()).collect();
    let mut left = lengths.iter().flatten().sum::<f64>() * share.clamp(0.0, 1.0);
    let mut out = BezPath::new();
    for (path, lens) in paths.iter().zip(&lengths) {
        let mut at = None;
        for (seg, &len) in path.segments().zip(lens) {
            if left <= 0.0 {
                return out;
            }
            let seg = if len > left { seg.subsegment(0.0..seg.inv_arclen(left, ACCURACY)) } else { seg };
            left -= len;
            if at != Some(seg.start()) {
                out.move_to(seg.start());
            }
            at = Some(seg.end());
            out.push(seg.as_path_el());
        }
    }
    out
}

/// A path as the rasterizer takes it; None for one that draws nothing.
pub fn to_skia(path: &BezPath) -> Option<tiny_skia::Path> {
    let mut pb = tiny_skia::PathBuilder::new();
    let f = |v: f64| v as f32;
    for el in path.elements() {
        match *el {
            PathEl::MoveTo(p) => pb.move_to(f(p.x), f(p.y)),
            PathEl::LineTo(p) => pb.line_to(f(p.x), f(p.y)),
            PathEl::QuadTo(c, p) => pb.quad_to(f(c.x), f(c.y), f(p.x), f(p.y)),
            PathEl::CurveTo(a, b, p) => pb.cubic_to(f(a.x), f(a.y), f(b.x), f(b.y), f(p.x), f(p.y)),
            PathEl::ClosePath => pb.close(),
        }
    }
    pb.finish()
}

/// The rasterizer's path as the pen follows it.
pub fn from_skia(path: &tiny_skia::Path) -> BezPath {
    use tiny_skia::PathSegment;
    let p = |q: tiny_skia::Point| (f64::from(q.x), f64::from(q.y));
    let mut out = BezPath::new();
    for seg in path.segments() {
        match seg {
            PathSegment::MoveTo(a) => out.move_to(p(a)),
            PathSegment::LineTo(a) => out.line_to(p(a)),
            PathSegment::QuadTo(c, a) => out.quad_to(p(c), p(a)),
            PathSegment::CubicTo(c, d, a) => out.curve_to(p(c), p(d), p(a)),
            PathSegment::Close => out.close_path(),
        }
    }
    out
}

/// A path as `d` text, rounded to about a tenth of a screen px at `scale` screen px per unit.
pub fn d_of(path: &BezPath, scale: f64) -> String {
    let places = (scale.max(1e-6).log10().ceil() + 1.0).clamp(1.0, 6.0) as usize;
    let mut d = String::new();
    let point = |d: &mut String, p: Point| {
        d.push_str(&format!(" {:.places$} {:.places$}", p.x, p.y));
    };
    for el in path.elements() {
        match *el {
            PathEl::MoveTo(p) => {
                d.push('M');
                point(&mut d, p);
            }
            PathEl::LineTo(p) => {
                d.push('L');
                point(&mut d, p);
            }
            PathEl::QuadTo(c, p) => {
                d.push('Q');
                point(&mut d, c);
                point(&mut d, p);
            }
            PathEl::CurveTo(c1, c2, p) => {
                d.push('C');
                point(&mut d, c1);
                point(&mut d, c2);
                point(&mut d, p);
            }
            PathEl::ClosePath => d.push('Z'),
        }
    }
    d
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A viewer sees a shape that shimmers: the same shape drawn twice must be the same line, and one that grows by a
    /// hair must move by about as little.
    #[test]
    fn a_shape_holds_still_and_grows_smoothly() {
        let draw = |w: f64| Hand::new("0.1", 1.5).draw(&rect(40.0, 40.0, w, 90.0, 12.0, 12.0), 2.0, true);
        assert_eq!(draw(200.0), draw(200.0));
        for (a, b) in draw(200.0).iter().zip(&draw(200.2)) {
            assert_eq!(a.elements().len(), b.elements().len());
            let (a, b) = (a.bounding_box(), b.bounding_box());
            assert!((a.x1 - b.x1).abs() < 0.5 && (a.y1 - b.y1).abs() < 0.5, "{a:?} jumped to {b:?}");
        }
    }
}
