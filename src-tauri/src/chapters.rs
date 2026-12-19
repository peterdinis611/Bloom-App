//! Chapter deliverables: SubRip + YouTube chapter lists written next to the video.

use std::fs;
use std::path::{Path, PathBuf};

use serde::Serialize;

use crate::error::{coded, codes};
use crate::types::ChapterMarker;
use crate::util::{bloom_dir, find_recording};

const DEFAULT_HOLD_SECS: f64 = 2.4;

#[derive(Debug, Clone, Serialize)]
pub struct ChapterExport {
    pub srt_path: String,
    pub youtube_path: String,
    pub youtube_text: String,
    pub count: usize,
}

fn pad2(n: u32) -> String {
    format!("{n:02}")
}

/// `HH:MM:SS,mmm` for SubRip.
pub(crate) fn format_srt_timestamp(secs: f64) -> String {
    let clamped = secs.max(0.0);
    let total_ms = (clamped * 1000.0).round() as u64;
    let ms = total_ms % 1000;
    let total_secs = total_ms / 1000;
    let s = (total_secs % 60) as u32;
    let total_mins = total_secs / 60;
    let m = (total_mins % 60) as u32;
    let h = (total_mins / 60) as u32;
    format!("{}:{}:{},{:03}", pad2(h), pad2(m), pad2(s), ms)
}

/// YouTube chapter stamp: `M:SS` or `H:MM:SS`.
pub(crate) fn format_youtube_timestamp(secs: f64) -> String {
    let total = secs.max(0.0).floor() as u64;
    let s = (total % 60) as u32;
    let total_mins = total / 60;
    let m = (total_mins % 60) as u32;
    let h = (total_mins / 60) as u32;
    if h > 0 {
        format!("{h}:{}:{}", pad2(m), pad2(s))
    } else {
        format!("{m}:{}", pad2(s))
    }
}

fn sorted_named(chapters: &[ChapterMarker]) -> Vec<&ChapterMarker> {
    let mut v: Vec<&ChapterMarker> = chapters
        .iter()
        .filter(|c| !c.title.trim().is_empty())
        .collect();
    v.sort_by(|a, b| a.time.partial_cmp(&b.time).unwrap_or(std::cmp::Ordering::Equal));
    v
}

pub(crate) fn chapters_to_srt(chapters: &[ChapterMarker], hold_secs: f64) -> String {
    let hold = hold_secs.max(0.2);
    sorted_named(chapters)
        .into_iter()
        .enumerate()
        .map(|(i, c)| {
            let start = c.time.max(0.0);
            let end = start + hold;
            format!(
                "{}\n{} --> {}\n{}\n",
                i + 1,
                format_srt_timestamp(start),
                format_srt_timestamp(end),
                c.title.trim()
            )
        })
        .collect::<Vec<_>>()
        .join("\n")
        .trim()
        .to_string()
}

pub(crate) fn chapters_to_youtube(chapters: &[ChapterMarker]) -> String {
    sorted_named(chapters)
        .into_iter()
        .map(|c| format!("{} {}", format_youtube_timestamp(c.time), c.title.trim()))
        .collect::<Vec<_>>()
        .join("\n")
}

fn sidecar_stem(video: &Path) -> PathBuf {
    video.with_extension("")
}

/// Persist chapters on the sidecar and write `.srt` + `.chapters.txt` next to the video.
pub(crate) fn write_chapter_files(
    video: &Path,
    chapters: &[ChapterMarker],
    hold_secs: f64,
) -> Result<ChapterExport, String> {
    let named = sorted_named(chapters);
    if named.is_empty() {
        return Err(coded(codes::NO_CHAPTERS, "No named chapters to export"));
    }
    let srt = chapters_to_srt(chapters, hold_secs);
    let youtube = chapters_to_youtube(chapters);
    let stem = sidecar_stem(video);
    let srt_path = PathBuf::from(format!("{}.srt", stem.to_string_lossy()));
    let youtube_path = PathBuf::from(format!("{}.chapters.txt", stem.to_string_lossy()));
    fs::write(&srt_path, format!("{srt}\n")).map_err(|e| coded(codes::WRITE_FAILED, format!("Cannot write SRT: {e}")))?;
    fs::write(&youtube_path, format!("{youtube}\n"))
        .map_err(|e| coded(codes::WRITE_FAILED, format!("Cannot write YouTube chapters: {e}")))?;
    Ok(ChapterExport {
        srt_path: srt_path.to_string_lossy().into_owned(),
        youtube_path: youtube_path.to_string_lossy().into_owned(),
        youtube_text: youtube,
        count: named.len(),
    })
}

#[tauri::command]
pub(crate) fn export_recording_chapters(
    app: tauri::AppHandle,
    id: String,
    chapters: Option<Vec<ChapterMarker>>,
    hold_secs: Option<f64>,
) -> Result<ChapterExport, String> {
    let dir = bloom_dir(&app)?;
    let entry = find_recording(&dir, &id).ok_or_else(|| {
        coded(codes::RECORDING_NOT_FOUND, format!("Recording {id} not found"))
    })?;
    let markers = match chapters {
        Some(list) => {
            let mut meta = entry.meta.clone();
            meta.chapters = list.clone();
            let json = serde_json::to_string_pretty(&meta)
                .map_err(|e| coded(codes::SERIALIZE_FAILED, format!("Serialise error: {e}")))?;
            fs::write(&entry.meta_path, json)
                .map_err(|e| coded(codes::WRITE_FAILED, format!("Cannot update sidecar: {e}")))?;
            list
        }
        None => entry.meta.chapters.clone(),
    };
    write_chapter_files(
        Path::new(&entry.path),
        &markers,
        hold_secs.unwrap_or(DEFAULT_HOLD_SECS),
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    fn ch(time: f64, title: &str) -> ChapterMarker {
        ChapterMarker {
            id: title.to_string(),
            time,
            title: title.to_string(),
        }
    }

    #[test]
    fn srt_and_youtube_match_editor_format() {
        let list = vec![ch(65.5, "Middle"), ch(1.0, "Start")];
        assert_eq!(
            chapters_to_srt(&list, 2.4),
            "1\n00:00:01,000 --> 00:00:03,400\nStart\n\n2\n00:01:05,500 --> 00:01:07,900\nMiddle"
        );
        assert_eq!(chapters_to_youtube(&list), "0:01 Start\n1:05 Middle");
        assert_eq!(
            chapters_to_youtube(&[ch(3661.0, "Outro"), ch(90.0, "Demo")]),
            "1:30 Demo\n1:01:01 Outro"
        );
    }
}
