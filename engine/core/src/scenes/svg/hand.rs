//! A drawing's shapes on the board, as the one hand draws them (ADR 57): each element's outline, and its arrow head
//! markers redrawn as the pen's two strokes.

use super::Props;
use super::tree::Elem;
use crate::rough;
use kurbo::{BezPath, PathEl, PathSeg, Point, Vec2};

/// The shortest and longest an arrow head's strokes are drawn, in screen px.
const HEAD_MIN_PX: f64 = 15.0;
const HEAD_MAX_PX: f64 = 40.0;

/// An element's shape as the pen goes round it; None for one it cannot follow, which keeps its own geometry.
pub fn outline(n: &Elem, props: &Props) -> Option<BezPath> {
    // None for an attribute in other units, such as a percentage; the default for one left out.
    let num = |k: &str, default: f64| match props.get(k) {
        Some(v) => v.trim().parse::<f64>().ok().filter(|v| v.is_finite()),
        None => Some(default),
    };
    let shape = match n.tag.as_str() {
        "rect" => {
            let (x, y, w, h) = (num("x", 0.0)?, num("y", 0.0)?, num("width", 0.0)?, num("height", 0.0)?);
            let rx = num("rx", num("ry", 0.0)?)?;
            let ry = num("ry", rx)?;
            (w > 0.0 && h > 0.0).then(|| rough::rect(x, y, w, h, rx, ry))?
        }
        "circle" | "ellipse" => {
            let (cx, cy) = (num("cx", 0.0)?, num("cy", 0.0)?);
            let (rx, ry) =
                if n.tag == "circle" { (num("r", 0.0)?, num("r", 0.0)?) } else { (num("rx", 0.0)?, num("ry", 0.0)?) };
            (rx > 0.0 && ry > 0.0).then(|| rough::ellipse(cx, cy, rx, ry))?
        }
        "line" => rough::polyline(&[(num("x1", 0.0)?, num("y1", 0.0)?), (num("x2", 0.0)?, num("y2", 0.0)?)], false),
        "polyline" | "polygon" => rough::polyline(&points(props.get("points")?), n.tag == "polygon"),
        "path" => BezPath::from_svg(props.get("d")?).ok()?,
        _ => return None,
    };
    Some(shape).filter(|s| s.segments().next().is_some())
}

fn points(text: &str) -> Vec<(f64, f64)> {
    let ns: Vec<f64> = text.split(|c: char| c == ',' || c.is_whitespace()).filter_map(|s| s.parse().ok()).collect();
    ns.as_chunks::<2>().0.iter().map(|&[x, y]| (x, y)).collect()
}

/// An arrow head a marker draws: how long its two strokes are, and how far its tip is past the end of the line.
#[derive(Clone, Copy)]
pub struct Arrow {
    len: f64,
    ahead: f64,
    /// Whether a head at the start of a line turns to point out of it (`orient="auto-start-reverse"`).
    turns: bool,
}

/// The head `marker` draws on a line `stroke` wide, when it is a filled triangle pointing along the line; None for any
/// other marker, such as a dot, which is drawn as it is.
pub fn arrow(marker: &Elem, stroke: f64) -> Option<Arrow> {
    let turns = match marker.attr("orient")? {
        "auto" => false,
        "auto-start-reverse" => true,
        _ => return None,
    };
    let mut shapes = marker.elements();
    let (shape, None) = (shapes.next()?, shapes.next()) else { return None };
    if shape.attr("fill") == Some("none") {
        return None;
    }
    let mut corners: Vec<(f64, f64)> = match shape.tag.as_str() {
        "polygon" => points(shape.attr("points")?),
        "path" => {
            let path = BezPath::from_svg(shape.attr("d")?).ok()?;
            path.elements()
                .iter()
                .filter_map(|e| match e {
                    PathEl::MoveTo(p) | PathEl::LineTo(p) => Some(Some((p.x, p.y))),
                    PathEl::ClosePath => None,
                    _ => Some(None),
                })
                .collect::<Option<Vec<_>>>()?
        }
        _ => return None,
    };
    corners.dedup();
    if corners.len() > 1 && corners.first() == corners.last() {
        corners.pop();
    }
    if corners.len() != 3 && corners.len() != 4 {
        return None;
    }
    let low = corners.iter().map(|c| c.0).fold(f64::MAX, f64::min);
    let high = corners.iter().map(|c| c.0).fold(f64::MIN, f64::max);
    let top = corners.iter().map(|c| c.1).fold(f64::MAX, f64::min);
    let bottom = corners.iter().map(|c| c.1).fold(f64::MIN, f64::max);
    // One tip in front.
    if corners.iter().filter(|c| c.0 == high).count() != 1 {
        return None;
    }
    let num = |k: &str, default: f64| marker.attr(k).and_then(|v| v.trim().parse::<f64>().ok()).unwrap_or(default);
    let view: Vec<f64> = marker.attr("viewBox").map_or_else(Vec::new, |v| {
        v.split(|c: char| c == ',' || c.is_whitespace()).filter_map(|s| s.parse().ok()).collect()
    });
    let fit = match view[..] {
        [_, _, w, h] if w > 0.0 && h > 0.0 => (num("markerWidth", 3.0) / w).min(num("markerHeight", 3.0) / h),
        _ => 1.0,
    };
    let unit = fit * if marker.attr("markerUnits") == Some("userSpaceOnUse") { 1.0 } else { stroke };
    Some(Arrow { len: (high - low).hypot((bottom - top) / 2.0) * unit, ahead: (high - num("refX", 0.0)) * unit, turns })
}

/// The direction a path leaves its segment's end by, or arrives at its start from.
fn heading(seg: PathSeg, at_end: bool) -> Vec2 {
    let p = match seg {
        PathSeg::Line(l) => [l.p0, l.p0, l.p1, l.p1],
        PathSeg::Quad(q) => [q.p0, q.p1, q.p1, q.p2],
        PathSeg::Cubic(c) => [c.p0, c.p1, c.p2, c.p3],
    };
    let ways = if at_end { [p[3] - p[2], p[3] - p[1], p[3] - p[0]] } else { [p[1] - p[0], p[2] - p[0], p[3] - p[0]] };
    ways.into_iter().find(|v| v.hypot() > 1e-9).unwrap_or(Vec2::new(1.0, 0.0))
}

/// The strokes of `head` on the end of `shape` as `drawn` by the hand (its start when `at_end` is false).
pub fn head(
    pen: &rough::Hand,
    shape: &BezPath,
    drawn: &BezPath,
    head: Arrow,
    at_end: bool,
    scale: f64,
) -> Option<BezPath> {
    let seg = if at_end { shape.segments().last() } else { shape.segments().next() }?;
    let from: Point = if at_end { drawn.segments().last().map(end_of) } else { drawn.segments().next().map(start_of) }?;
    let mut way = heading(seg, at_end);
    way /= way.hypot();
    let way = if !at_end && head.turns { -way } else { way };
    let tip = from + way * head.ahead;
    let mut out = BezPath::new();
    out.move_to(from);
    out.line_to(tip);
    out.extend(pen.head(tip, way, head.len.clamp(HEAD_MIN_PX / scale, HEAD_MAX_PX / scale)));
    Some(out)
}

fn start_of(seg: PathSeg) -> Point {
    kurbo::ParamCurve::start(&seg)
}

fn end_of(seg: PathSeg) -> Point {
    kurbo::ParamCurve::end(&seg)
}
