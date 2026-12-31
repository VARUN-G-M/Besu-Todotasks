use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SavedIconPosition {
    pub monitor_name: Option<String>,
    pub scale_factor: f64,
    pub logical_offset_x: f64,
    pub logical_offset_y: f64,
    pub physical_x: i32,
    pub physical_y: i32,
}

#[derive(Debug, Clone, PartialEq)]
pub struct MonitorWorkArea {
    pub name: Option<String>,
    pub x: i32,
    pub y: i32,
    pub width: u32,
    pub height: u32,
    pub scale_factor: f64,
    pub is_primary: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct PixelRect {
    pub x: i32,
    pub y: i32,
    pub width: u32,
    pub height: u32,
}

pub const ICON_LOGICAL_SIZE: f64 = 72.0;
pub const DEFAULT_MARGIN_LOGICAL: f64 = 24.0;
pub const PANEL_GAP_LOGICAL: f64 = 10.0;
pub const PANEL_WIDTH_LOGICAL: f64 = 360.0;
pub const PANEL_MAX_HEIGHT_LOGICAL: f64 = 520.0;
pub const PANEL_MIN_HEIGHT_LOGICAL: f64 = 200.0;

pub fn clamp_to_work_area(
    x: i32,
    y: i32,
    win_w: u32,
    win_h: u32,
    wa: &MonitorWorkArea,
) -> (i32, i32) {
    let max_x = wa.x + (wa.width as i32 - win_w as i32).max(0);
    let max_y = wa.y + (wa.height as i32 - win_h as i32).max(0);
    (x.clamp(wa.x, max_x), y.clamp(wa.y, max_y))
}

pub fn pick_primary_monitor(monitors: &[MonitorWorkArea]) -> Option<&MonitorWorkArea> {
    monitors
        .iter()
        .find(|m| m.is_primary)
        .or_else(|| monitors.first())
}

pub fn find_monitor_containing_point<'a>(
    monitors: &'a [MonitorWorkArea],
    cx: i32,
    cy: i32,
) -> Option<&'a MonitorWorkArea> {
    monitors.iter().find(|m| {
        cx >= m.x
            && cx < m.x + m.width as i32
            && cy >= m.y
            && cy < m.y + m.height as i32
    })
}

/// Resolves the icon window's physical position on launch, restoring across
/// monitors and DPI scales, and moving back onto primary screen if disconnected.
pub fn resolve_icon_position(
    saved: Option<&SavedIconPosition>,
    monitors: &[MonitorWorkArea],
) -> (i32, i32) {
    let Some(primary) = pick_primary_monitor(monitors) else {
        return (100, 100);
    };

    if let Some(pos) = saved {
        // 1. Try exact matching monitor name (handles DPI scale shifts cleanly)
        if let Some(saved_name) = &pos.monitor_name {
            if let Some(target_mon) = monitors
                .iter()
                .find(|m| m.name.as_deref() == Some(saved_name.as_str()))
            {
                let icon_px = (ICON_LOGICAL_SIZE * target_mon.scale_factor).round() as u32;
                let x = target_mon.x
                    + (pos.logical_offset_x * target_mon.scale_factor).round() as i32;
                let y = target_mon.y
                    + (pos.logical_offset_y * target_mon.scale_factor).round() as i32;
                return clamp_to_work_area(x, y, icon_px, icon_px, target_mon);
            }
        }

        // 2. If monitor had no name (or wasn't found), check if physical center is still on any connected monitor
        if pos.monitor_name.is_none() {
            let approx_half = (ICON_LOGICAL_SIZE * pos.scale_factor / 2.0).round() as i32;
            if let Some(mon) = find_monitor_containing_point(
                monitors,
                pos.physical_x + approx_half,
                pos.physical_y + approx_half,
            ) {
                let icon_px = (ICON_LOGICAL_SIZE * mon.scale_factor).round() as u32;
                return clamp_to_work_area(pos.physical_x, pos.physical_y, icon_px, icon_px, mon);
            }
        }

        // 3. Previous monitor was disconnected — move icon safely onto primary monitor's work area
        let icon_px = (ICON_LOGICAL_SIZE * primary.scale_factor).round() as u32;
        let x = primary.x + (pos.logical_offset_x * primary.scale_factor).round() as i32;
        let y = primary.y + (pos.logical_offset_y * primary.scale_factor).round() as i32;
        return clamp_to_work_area(x, y, icon_px, icon_px, primary);
    }

    // First-run default: bottom-right of primary monitor's work area with 24dp margin
    let icon_px = (ICON_LOGICAL_SIZE * primary.scale_factor).round() as u32;
    let margin_px = (DEFAULT_MARGIN_LOGICAL * primary.scale_factor).round() as i32;
    let x = primary.x + primary.width as i32 - icon_px as i32 - margin_px;
    let y = primary.y + primary.height as i32 - icon_px as i32 - margin_px;
    clamp_to_work_area(x, y, icon_px, icon_px, primary)
}

