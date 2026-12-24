//! The mermaid scene: a Mermaid diagram drawn in the content box. A port of src/components/MermaidDiagram.tsx;
//! where the component runs Mermaid's JS in the browser, the engine draws the SVG with merman (a headless Rust
//! Mermaid) and rasterizes it with resvg. Built without the `mermaid` feature (the wasm player), the scene draws
//! the message card the component shows for a diagram that fails.

use super::media::{hash64, raster_svg};
use super::{Frame, SceneInput, SceneView};
use crate::anim::{CLAMP, Spring, interpolate, spring};
use crate::chrome::fittext::{LineHeight, TextOpts, draw_fit, fit_height};
use crate::chrome::shell::Shell;
use crate::color::Color;
use crate::display::{BoxStyle, DisplayList, Shadow};
use crate::text::{Style, baseline_in, line_metrics, shape};
use crate::textfit::{Slot, fit_lines, fit_text};
use crate::theme::{ACCENT, BG, DEL, DEL_BG, MUTED, SURFACE, TEXT, WARN, content_box};
use crate::timing::FPS;
use serde_json::Value;
use std::sync::Arc;
use tiny_skia::Pixmap;

/// Mermaid lays text out at 16px; past this, small diagrams look blown up rather than legible.
const MAX_UPSCALE: f64 = 1.9;
/// Below this scale Mermaid's 16px text draws under 12px, too small to read: the scene says so under the diagram
/// (bin/lib/validate.mjs `MERMAID_MIN_SCALE` warns on a flowchart it estimates past it).
const MIN_LEGIBLE: f64 = 0.75;
/// Room under a too-small diagram for that note.
const NOTE_H: f64 = 44.0;
const NOTE_SIZE: f32 = 22.0;

#[allow(clippy::large_enum_variant)]
enum Body {
    Diagram {
        pixmap: Arc<Pixmap>,
        key: u64,
        w: f64,
        h: f64,
        /// Said under a diagram shrunk past legible.
        note: Option<String>,
    },
    /// A message card: a Mermaid error, or (`notice`) the browser player's note that it draws no Mermaid.
    Error { title: crate::textfit::Fit, first: crate::textfit::Fit, rest: Option<crate::textfit::Fit>, notice: bool },
}

struct MermaidView {
    shell: Shell,
    body: Body,
}

/// The CSS `font-weight` merman asks about, as a number: keywords and numbers, 400 when absent or unknown.
#[cfg(feature = "mermaid")]
fn css_weight(w: Option<&str>) -> f32 {
    match w.map(str::trim) {
        Some(w) if w.eq_ignore_ascii_case("bold") => 700.0,
        Some(w) if w.eq_ignore_ascii_case("bolder") => 800.0,
        Some(w) => w.parse::<f32>().map_or(400.0, |n| n.clamp(100.0, 900.0)),
        None => 400.0,
    }
}

/// The width of `text` as the engine's shaper sets it in the font resvg draws: Inter at the style's size and weight
/// (JetBrains Mono for a monospace family). Merman measures each line it wraps itself, so `text` is one line.
#[cfg(feature = "mermaid")]
fn shaped_width(text: &str, style: &merman::svg::TextStyle) -> f64 {
    use crate::text::{Face, Style};
    let mono = style.font_family.as_deref().is_some_and(|f| {
        let f = f.to_ascii_lowercase();
        f.contains("mono") && !f.contains("inter")
    });
    let face = match (mono, crate::look::board()) {
        (true, _) => Face::Mono,
        (false, true) => Face::Hand,
        (false, false) => Face::Sans,
    };
    let size = style.font_size.max(0.0) as f32;
    let weight = css_weight(style.font_weight.as_deref());
    f64::from(crate::text::width(text, Style::new(face, weight, size)))
}

