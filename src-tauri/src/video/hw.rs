//! Hardware encode preference from Rust config.

use std::path::Path;

use serde::Serialize;

use crate::config;

use super::encode::{hevc_videotoolbox_available, nvenc_available, videotoolbox_available};
use super::ffmpeg::find_ffmpeg;

#[derive(Debug, Clone, Serialize)]
pub struct EncodeCapabilities {
    pub ffmpeg_available: bool,
    pub prefer_hardware_encode: bool,
    pub videotoolbox_h264: bool,
    pub videotoolbox_hevc: bool,
    pub nvenc: bool,
}

fn prefer_hw(app: &tauri::AppHandle) -> bool {
    config::load_config(app)
        .ok()
        .and_then(|c| c.export_defaults)
        .map(|d| d.prefer_hardware_encode)
        .unwrap_or(true)
}

/// Resolve HW encoder flags honouring `export_defaults.prefer_hardware_encode`.
pub(crate) fn resolve_hw_flags(app: &tauri::AppHandle, ffmpeg: &Path) -> (bool, bool, bool) {
    if !prefer_hw(app) {
        return (false, false, false);
    }

    let hw_h264 = videotoolbox_available(ffmpeg);
    let hw_hevc = hevc_videotoolbox_available(ffmpeg);
    let nvenc = nvenc_available(ffmpeg) && !hw_h264;
    (hw_h264, hw_hevc, nvenc)
}

#[tauri::command]
pub fn get_encode_capabilities(app: tauri::AppHandle) -> EncodeCapabilities {
    let prefer = prefer_hw(&app);
    let Some(ffmpeg) = find_ffmpeg() else {
        return EncodeCapabilities {
            ffmpeg_available: false,
            prefer_hardware_encode: prefer,
            videotoolbox_h264: false,
            videotoolbox_hevc: false,
            nvenc: false,
        };
    };
    EncodeCapabilities {
        ffmpeg_available: true,
        prefer_hardware_encode: prefer,
        videotoolbox_h264: videotoolbox_available(&ffmpeg),
        videotoolbox_hevc: hevc_videotoolbox_available(&ffmpeg),
        nvenc: nvenc_available(&ffmpeg),
    }
}
