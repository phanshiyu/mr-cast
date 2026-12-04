//! Burned-in captions: the current page of the spoken text, the current word lit (src/components/Captions.tsx).
//! Lines wrap by their drawn width, and a word wider than a line, such as a long URL, breaks across lines.

use crate::anim::{CLAMP, interpolate};
use crate::color::Color;
use crate::display::{BoxStyle, DisplayList, Paint};
use crate::text::{Style, baseline_in, shape, width};
use crate::theme::{ACCENT_GLOW, CAPTION_BAND, TEXT};
use crate::timing::{Segment, spoken_at};

/// The widest a caption line is drawn, centred in the frame.
const MAX_WIDTH: f32 = 1600.0;
const SIZE: f32 = 36.0;
/// On the board: the captions' size, and how far their last line sits above the bottom.
const BOARD_SIZE: f32 = 26.0;
const BOARD_BOTTOM: f32 = 34.0;

/// A word, or the part of one that fits a line: its index among the spoken words and its text.
type Piece<'a> = (usize, &'a str);

/// Each word as pieces no wider than `max`: the word itself, or a word too wide for a line cut where it fills one.
fn pieces<'a>(words: &[&'a str], style: Style, max: f32) -> Vec<Piece<'a>> {
    let mut out = Vec::new();
    for (i, w) in words.iter().enumerate() {
        let mut rest: &str = w;
        while width(rest, style) > max {
            let cut = rest
                .char_indices()
                .skip(1)
                .map(|(at, _)| at)
                .take_while(|&at| width(&rest[..at], style) <= max)
                .last()
                .unwrap_or_else(|| rest.chars().next().map_or(rest.len(), char::len_utf8));
            out.push((i, &rest[..cut]));
            rest = &rest[cut..];
        }
        if !rest.is_empty() {
            out.push((i, rest));
        }
    }
    out
}

/// Greedy wrap of the pieces by drawn width; a word cut across lines starts each part on a line of its own.
fn wrap_pieces<'a>(pieces: &[Piece<'a>], style: Style, max: f32) -> Vec<Vec<Piece<'a>>> {
    let space = width(" ", style);
    let mut lines: Vec<Vec<Piece>> = Vec::new();
    let mut current: Vec<Piece> = Vec::new();
    let mut length = 0.0;
    for (k, &p) in pieces.iter().enumerate() {
        let w = width(p.1, style);
        let cut = k > 0 && pieces[k - 1].0 == p.0;
        if !current.is_empty() && (cut || length + space + w > max) {
            lines.push(std::mem::take(&mut current));
            length = 0.0;
        }
        length += if current.is_empty() { 0.0 } else { space } + w;
        current.push(p);
    }
    if !current.is_empty() {
        lines.push(current);
    }
    lines
}

pub fn draw(dl: &mut DisplayList, segments: &[Segment], frame: f64, duration: f64) {
    let (index, word) = spoken_at(segments, frame);
    let text = &segments[index].text;
    let words: Vec<&str> = text.split_whitespace().collect();
    // On the board the captions step back for the drawing (ADR 49): smaller, dim, with no band or glow.
    let board = crate::look::board();
    let size = if board { BOARD_SIZE } else { SIZE };
    let style = Style::sans(500.0, size);
    let lines = wrap_pieces(&pieces(&words, style, MAX_WIDTH), style, MAX_WIDTH);
    let current = word.min(words.len().saturating_sub(1));
    let line_index = lines.iter().position(|l| l.iter().any(|p| p.0 == current)).unwrap_or(0);
    let start = line_index / 2 * 2;
    let page = &lines[start.min(lines.len())..(start + 2).min(lines.len())];
    let opacity = interpolate(frame, &[0.0, 8.0, duration - 6.0, duration], &[0.0, 1.0, 1.0, 0.0], CLAMP) as f32;
    let line_h = size * 1.4;
    dl.save();
    dl.fade(opacity);
    let top = 1080.0 - CAPTION_BAND;
    if !board {
        let band = Color::rgba8(5, 6, 10, 0.92);
        dl.rect(
            0.0,
            top,
            1920.0,
            CAPTION_BAND,
            BoxStyle::fill(Paint::Linear {
                start: (0.0, 1080.0),
                end: (0.0, top),
                stops: vec![(0.3, band), (1.0, band.alpha(0.0))],
            }),
        );
    }
    let space = width(" ", style);
    let block = line_h * page.len() as f32;
    let mut y = if board { 1080.0 - BOARD_BOTTOM - block } else { top + (CAPTION_BAND - block) / 2.0 };
    for line in page {
        let base = y + baseline_in(style.face, size, line_h);
        let total: f32 = line.iter().map(|p| width(p.1, style)).sum::<f32>() + space * (line.len() as f32 - 1.0);
        let mut x = (1920.0 - total) / 2.0;
        for &(wi, piece) in line {
            let run = shape(piece, style);
            let w = run.width;
            if board {
                let a = if wi == word {
                    0.7
                } else if wi < word {
                    0.5
                } else {
                    0.22
                };
                dl.run(run, x, base, TEXT.alpha(a));
            } else if wi == word {
                dl.run_glow(run, x, base, TEXT, (18.0, ACCENT_GLOW));
            } else {
                let a = if wi < word { 0.92 } else { 0.38 };
                dl.run(run, x, base, TEXT.alpha(a));
            }
            x += w + space;
        }
        y += line_h;
    }
    dl.restore();
}