#[cfg(feature = "mermaid")]
fn measurement_policy() -> merman::svg::TextMeasurementPolicy {
    use merman::svg::{
        DeterministicTextMeasurer, MeasurementProfileId, TextMeasurementPolicy, TextMeasurementProfile,
        TextMeasurementProfileIdentity,
    };
    let id = MeasurementProfileId::new("mr-cast.inter-swash").expect("static profile id");
    let identity = TextMeasurementProfileIdentity::new(id, "1").expect("static profile version");
    let measurer = DeterministicTextMeasurer::default().with_width_callback(shaped_width);
    TextMeasurementPolicy::uniform(TextMeasurementProfile::new(identity, measurer))
}

/// The colours a diagram is drawn in.
#[cfg(feature = "mermaid")]
#[derive(Clone, Copy)]
struct Theme {
    palette: [&'static str; 8],
    node: &'static str,
    alt: &'static str,
    deep: &'static str,
    line: &'static str,
    edge: &'static str,
    accent: &'static str,
    text: &'static str,
    bg: &'static str,
    add: &'static str,
    del: &'static str,
    warn: &'static str,
    label_bg: &'static str,
    note_bg: &'static str,
    task_bg: &'static str,
    done_bg: &'static str,
    crit_bg: &'static str,
}

/// The palette's colours (src/components/theme.ts).
#[cfg(feature = "mermaid")]
const DEFAULT: Theme = Theme {
    palette: ["#7c8cff", "#3ddc97", "#fbbf24", "#ff6b7a", "#5ec8f2", "#c084fc", "#f472b6", "#a3e635"],
    node: "#1c2033",
    alt: "#161a26",
    deep: "#11131c",
    line: "#aab2c8",
    edge: "#3a3f52",
    accent: "#7c8cff",
    text: "#f2f4f8",
    bg: "#07080c",
    add: "#3ddc97",
    del: "#ff6b7a",
    warn: "#fbbf24",
    label_bg: "#0d0f16",
    note_bg: "#2a2414",
    task_bg: "#2b3360",
    done_bg: "#1f4a3a",
    crit_bg: "#4a1f27",
};

/// The board's (look.rs): chalk on a dark board, green for what is normal and orange for the problem. The diagram is
/// a picture, which the board's swap of the display list never reaches, so it is drawn in these from the start.
#[cfg(feature = "mermaid")]
const BOARD: Theme = Theme {
    palette: ["#52d28a", "#f07b4c", "#ece9e0", "#a6a397", "#3f7a58", "#b45a37", "#7fc49c", "#6e6d66"],
    node: "#20211d",
    alt: "#1b1c18",
    deep: "#121310",
    line: "#a6a397",
    edge: "#3a3b35",
    accent: "#52d28a",
    text: "#ece9e0",
    bg: "#161714",
    add: "#52d28a",
    del: "#f07b4c",
    warn: "#f07b4c",
    label_bg: "#161714",
    note_bg: "#2c2519",
    task_bg: "#24402f",
    done_bg: "#1f3a2a",
    crit_bg: "#40261b",
};

#[cfg(feature = "mermaid")]
fn render(code: &str) -> Result<(String, f64, f64), String> {
    use merman::svg::SvgPipeline;
    use merman::{
        MermaidEngine, OperationControl, RenderOutput, RenderRequest, Renderer, SourcePresentationConfig, SvgRequest,
    };
    // On the board the diagram is lettered by hand, a little larger, as the rest of the card is.
    let (sans, font) = if crate::look::board() { ("Caveat", "19px") } else { ("Inter Variable", "16px") };
    let t = if crate::look::board() { &BOARD } else { &DEFAULT };
    let Theme { palette, node, alt, deep, line, edge, accent, text, bg, add, del, warn, .. } = *t;
    let mut map = serde_json::Map::new();
    map.insert("darkMode".into(), true.into());
    for (k, v) in [
        ("fontFamily", sans),
        ("fontSize", font),
        ("background", bg),
        ("textColor", text),
        ("titleColor", text),
        ("lineColor", line),
        ("primaryColor", node),
        ("primaryTextColor", text),
        ("primaryBorderColor", accent),
        ("secondaryColor", alt),
        ("secondaryTextColor", text),
        ("secondaryBorderColor", edge),
        ("tertiaryColor", deep),
        ("tertiaryTextColor", text),
        ("tertiaryBorderColor", edge),
        ("mainBkg", node),
        ("nodeBorder", accent),
        ("clusterBkg", deep),
        ("clusterBorder", edge),
        ("edgeLabelBackground", t.label_bg),
        ("noteBkgColor", t.note_bg),
        ("noteTextColor", text),
        ("noteBorderColor", warn),
        ("sectionBkgColor", alt),
        ("altSectionBkgColor", bg),
        ("sectionBkgColor2", alt),
        ("gridColor", edge),
        ("taskBkgColor", t.task_bg),
        ("taskBorderColor", accent),
        ("taskTextColor", text),
        ("taskTextLightColor", text),
        ("taskTextOutsideColor", text),
        ("taskTextDarkColor", text),
        ("activeTaskBkgColor", accent),
        ("activeTaskBorderColor", accent),
        ("doneTaskBkgColor", t.done_bg),
        ("doneTaskBorderColor", add),
        ("critBkgColor", t.crit_bg),
        ("critBorderColor", del),
        ("todayLineColor", del),
        ("pieOpacity", "0.92"),
        ("pieStrokeColor", bg),
        ("pieOuterStrokeColor", edge),
        ("pieTitleTextColor", text),
        ("pieSectionTextColor", bg),
        ("pieLegendTextColor", text),
        ("commitLabelColor", text),
        ("commitLabelBackground", node),
        ("classText", text),
        ("labelColor", text),
        ("attributeBackgroundColorOdd", alt),
        ("attributeBackgroundColorEven", deep),
        // A quadrant chart's quadrants, a shade apart, and its points in the accent.
        ("quadrant1Fill", node),
        ("quadrant2Fill", alt),
        ("quadrant3Fill", deep),
        ("quadrant4Fill", alt),
        ("quadrant1TextFill", text),
        ("quadrant2TextFill", text),
        ("quadrant3TextFill", text),
        ("quadrant4TextFill", text),
        ("quadrantPointFill", accent),
        ("quadrantPointTextFill", text),
        ("quadrantXAxisTextFill", text),
        ("quadrantYAxisTextFill", text),
        ("quadrantTitleFill", text),
        ("quadrantInternalBorderStrokeFill", edge),
        ("quadrantExternalBorderStrokeFill", line),
    ] {
        map.insert(k.into(), v.into());
    }
    for (i, c) in palette.iter().enumerate() {
        for key in [format!("pie{}", i + 1), format!("cScale{i}"), format!("git{i}")] {
            map.insert(key, (*c).into());
        }
        for key in [format!("cScaleLabel{i}"), format!("gitBranchLabel{i}")] {
            map.insert(key, bg.into());
        }
    }
    // An xy chart reads its colours from its own object: the scene's backdrop shows through, and bars and lines take
    // the palette.
    let mut xy = serde_json::Map::new();
    xy.insert("backgroundColor".into(), "transparent".into());
    for k in ["titleColor", "dataLabelColor", "legendTextColor", "xAxisTitleColor", "xAxisLabelColor"] {
        xy.insert(k.into(), text.into());
    }
    for k in ["yAxisTitleColor", "yAxisLabelColor"] {
        xy.insert(k.into(), text.into());
    }
    for k in ["xAxisTickColor", "xAxisLineColor", "yAxisTickColor", "yAxisLineColor"] {
        xy.insert(k.into(), line.into());
    }
    xy.insert("plotColorPalette".into(), palette.join(",").into());
    map.insert("xyChart".into(), serde_json::Value::Object(xy));
    let size = if crate::look::board() { 19 } else { 16 };
    let site = SourcePresentationConfig::from_value(serde_json::json!({
        "theme": "base", "fontFamily": sans, "themeVariables": serde_json::Value::Object(map),
        "gantt": { "useWidth": 1000, "fontSize": size, "sectionFontSize": size, "barHeight": 34, "barGap": 8 },
    }));
    let renderer = Renderer::new().with_presentation_engine(MermaidEngine::new().with_site_config(site));
    let mut request = SvgRequest::default();
    request.options.diagram_id = Some("mermaid-scene".to_string());
    request.environment = request.environment.with_text_measurement_policy(measurement_policy());
    request.pipeline = Some(SvgPipeline::resvg_safe());
    let out = renderer.render(RenderRequest::svg(code, OperationControl::new(), request)).map_err(|e| e.to_string())?;
    let RenderOutput::Svg(Some(svg)) = out else { return Err("no Mermaid diagram detected".into()) };
    let svg = svg.svg().to_string();
    let svg = if crate::look::board() { by_hand(&svg) } else { svg };
    let vb = svg
        .split("viewBox=\"")
        .nth(1)
        .and_then(|s| s.split('"').next())
        .ok_or("Mermaid produced a diagram with no size")?;
    let n: Vec<f64> = vb
        .split(|c: char| c == ',' || c.is_whitespace())
        .filter(|s| !s.is_empty())
        .filter_map(|s| s.parse().ok())
        .collect();
    if n.len() != 4 || n[2] <= 0.0 || n[3] <= 0.0 {
        return Err("Mermaid produced a diagram with no size".into());
    }
    Ok((svg, n[2], n[3]))
}

/// The diagram with its boxes and straight lines drawn by hand: each keeps its classes and styles, and only its
/// geometry becomes the pen's path.
#[cfg(feature = "mermaid")]
fn by_hand(svg: &str) -> String {
    let mut out = String::with_capacity(svg.len());
    let mut rest = svg;
    let mut n = 0usize;
    while let Some(at) = [rest.find("<rect "), rest.find("<line ")].into_iter().flatten().min() {
        let Some(end) = rest[at..].find('>').map(|e| at + e) else { break };
        let tag = &rest[at..=end];
        out.push_str(&rest[..at]);
        match tag.strip_suffix("/>").and_then(|t| drawn(t, n)) {
            Some(path) => out.push_str(&path),
            None => out.push_str(tag),
        }
        n += 1;
        rest = &rest[end + 1..];
    }
    out.push_str(rest);
    out
}

/// A `<rect` or `<line` tag, without its close, as a path the pen drew; None for one too small to show a wobble, or
/// sized in other units.
#[cfg(feature = "mermaid")]
fn drawn(tag: &str, n: usize) -> Option<String> {
    let line = tag.starts_with("<line ");
    // The tag's own attributes, apart from the geometry the path replaces.
    let mut kept = String::new();
    let mut geometry = std::collections::HashMap::new();
    let mut rest = &tag[6..];
    while let Some((name, after)) = rest.split_once("=\"") {
        let (value, after) = after.split_once('"')?;
        let name = name.trim();
        if ["x", "y", "width", "height", "rx", "ry", "x1", "y1", "x2", "y2"].contains(&name) {
            geometry.insert(name, value.parse::<f64>().ok()?);
        } else {
            kept.push_str(&format!(" {name}=\"{value}\""));
        }
        rest = after;
    }
    let of = |k: &str| geometry.get(k).copied().unwrap_or(0.0);
    let shape = if line {
        crate::rough::polyline(&[(of("x1"), of("y1")), (of("x2"), of("y2"))], false)
    } else {
        let (w, h) = (of("width"), of("height"));
        if w < 14.0 || h < 14.0 {
            return None;
        }
        let rx = geometry.get("rx").copied().unwrap_or_else(|| of("ry"));
        crate::rough::rect(of("x"), of("y"), w, h, rx, geometry.get("ry").copied().unwrap_or(rx))
    };
    let pen = crate::rough::Hand::new(&format!("mermaid{n}"), 1.0).line(&shape);
    let d = crate::rough::d_of(&pen, 1.0);
    Some(if line { format!("<path d=\"{d}\" fill=\"none\"{kept}/>") } else { format!("<path d=\"{d}Z\"{kept}/>") })
}

#[cfg(not(feature = "mermaid"))]
fn render(_code: &str) -> Result<(String, f64, f64), String> {
    Err(String::new())
}

/// The browser player's build has no Mermaid: its card says so calmly, and names the command that draws the scene.
const DRAWS_MERMAID: bool = cfg!(feature = "mermaid");

/// The root `<svg>` sized to fill the raster, as `sizedSvg` does.
fn sized(svg: &str, w: u32, h: u32) -> String {
    let Some(start) = svg.find("<svg") else { return svg.to_string() };
    let Some(end) = svg[start..].find('>').map(|e| e + start) else { return svg.to_string() };
    let tag = &svg[start..end];
    let strip = |tag: &str, name: &str| -> String {
        let pat = format!(" {name}=\"");
        match tag.find(&pat) {
            Some(i) => {
                let close = tag[i + pat.len()..].find('"').map_or(tag.len(), |c| c + i + pat.len() + 1);
                format!("{}{}", &tag[..i], &tag[close..])
            }
            None => tag.to_string(),
        }
    };
    let mut t = strip(&strip(&strip(tag, "width"), "height"), "style");
    t.push_str(&format!(" width=\"{w}\" height=\"{h}\""));
    format!("{}{}{}", &svg[..start], t, &svg[end..])
}

pub fn prepare(input: &SceneInput) -> Result<Box<dyn SceneView>, String> {
    let scene = input.scene;
    let code = scene.get("code").and_then(Value::as_str).unwrap_or("");
    let shell = Shell::new(scene);
    let (bw, bh) = content_box(scene.get("title").and_then(Value::as_str).is_some_and(|t| !t.is_empty()));
    let body = match render(code) {
        Ok((svg, w, h)) => {
            let scale = (bw / w).min(bh / h).min(MAX_UPSCALE);
            let small = scale < MIN_LEGIBLE;
            let scale = if small { (bw / w).min((bh - NOTE_H) / h) } else { scale };
            let note = small.then(|| {
                format!(
                    "Too large to read here: drawn at {}% of its size. Split it into smaller diagrams.",
                    (scale * 100.0).round()
                )
            });
            let (pw, ph) = ((w * scale).round() as u32, (h * scale).round() as u32);
            let svg = sized(&svg, pw, ph);
            match raster_svg(&svg, pw, ph) {
                Some(p) => Body::Diagram { pixmap: Arc::new(p), key: hash64(&svg), w: w * scale, h: h * scale, note },
                None => error_body("Mermaid produced a diagram that cannot be drawn"),
            }
        }
        Err(_) if !DRAWS_MERMAID => message_body(
            "Not drawn in the browser player",
            &format!(
                "This scene is a Mermaid diagram, which only the video renderer draws.\nRun mr-cast still {} (with the --dir or --name this run plays from) or render it to see it.",
                input.index
            ),
            true,
        ),
        Err(m) => error_body(&m),
    };
    Ok(Box::new(MermaidView { shell, body }))
}

fn error_body(message: &str) -> Body {
    message_body("Mermaid diagram failed to render", message, false)
}

fn message_body(heading: &str, message: &str, notice: bool) -> Body {
    let mut lines = message.trim().split('\n');
    let first = lines.next().unwrap_or("Unknown Mermaid error").to_string();
    let rest: Vec<String> = lines.map(String::from).collect();
    let mut title = Slot::named("eyebrow", 1104.0);
    title.size = 20.0;
    title.min = 20.0;
    title.weight = 800.0;
    title.letter_spacing = Some(2.0);
    title.upper = Some(true);
    let mut head = Slot::named("imageCaption", 1104.0);
    head.size = 32.0;
    head.min = 32.0;
    head.weight = 650.0;
    head.lines = 99;
    head.line_height = 1.3;
    head.balanced = Some(false);
    let rest = (!rest.is_empty()).then(|| {
        let mut slot = Slot::named("payload", 1104.0);
        slot.size = 20.0;
        slot.min = 20.0;
        slot.line_height = 1.45;
        fit_lines(&rest, &slot, 220.0)
    });
    Body::Error { title: fit_text(heading, &title), first: fit_text(&first, &head), rest, notice }
}

impl SceneView for MermaidView {
    fn draw(&self, f: &Frame, dl: &mut DisplayList) {
        let enter = spring(f.frame - 4.0, FPS, Spring::damping(200.0));
        self.shell.draw(dl, f.frame, f.duration, None, |dl, bx| match &self.body {
            Body::Diagram { pixmap, key, w, h, note } => {
                let room = bx.h as f64 - if note.is_some() { NOTE_H } else { 0.0 };
                let (x, y) = ((bx.w as f64 - w) / 2.0, (room - h) / 2.0);
                dl.save();
                dl.fade(enter.min(1.0) as f32);
                let s = interpolate(enter, &[0.0, 1.0], &[0.94, 1.0], CLAMP) as f32;
                dl.scale_about(s, (x + w / 2.0) as f32, (y + h / 2.0) as f32);
                dl.image(pixmap.clone(), *key, x as f32, y as f32, *w as f32, *h as f32);
                dl.restore();
                if let Some(n) = note {
                    let st = Style::sans(500.0, NOTE_SIZE);
                    let tw = crate::text::width(n, st);
                    let lh = line_metrics(crate::text::Face::Sans, NOTE_SIZE).normal;
                    let top = bx.h - NOTE_H as f32 + (NOTE_H as f32 - lh) / 2.0;
                    dl.save();
                    dl.fade(enter.min(1.0) as f32);
                    dl.text(n, st, (bx.w - tw) / 2.0, top + baseline_in(crate::text::Face::Sans, NOTE_SIZE, lh), WARN);
                    dl.restore();
                }
            }
            Body::Error { title, first, rest, notice } => {
                let (edge, glow) = if *notice { (MUTED, Color::TRANSPARENT) } else { (DEL, DEL_BG) };
                let w = 1200.0f32;
                let inner = |fit: &crate::textfit::Fit| fit_height(fit, LineHeight::Fit);
                let mut h = 40.0 + 40.0 + 4.0 + inner(title) + 16.0 + inner(first);
                if let Some(r) = rest {
                    h += 24.0 + inner(r).min(220.0);
                }
                let (x, y) = ((bx.w - w) / 2.0, (bx.h - h) / 2.0);
                dl.save();
                dl.fade(1.0);
                dl.rect(
                    x,
                    y,
                    w,
                    h,
                    BoxStyle::fill(SURFACE).radius(24.0).border(edge, 2.0).shadow(Shadow {
                        dx: 0.0,
                        dy: 0.0,
                        blur: 0.0,
                        spread: 6.0,
                        color: glow,
                    }),
                );
                let mut top = y + 2.0 + 40.0;
                top +=
                    draw_fit(dl, title, x + 2.0 + 48.0, top, TextOpts::new(if *notice { ACCENT } else { DEL })) + 16.0;
                top += draw_fit(dl, first, x + 2.0 + 48.0, top, TextOpts::new(TEXT));
                if let Some(r) = rest {
                    draw_fit(dl, r, x + 2.0 + 48.0, top + 24.0, TextOpts::new(MUTED));
                }
                dl.restore();
            }
        });
        let _ = (ACCENT, BG, Color::TRANSPARENT, Style::mono(400.0, 1.0), baseline_in, line_metrics, shape);
    }
}
