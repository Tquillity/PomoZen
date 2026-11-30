//! Small icons drawn at runtime on raw RGBA buffers, so no extra assets are
//! needed: the Windows taskbar overlay dot per mode and the tray icon's
//! "update available" badge.

use std::sync::Mutex;

use tauri::image::Image;
use tauri::AppHandle;

#[cfg(any(windows, test))]
/// Mode colours used when the theme does not provide one.
fn fallback_color(mode: &str) -> [u8; 3] {
    match mode {
        "short" => [0x38, 0x85, 0x8a],
        "long" => [0x39, 0x70, 0x97],
        "flow" => [0x7d, 0x53, 0xa2],
        _ => [0xba, 0x49, 0x49],
    }
}

#[cfg(any(windows, test))]
/// Parse `#rgb` or `#rrggbb`.
pub fn parse_hex(color: &str) -> Option<[u8; 3]> {
    let hex = color.trim().strip_prefix('#')?;
    let digit = |i: usize| u8::from_str_radix(hex.get(i..i + 1)?, 16).ok();
    match hex.len() {
        3 => Some([digit(0)? * 17, digit(1)? * 17, digit(2)? * 17]),
        6 => {
            let byte = |i: usize| u8::from_str_radix(hex.get(i..i + 2)?, 16).ok();
            Some([byte(0)?, byte(2)?, byte(4)?])
        }
        _ => None,
    }
}

#[cfg(any(windows, test))]
pub fn mode_color(mode: &str, theme: Option<&str>) -> [u8; 3] {
    theme
        .and_then(parse_hex)
        .unwrap_or_else(|| fallback_color(mode))
}

/// Alpha-blend `color` over the pixel at `idx` with coverage `alpha` (0..=1).
fn blend(rgba: &mut [u8], idx: usize, color: [u8; 3], alpha: f32) {
    if alpha <= 0.0 {
        return;
    }
    let a = alpha.min(1.0);
    let dst_a = rgba[idx + 3] as f32 / 255.0;
    let out_a = a + dst_a * (1.0 - a);
    for c in 0..3 {
        let src = color[c] as f32;
        let dst = rgba[idx + c] as f32;
        let value = if out_a > 0.0 {
            (src * a + dst * dst_a * (1.0 - a)) / out_a
        } else {
            0.0
        };
        rgba[idx + c] = value.round().clamp(0.0, 255.0) as u8;
    }
    rgba[idx + 3] = (out_a * 255.0).round().clamp(0.0, 255.0) as u8;
}

/// Draw an anti-aliased disc with a white ring onto an RGBA buffer.
fn draw_disc(rgba: &mut [u8], width: u32, height: u32, cx: f32, cy: f32, r: f32, fill: [u8; 3]) {
    let ring = (r * 0.18).max(1.0);
    for y in 0..height {
        for x in 0..width {
            let dx = x as f32 + 0.5 - cx;
            let dy = y as f32 + 0.5 - cy;
            let d = (dx * dx + dy * dy).sqrt();
            let idx = ((y * width + x) * 4) as usize;
            // Outer edge (white ring), then the coloured fill inside it.
            blend(rgba, idx, [255, 255, 255], r + 0.5 - d);
            blend(rgba, idx, fill, r - ring + 0.5 - d);
        }
    }
}

#[cfg(any(windows, test))]
/// A `size`×`size` coloured dot (RGBA).
pub fn dot(size: u32, color: [u8; 3]) -> Vec<u8> {
    let mut rgba = vec![0; (size * size * 4) as usize];
    let half = size as f32 / 2.0;
    draw_disc(&mut rgba, size, size, half, half, half - 0.5, color);
    rgba
}

/// Copy of an icon with a badge dot in the top-right corner.
pub fn with_badge(rgba: &[u8], width: u32, height: u32) -> Vec<u8> {
    let mut out = rgba.to_vec();
    let side = width.min(height) as f32;
    let r = side * 0.24;
    draw_disc(
        &mut out,
        width,
        height,
        width as f32 - r - side * 0.02,
        r + side * 0.02,
        r,
        [0xf5, 0x9e, 0x0b],
    );
    out
}

/// Swap the tray icon for a badged variant while an update is available.
pub fn tray_icon(app: &AppHandle, badged: bool) -> Option<Image<'static>> {
    let base = app.default_window_icon()?;
    let (w, h) = (base.width(), base.height());
    let rgba = if badged {
        with_badge(base.rgba(), w, h)
    } else {
        base.rgba().to_vec()
    };
    Some(Image::new_owned(rgba, w, h))
}

static LAST_OVERLAY: Mutex<Option<String>> = Mutex::new(None);

/// Windows taskbar overlay: a dot in the session's colour while a session is
/// in progress, nothing when idle. Other platforms have no overlay icons.
pub fn set_overlay(app: &AppHandle, mode: &str, color: Option<&str>, active: bool) {
    let key = active.then(|| format!("{mode}{}", color.unwrap_or_default()));
    {
        let mut last = LAST_OVERLAY.lock().unwrap_or_else(|e| e.into_inner());
        if *last == key {
            return;
        }
        last.clone_from(&key);
    }
    #[cfg(windows)]
    {
        use tauri::Manager;
        if let Some(window) = app.get_webview_window(crate::windows::MAIN) {
            let icon = key.map(|_| Image::new_owned(dot(32, mode_color(mode, color)), 32, 32));
            let _ = window.set_overlay_icon(icon);
        }
    }
    #[cfg(not(windows))]
    let _ = (app, mode, color);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_hex_colours() {
        assert_eq!(parse_hex("#ba4949"), Some([0xba, 0x49, 0x49]));
        assert_eq!(parse_hex("#fff"), Some([255, 255, 255]));
        assert_eq!(parse_hex("var(--x)"), None);
        assert_eq!(parse_hex("#12345"), None);
        assert_eq!(mode_color("short", Some("#010203")), [1, 2, 3]);
        assert_eq!(mode_color("short", None), fallback_color("short"));
    }

    #[test]
    fn dot_is_opaque_in_the_middle_and_clear_in_the_corner() {
        let rgba = dot(16, [10, 20, 30]);
        let centre = ((8 * 16 + 8) * 4) as usize;
        assert_eq!(&rgba[centre..centre + 4], &[10, 20, 30, 255]);
        assert_eq!(rgba[3], 0);
    }

    #[test]
    fn badge_keeps_the_rest_of_the_icon() {
        let base = vec![50u8; 32 * 32 * 4];
        let badged = with_badge(&base, 32, 32);
        assert_eq!(&badged[..4], &base[..4]);
        let top_right = ((5 * 32 + 26) * 4) as usize;
        assert_ne!(
            &badged[top_right..top_right + 4],
            &base[top_right..top_right + 4]
        );
    }
}
