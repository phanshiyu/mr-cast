//! How scenes mark an item: what a diff does to it, a highlight, a badge of its own; and the "look here" emphasis. A
//! port of src/components/marks.tsx and src/utils/marks.ts.

use crate::color::Color;
use crate::display::{BoxStyle, DisplayList, Paint, Shadow, Stroke};
use crate::rough::{self, Hand};
use crate::text::{Face, Style, baseline_in, line_metrics, width};
use crate::theme::{ACCENT, ACCENT_SOFT, ADD, ADD_BG, DEL, DEL_BG, tone};
use kurbo::BezPath;
use serde::{Deserialize, Deserializer};

/// A string field a storyboard may write as a number.
pub fn text_or_number<'de, D: Deserializer<'de>>(d: D) -> Result<Option<String>, D::Error> {
    #[derive(Deserialize)]
    #[serde(untagged)]
    enum T {
        S(String),
        N(serde_json::Number),
        B(bool),
        Null(()),
    }
    Ok(match T::deserialize(d)? {
        T::S(s) => Some(s),
        T::N(n) => Some(n.to_string()),
        T::B(b) => Some(b.to_string()),
        T::Null(()) => None,
    })
}

/// `Marks` of src/types.ts: `change`, `highlight`, `badge` and `tone`, flattened into an item.
#[derive(Clone, Debug, Default, Deserialize)]
pub struct Marks {
    #[serde(default)]
    pub change: Option<String>,
    #[serde(default)]
    pub highlight: Option<bool>,
    #[serde(default, deserialize_with = "text_or_number")]
    pub badge: Option<String>,
    #[serde(default)]
    pub tone: Option<String>,
}

impl Marks {
    pub fn highlighted(&self) -> bool {
        self.highlight == Some(true)
    }
}

/// `changeTone`: the ink, background and marker of an added, removed or modified item.
#[derive(Clone, Copy, Debug)]
pub struct ChangeTone {
    pub color: Color,
    pub bg: Color,
    pub marker: &'static str,
}

pub fn change_tone(change: &str) -> Option<ChangeTone> {
    match change {
        "added" => Some(ChangeTone { color: ADD, bg: ADD_BG, marker: "+" }),
        "removed" => Some(ChangeTone { color: DEL, bg: DEL_BG, marker: "\u{2212}" }),
        "modified" => Some(ChangeTone { color: ACCENT, bg: ACCENT_SOFT, marker: "~" }),
        _ => None,
    }
}

/// The one set of words for what a diff does to something.
pub fn change_word(change: &str) -> &'static str {
    match change {
        "added" => "new",
        "modified" => "changed",
        _ => "removed",
    }
}

/// `changeTone` as (ink, background), the accent for a change no tone names.
pub fn change_colors(change: &str) -> (Color, Color) {
    change_tone(change).map_or((ACCENT, ACCENT_SOFT), |t| (t.color, t.bg))
}

/// "Look here": white light on the part, a colour no change uses (`EMPHASIS`).
pub const EMPHASIS: Color = Color::rgba8(0xf4, 0xf1, 0xe8, 1.0);
pub const EMPHASIS_SOFT: Color = Color::rgba8(255, 250, 236, 0.12);
pub const EMPHASIS_GLOW: Color = Color::rgba8(255, 250, 236, 0.5);

/// `EMPHASIS.card`: a lift on the raised colour, over a box from `y` to `y + h`.
pub fn emphasis_card(y: f32, h: f32) -> Paint {
    Paint::vertical(y, y + h, Color::css("#24262d"), Color::css("#1b1d24"))
}

/// `emphasisRing(ring, blur)`: a soft white ring and glow.
pub fn emphasis_ring(ring: f32, blur: f32) -> [Shadow; 2] {
    [
        Shadow { dx: 0.0, dy: 0.0, blur: 0.0, spread: ring, color: EMPHASIS_SOFT },
        Shadow::new(0.0, 0.0, blur, EMPHASIS_GLOW),
    ]
}

/// A ring (`0 0 0 <spread>px color`) as a shadow.
pub fn ring(spread: f32, color: Color) -> Shadow {
    Shadow { dx: 0.0, dy: 0.0, blur: 0.0, spread, color }
}

/// A tone's ink colour (`tones[tone].color`), neutral for none.
pub fn tone_color(name: Option<&str>) -> Color {
    tone(name.unwrap_or("neutral")).0
}

/// One badge: its word and colour.
#[derive(Clone, Debug)]
pub struct BadgeSpec {
    pub text: String,
    pub color: Color,
}

/// The badges an item shows: its change first, when `with_change`, then its own badge (`badgesOf`).
pub fn badges_of(m: &Marks, with_change: bool) -> Vec<BadgeSpec> {
    let mut out = Vec::new();
    if with_change && let Some(c) = m.change.as_deref().and_then(|c| change_tone(c).map(|t| (c, t))) {
        out.push(BadgeSpec { text: change_word(c.0).into(), color: c.1.color });
    }
    if let Some(b) = m.badge.as_deref().filter(|b| !b.is_empty()) {
        out.push(BadgeSpec { text: b.into(), color: tone_color(m.tone.as_deref()) });
    }
    out
}