/// Computes panel physical geometry `(x, y, width, height)` beside the icon,
/// flipped horizontally if needed and clamped strictly inside the monitor's work area.
pub fn compute_panel_geometry(
    icon_rect: PixelRect,
    desired_logical_height: f64,
    work_area: &MonitorWorkArea,
) -> PixelRect {
    let scale = work_area.scale_factor.max(0.5);
    let max_avail_logical_h = ((work_area.height as f64) / scale - 12.0).max(PANEL_MIN_HEIGHT_LOGICAL);
    let logical_h = desired_logical_height
        .clamp(PANEL_MIN_HEIGHT_LOGICAL, PANEL_MAX_HEIGHT_LOGICAL)
        .min(max_avail_logical_h);

    let panel_w = ((PANEL_WIDTH_LOGICAL * scale).round() as u32).min(work_area.width);
    let panel_h = ((logical_h * scale).round() as u32).min(work_area.height);
    let gap = (PANEL_GAP_LOGICAL * scale).round() as i32;

    let space_left = icon_rect.x - work_area.x;
    let space_right =
        (work_area.x + work_area.width as i32) - (icon_rect.x + icon_rect.width as i32);

    let raw_x = if space_left >= panel_w as i32 + gap {
        icon_rect.x - gap - panel_w as i32
    } else if space_right >= panel_w as i32 + gap {
        icon_rect.x + icon_rect.width as i32 + gap
    } else if space_left >= space_right {
        icon_rect.x - gap - panel_w as i32
    } else {
        icon_rect.x + icon_rect.width as i32 + gap
    };

    let icon_center_y = icon_rect.y + (icon_rect.height as i32) / 2;
    let wa_center_y = work_area.y + (work_area.height as i32) / 2;
    let raw_y = if icon_center_y > wa_center_y {
        icon_rect.y + icon_rect.height as i32 - panel_h as i32
    } else {
        icon_rect.y
    };

    let (x, y) = clamp_to_work_area(raw_x, raw_y, panel_w, panel_h, work_area);
    PixelRect {
        x,
        y,
        width: panel_w,
        height: panel_h,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn primary_1080p() -> MonitorWorkArea {
        MonitorWorkArea {
            name: Some("DISPLAY1".to_string()),
            x: 0,
            y: 0,
            width: 1920,
            height: 1032, // 48px taskbar
            scale_factor: 1.0,
            is_primary: true,
        }
    }

    fn secondary_4k_hidpi() -> MonitorWorkArea {
        MonitorWorkArea {
            name: Some("DISPLAY2".to_string()),
            x: 1920,
            y: 0,
            width: 3840,
            height: 2080,
            scale_factor: 2.0,
            is_primary: false,
        }
    }

    #[test]
    fn first_launch_places_bottom_right_on_primary() {
        let pos = resolve_icon_position(None, &[primary_1080p()]);
        assert_eq!(pos, (1920 - 72 - 24, 1032 - 72 - 24));
    }

    #[test]
    fn disconnected_monitor_moves_icon_back_onto_primary() {
        let saved = SavedIconPosition {
            monitor_name: Some("DISPLAY2".to_string()),
            scale_factor: 2.0,
            logical_offset_x: 1600.0,
            logical_offset_y: 800.0,
            physical_x: 5120,
            physical_y: 1600,
        };
        let p = primary_1080p();
        let pos = resolve_icon_position(Some(&saved), &[p.clone()]);
        assert!(pos.0 >= 0 && pos.0 + 72 <= p.width as i32);
        assert!(pos.1 >= 0 && pos.1 + 72 <= p.height as i32);
    }

    #[test]
    fn restores_on_second_monitor_with_new_dpi_scale() {
        let saved = SavedIconPosition {
            monitor_name: Some("DISPLAY2".to_string()),
            scale_factor: 1.5,
            logical_offset_x: 100.0,
            logical_offset_y: 200.0,
            physical_x: 2070,
            physical_y: 300,
        };
        let pos = resolve_icon_position(Some(&saved), &[primary_1080p(), secondary_4k_hidpi()]);
        assert_eq!(pos, (1920 + 200, 400));
    }

    #[test]
    fn panel_flips_right_when_icon_is_near_left_edge() {
        let p = primary_1080p();
        let icon = PixelRect {
            x: 20,
            y: 900,
            width: 72,
            height: 72,
        };
        let panel = compute_panel_geometry(icon, 520.0, &p);
        assert_eq!(panel.x, 20 + 72 + 10);
        assert!(panel.y >= 0 && panel.y + panel.height as i32 <= p.height as i32);
    }

    #[test]
    fn panel_clamps_on_small_screen_never_cut_off() {
        let small = MonitorWorkArea {
            name: Some("SMALL".to_string()),
            x: 0,
            y: 0,
            width: 800,
            height: 480,
            scale_factor: 1.0,
            is_primary: true,
        };
        let icon = PixelRect {
            x: 700,
            y: 400,
            width: 72,
            height: 72,
        };
        let panel = compute_panel_geometry(icon, 520.0, &small);
        assert!(panel.x >= 0 && panel.x + panel.width as i32 <= 800);
        assert!(panel.y >= 0 && panel.y + panel.height as i32 <= 480);
    }
}