/// The words of an item's badges, change first, so a layout can size them (`badgeWords`).
pub fn badge_words(m: &Marks) -> Vec<String> {
    let mut out = Vec::new();
    if let Some(c) = m.change.as_deref().filter(|c| change_tone(c).is_some()) {
        out.push(change_word(c).to_string());
    }
    if let Some(b) = m.badge.as_deref().filter(|b| !b.is_empty()) {
        out.push(b.to_string());
    }
    out
}

/// JS `String.length`: UTF-16 code units.
pub fn js_len(s: &str) -> usize {
    s.encode_utf16().count()
}

/// Width a run of uppercase badges at `size` takes, gaps included, estimated from character counts (`badgesWidth`).
pub fn badges_width(words: &[String], size: f64) -> f64 {
    words
        .iter()
        .enumerate()
        .map(|(i, w)| {
            (if i > 0 { 6.0 } else { 0.0 })
                + (js_len(w) as f64 * (size * 0.76 + 1.0) + 2.0 * (size * 0.75).floor() + 2.0).ceil()
        })
        .sum()
}

/// The size of a drawn badge pill (`Badge`): `pad_x` and `pad_y` default to the TSX's.
pub struct Pill {
    pub w: f32,
    pub h: f32,
    pub pad_x: f32,
    pub pad_y: f32,
    pub style: Style,
    pub text: String,
}

pub fn pill(text: &str, size: f32, pad: Option<(f32, f32)>) -> Pill {
    if crate::look::board() {
        let style = word_style(size);
        let text = text.to_lowercase();
        let h = line_metrics(Face::Hand, style.size).normal;
        return Pill { w: width(&text, style) + 2.0 * WORD_PAD, h, pad_x: WORD_PAD, pad_y: 0.0, style, text };
    }
    let (pad_x, pad_y) = pad.unwrap_or(((size * 0.75).floor(), (size / 4.0).floor()));
    let style = Style::sans(800.0, size).spacing(1.0);
    let text = text.to_uppercase();
    let line = line_metrics(Face::Sans, size).normal;
    Pill { w: width(&text, style) + 2.0 * pad_x, h: line + 2.0 * pad_y, pad_x, pad_y, style, text }
}

/// On the board a badge is its word, written and underlined, with no pill: the space either side of it, and how much
/// larger it is written than its capitals were.
const WORD_PAD: f32 = 3.0;
const WORD_SCALE: f32 = 1.5;

fn word_style(size: f32) -> Style {
    Style::new(Face::Hand, 700.0, size * WORD_SCALE)
}

/// The width of a board badge for a label `size` px in capitals.
pub fn word_width(word: &str, size: f32) -> f32 {
    pill(word, size, None).w
}

/// Writes a board badge from `x`, centred on `mid`, underlined in `line`; returns its width.
pub fn draw_word(dl: &mut DisplayList, word: &str, size: f32, x: f32, mid: f32, color: Color, line: Color) -> f32 {
    let p = pill(word, size, None);
    let base = mid - p.h / 2.0 + baseline_in(Face::Hand, p.style.size, p.h);
    dl.text(&p.text, p.style, x + p.pad_x, base, color);
    underline(dl, x + p.pad_x, x + p.w - p.pad_x, base + 0.18 * p.style.size, line);
    p.w
}

/// A pen underline from `from` to `to` at `y`.
pub fn underline(dl: &mut DisplayList, from: f32, to: f32, y: f32, color: Color) {
    let line = crate::rough::polyline(&[(from.into(), y.into()), (to.into(), y.into())], false);
    if let Some(path) = Hand::new("underline", 1.0).draw(&line, 2.5, false).first().and_then(crate::rough::to_skia) {
        dl.penned(|dl| dl.path(path, None, Some(Stroke::solid(color, 2.5).rounded())));
    }
}

/// How far apart the strokes of shading are, and how heavy.
const HATCH_GAP: f64 = 13.0;
const HATCH_PX: f32 = 3.0;

/// A shape of data as the board fills it: shaded with strokes of the pen that lean one way for an even `side` and the
/// other for an odd, leaving `keep` clear for words, and gone round with the same pen.
pub fn shade(dl: &mut DisplayList, shape: &tiny_skia::Path, color: Color, side: usize, keep: &[kurbo::Rect]) {
    let shape = rough::from_skia(shape);
    hatch(dl, &shape, HATCH_GAP, side, color.fade(0.8), keep);
    for pass in Hand::new("shade", 1.0).draw(&shape, 2.5, true) {
        if let Some(path) = rough::to_skia(&pass) {
            dl.penned(|dl| dl.path(path, None, Some(Stroke::solid(color, 2.5).rounded())));
        }
    }
}

/// The strokes of `shade` alone, `gap` apart, for what a line already bounds.
pub fn hatch(dl: &mut DisplayList, shape: &BezPath, gap: f64, side: usize, color: Color, keep: &[kurbo::Rect]) {
    let lean = if side.is_multiple_of(2) { -0.66 } else { 0.66 };
    let pen = Hand::new("hatch", 1.0);
    let mut strokes = BezPath::new();
    for stroke in rough::hatch(shape, gap, lean, keep) {
        strokes.extend(pen.line(&stroke));
    }
    if let Some(path) = rough::to_skia(&strokes) {
        dl.penned(|dl| dl.path(path, None, Some(Stroke::solid(color, HATCH_PX).rounded())));
    }
}

/// Draws a pill with its top left at (x, y), scaled about its centre by `scale`; returns its width.
pub fn draw_pill(dl: &mut DisplayList, p: &Pill, color: Color, x: f32, y: f32, scale: f32) -> f32 {
    // `scale(0)` draws nothing; a singular transform must not reach the rasterizer.
    if scale.abs() < 1e-4 {
        return p.w;
    }
    dl.group(|dl| {
        if scale != 1.0 {
            dl.scale_about(scale, x + p.w / 2.0, y + p.h / 2.0);
        }
        if crate::look::board() {
            let base = y + baseline_in(Face::Hand, p.style.size, p.h);
            dl.text(&p.text, p.style, x + p.pad_x, base, color);
            underline(dl, x + p.pad_x, x + p.w - p.pad_x, base + 0.18 * p.style.size, color);
            return;
        }
        dl.rect(x, y, p.w, p.h, BoxStyle::fill(color).radius(p.h / 2.0));
        let line = line_metrics(Face::Sans, p.style.size).normal;
        let base = y + p.pad_y + baseline_in(Face::Sans, p.style.size, line);
        dl.text(&p.text, p.style, x + p.pad_x, base, Color::css("#0b0d18"));
    });
    p.w
}

/// A `Badge` row's pills sized for `size`, with the gap `CornerBadges` puts between them.
pub fn pills(badges: &[BadgeSpec], size: f32, pad: Option<(f32, f32)>) -> Vec<(Pill, Color)> {
    badges.iter().map(|b| (pill(&b.text, size, pad), b.color)).collect()
}

/// Total width of badges laid in a row with `gap` between.
pub fn row_width(pills: &[(Pill, Color)], gap: f32) -> f32 {
    pills.iter().map(|(p, _)| p.w).sum::<f32>() + gap * pills.len().saturating_sub(1) as f32
}

/// `CornerBadges`: badges in a row (gap 6) whose top right is at (right_x, top), as `position: absolute; top; right`
/// puts them in a box whose padding edge is at `right_x`. `scale` scales the whole row about its centre.
pub fn corner_badges(dl: &mut DisplayList, badges: &[BadgeSpec], size: f32, right_x: f32, top: f32, scale: f32) {
    if badges.is_empty() {
        return;
    }
    let ps = pills(badges, size, None);
    let total = row_width(&ps, 6.0);
    let h = ps.iter().map(|(p, _)| p.h).fold(0.0, f32::max);
    // A board badge is a word just above its card: on the card's corner, the pen's border would run through it.
    let top = if crate::look::board() { top - 0.55 * h } else { top };
    dl.group(|dl| {
        if scale != 1.0 {
            dl.scale_about(scale, right_x - total / 2.0, top + h / 2.0);
        }
        let mut x = right_x - total;
        for (p, c) in &ps {
            // Whatever line passes there stops either side of the word.
            if crate::look::board() {
                dl.rect(x, top, p.w, p.h, BoxStyle::fill(crate::look::BOARD_BG).radius(8.0));
            }
            draw_pill(dl, p, *c, x, top, 1.0);
            x += p.w + 6.0;
        }
    });
}

/// What a label on a line stands on. The board has no chips: only the line stops either side of the word.
pub fn label_ground(style: BoxStyle) -> BoxStyle {
    if crate::look::board() { BoxStyle::fill(crate::look::BOARD_BG).radius(style.radius) } else { style }
}

/// A badge's drawn size.
pub fn badge_box(b: &BadgeSpec, size: f32) -> (f32, f32) {
    let p = pill(&b.text, size, None);
    (p.w, p.h)
}

/// Draws a badge with its top left at (x, y); returns its width.
pub fn draw_badge(dl: &mut DisplayList, b: &BadgeSpec, size: f32, x: f32, y: f32) -> f32 {
    draw_pill(dl, &pill(&b.text, size, None), b.color, x, y, 1.0)
}

/// Width of a row of drawn badges, 6px apart.
pub fn badges_row_width(badges: &[BadgeSpec], size: f32) -> f32 {
    badges.iter().map(|b| badge_box(b, size).0).sum::<f32>() + 6.0 * badges.len().saturating_sub(1) as f32
}

/// `CornerBadges` with its top right at (right_edge, top), unscaled.
pub fn draw_corner_badges(dl: &mut DisplayList, badges: &[BadgeSpec], size: f32, right_edge: f32, top: f32) {
    corner_badges(dl, badges, size, right_edge, top, 1.0);
}
