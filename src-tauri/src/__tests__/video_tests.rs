use super::*;
use std::fs;

fn sample_info() -> VideoInfo {
    VideoInfo {
        width: 1920,
        height: 1080,
        fps: 30.0,
        codec: "h264".into(),
        duration_secs: 60.0,
        bitrate_bps: 8_000_000,
        size_bytes: 60_000_000,
        has_audio: true,
    }
}

fn opts(preset: &str, resolution: &str, format: &str) -> OptimizeOptions {
    OptimizeOptions {
        input_path: "/tmp/in.mp4".to_string(),
        preset: preset.to_string(),
        resolution: resolution.to_string(),
        format: format.to_string(),
        trim_start: None,
        trim_end: None,
        keep_ranges: vec![],
        crop_x: None,
        crop_y: None,
        crop_w: None,
        crop_h: None,
        speed: 1.0,
        output_name: None,
        add_to_library: true,
        replace_original: false,
        srt_path: None,
        subtitle_cards: vec![],
        denoise: false,
        denoise_audio: false,
        normalize_audio: false,
        remove_audio: false,
        use_hevc: false,
        flip_h: false,
        flip_v: false,
        rotate: 0,
        fade_in_secs: 0.0,
        fade_out_secs: 0.0,
        volume: 1.0,
        reverse: false,
        brightness: 0.0,
        contrast: 1.0,
        saturation: 1.0,
    }
}

#[test]
fn frame_rate_parsing() {
    assert!((parse_frame_rate("30000/1001") - 29.97).abs() < 0.01);
    assert_eq!(parse_frame_rate("25"), 25.0);
    assert_eq!(parse_frame_rate("0/0"), 0.0);
    assert_eq!(parse_frame_rate("garbage"), 0.0);
}

#[test]
fn preset_values_map_correctly() {
    assert_eq!(preset_values("small").x264_crf, "30");
    assert_eq!(preset_values("high").x264_crf, "20");
    assert_eq!(preset_values("medium").x264_crf, "25");
    assert_eq!(preset_values("bogus").x264_crf, "25");
}

#[test]
fn resolution_and_format_helpers() {
    assert_eq!(resolution_height("480p"), Some(480));
    assert_eq!(resolution_height("720p"), Some(720));
    assert_eq!(resolution_height("1080p"), Some(1080));
    assert_eq!(resolution_height("original"), None);

    assert_eq!(ext_for_format("mp4"), "mp4");
    assert_eq!(ext_for_format("webm"), "webm");
    assert_eq!(ext_for_format("gif"), "gif");
    assert_eq!(ext_for_format("mov"), "mov");
    assert_eq!(ext_for_format("m4v"), "m4v");
    assert_eq!(ext_for_format("mkv"), "mkv");
    assert_eq!(ext_for_format("avi"), "avi");
    assert_eq!(ext_for_format("mpeg"), "mpg");
    assert_eq!(ext_for_format("mpg"), "mpg");
    assert_eq!(ext_for_format("ts"), "ts");
    assert_eq!(ext_for_format("flv"), "flv");
    assert_eq!(ext_for_format("3gp"), "3gp");
    assert_eq!(ext_for_format("ogv"), "ogv");
    assert_eq!(ext_for_format("whatever"), "mp4");
    assert!(is_mp4_family("mp4"));
    assert!(is_mp4_family("mov"));
    assert!(is_mp4_family("m4v"));
    assert!(!is_mp4_family("mkv"));
    assert!(!is_mp4_family("avi"));
    assert!(!is_mp4_family("webm"));
    assert!(!is_mp4_family("mpeg"));
}

#[test]
fn trim_duration_logic() {
    let mut o = opts("medium", "720p", "mp4");
    assert_eq!(trim_duration(&o), None);
    o.trim_start = Some(2.0);
    o.trim_end = Some(5.0);
    assert_eq!(trim_duration(&o), Some(3.0));
    o.trim_start = None;
    o.trim_end = Some(4.0);
    assert_eq!(trim_duration(&o), Some(4.0));
    o.trim_start = Some(5.0);
    o.trim_end = Some(1.0);
    assert_eq!(trim_duration(&o), None);
}

#[test]
fn can_stream_copy_when_trim_only_h264() {
    let info = sample_info();
    let mut o = opts("medium", "original", "mp4");
    o.trim_start = Some(1.0);
    o.trim_end = Some(10.0);
    assert!(can_stream_copy(&o, &info));
    o.resolution = "720p".into();
    assert!(!can_stream_copy(&o, &info));
    let mut mov = opts("medium", "original", "mov");
    mov.trim_start = Some(1.0);
    mov.trim_end = Some(10.0);
    assert!(can_stream_copy(&mov, &info));
    assert!(!can_stream_copy(&opts("medium", "original", "mkv"), &info));
}

#[test]
fn stream_copy_args_use_codec_copy() {
    let info = sample_info();
    let o = opts("medium", "original", "mp4");
    let args = build_args(&o, "/tmp/in.mp4", "/tmp/out.mp4", &info, false, false, false);
    assert!(args.windows(2).any(|w| w == ["-c", "copy"]));
    assert!(args.windows(2).any(|w| w == ["-movflags", "+faststart"]));
}

#[test]
fn build_args_mov_uses_faststart() {
    let o = opts("medium", "720p", "mov");
    let info = sample_info();
    let args = build_args(&o, "/tmp/in.mp4", "/tmp/out.mov", &info, false, false, false);
    assert!(args.windows(2).any(|w| w == ["-c:v", "libx264"]));
    assert!(
        args.windows(2).any(|w| w == ["-c:a", "aac"])
            || args.windows(2).any(|w| w == ["-c:a", "copy"])
    );
    assert!(args.windows(2).any(|w| w == ["-movflags", "+faststart"]));
}

#[test]
fn build_args_mkv_no_faststart() {
    let o = opts("medium", "720p", "mkv");
    let info = sample_info();
    let args = build_args(&o, "/tmp/in.mp4", "/tmp/out.mkv", &info, false, false, false);
    assert!(args.windows(2).any(|w| w == ["-c:v", "libx264"]));
    assert!(args.windows(2).any(|w| w == ["-c:a", "aac"]));
    assert!(!args.windows(2).any(|w| w == ["-movflags", "+faststart"]));
}

#[test]
fn build_args_avi_uses_mp3_audio() {
    let o = opts("medium", "720p", "avi");
    let info = sample_info();
    let args = build_args(&o, "/tmp/in.mp4", "/tmp/out.avi", &info, false, false, false);
    assert!(args.windows(2).any(|w| w == ["-c:v", "libx264"]));
    assert!(args.windows(2).any(|w| w == ["-c:a", "libmp3lame"]));
    assert!(!args.windows(2).any(|w| w == ["-movflags", "+faststart"]));
}

#[test]
fn build_args_mpeg_uses_mpeg2() {
    let o = opts("medium", "720p", "mpeg");
    let info = sample_info();
    let args = build_args(&o, "/tmp/in.mp4", "/tmp/out.mpg", &info, false, false, false);
    assert!(args.windows(2).any(|w| w == ["-c:v", "mpeg2video"]));
    assert!(args.windows(2).any(|w| w == ["-c:a", "mp2"]));
}

#[test]
fn build_args_ts_uses_mpegts() {
    let o = opts("medium", "720p", "ts");
    let info = sample_info();
    let args = build_args(&o, "/tmp/in.mp4", "/tmp/out.ts", &info, false, false, false);
    assert!(args.windows(2).any(|w| w == ["-c:v", "libx264"]));
    assert!(args.windows(2).any(|w| w == ["-f", "mpegts"]));
}

#[test]
fn build_args_ogv_uses_theora() {
    let o = opts("medium", "720p", "ogv");
    let info = sample_info();
    let args = build_args(&o, "/tmp/in.mp4", "/tmp/out.ogv", &info, false, false, false);
    assert!(args.windows(2).any(|w| w == ["-c:v", "libtheora"]));
    assert!(args.windows(2).any(|w| w == ["-c:a", "libvorbis"]));
}

#[test]
fn build_args_3gp_baseline() {
    let o = opts("small", "480p", "3gp");
    let info = sample_info();
    let args = build_args(&o, "/tmp/in.mp4", "/tmp/out.3gp", &info, false, false, false);
    assert!(args.windows(2).any(|w| w == ["-c:v", "libx264"]));
    assert!(args.windows(2).any(|w| w == ["-f", "3gp"]));
    assert!(args.windows(2).any(|w| w == ["-profile:v", "baseline"]));
}

#[test]
fn progress_seconds_parsing() {
    assert_eq!(parse_progress_seconds("out_time_us=1500000"), Some(1.5));
    assert_eq!(parse_progress_seconds("out_time_ms=2000000"), Some(2.0));
    assert_eq!(parse_progress_seconds("out_time=00:00:02.500000"), Some(2.5));
    assert_eq!(parse_progress_seconds("out_time=01:02:03.000000"), Some(3723.0));
    assert_eq!(parse_progress_seconds("progress=continue"), None);
    assert_eq!(parse_progress_seconds("frame=42"), None);
}

#[test]
fn build_args_mp4_with_scale_and_progress() {
    let o = opts("medium", "720p", "mp4");
    let info = sample_info();
    let args = build_args(&o, "/tmp/in.mp4", "/tmp/out.mp4", &info, false, false, false);

    assert!(args.windows(2).any(|w| w == ["-c:v", "libx264"]));
    assert!(args.iter().any(|a| a.contains("scale=-2:720")));
    assert!(args.iter().any(|a| a.contains("fast_bilinear")));
    assert!(args.windows(2).any(|w| w == ["-progress", "pipe:1"]));
    assert_eq!(args.last().unwrap(), "/tmp/out.mp4");
}

#[test]
fn build_args_videotoolbox_when_hw_enabled() {
    let o = opts("medium", "720p", "mp4");
    let info = sample_info();
    let args = build_args(&o, "/tmp/in.mp4", "/tmp/out.mp4", &info, true, false, false);
    assert!(args.windows(2).any(|w| w == ["-c:v", "h264_videotoolbox"]));
    assert!(args.windows(2).any(|w| w == ["-q:v", "58"]));
}

#[test]
fn build_args_hevc_uses_videotoolbox_when_available() {
    let mut o = opts("medium", "720p", "mp4");
    o.use_hevc = true;
    let info = sample_info();
    let args = build_args(&o, "/tmp/in.mp4", "/tmp/out.mp4", &info, true, true, false);
    assert!(args.windows(2).any(|w| w == ["-c:v", "hevc_videotoolbox"]));
}

#[test]
fn build_args_denoise_and_normalize() {
    let mut o = opts("medium", "720p", "mp4");
    o.denoise = true;
    o.normalize_audio = true;
    let info = sample_info();
    let args = build_args(&o, "/tmp/in.mp4", "/tmp/out.mp4", &info, false, false, false);
    assert!(args.iter().any(|a| a.contains("hqdn3d")));
    assert!(args.iter().any(|a| a.contains("dynaudnorm")));
}

#[test]
fn build_args_denoise_audio() {
    let mut o = opts("medium", "720p", "mp4");
    o.denoise_audio = true;
    let info = sample_info();
    let args = build_args(&o, "/tmp/in.mp4", "/tmp/out.mp4", &info, false, false, false);
    assert!(args.iter().any(|a| a.contains("afftdn")));
    assert!(args.iter().any(|a| a.contains("highpass")));
    assert!(args.windows(2).any(|w| w == ["-c:a", "aac"]));
}

#[test]
fn stream_copy_blocked_by_denoise_audio() {
    let mut o = opts("medium", "original", "mp4");
    o.trim_start = Some(1.0);
    o.trim_end = Some(5.0);
    let info = sample_info();
    assert!(can_stream_copy(&o, &info));
    o.denoise_audio = true;
    assert!(!can_stream_copy(&o, &info));
}

#[test]
fn parse_silencedetect_and_invert() {
    let log = r#"
[silencedetect @ 0x1] silence_start: 1.2
[silencedetect @ 0x1] silence_end: 3.5 | silence_duration: 2.3
[silencedetect @ 0x1] silence_start: 8.0
[silencedetect @ 0x1] silence_end: 9.0 | silence_duration: 1.0
"#;
    let silences = parse_silencedetect(log);
    assert_eq!(silences.len(), 2);
    assert!((silences[0].start - 1.2).abs() < 0.01);
    assert!((silences[0].end - 3.5).abs() < 0.01);
    let speech = invert_ranges(&silences, 10.0);
    assert_eq!(speech.len(), 3);
    assert!((speech[0].start - 0.0).abs() < 0.01);
    assert!((speech[0].end - 1.2).abs() < 0.01);
    assert!((speech[2].end - 10.0).abs() < 0.01);
}

#[test]
fn bucket_peaks_normalizes() {
    let samples = [0.0f32, 0.5, -1.0, 0.25, 0.0, 0.1];
    let peaks = bucket_peaks(&samples, 3);
    assert_eq!(peaks.len(), 3);
    assert!((peaks.iter().cloned().fold(0.0f32, f32::max) - 1.0).abs() < 0.01);
}

#[test]
fn build_args_copies_audio_when_unchanged() {
    let o = opts("medium", "720p", "mp4");
    let info = sample_info();
    let args = build_args(&o, "/tmp/in.mp4", "/tmp/out.mp4", &info, false, false, false);
    assert!(args.windows(2).any(|w| w == ["-c:a", "copy"]));
}

#[test]
fn build_args_reencodes_audio_when_normalized() {
    let mut o = opts("medium", "720p", "mp4");
    o.normalize_audio = true;
    let info = sample_info();
    let args = build_args(&o, "/tmp/in.mp4", "/tmp/out.mp4", &info, false, false, false);
    assert!(args.windows(2).any(|w| w == ["-c:a", "aac"]));
}

#[test]
fn build_args_no_audio_uses_an() {
    let mut o = opts("small", "original", "mp4");
    o.remove_audio = true;
    let mut info = sample_info();
    info.has_audio = true;
    let args = build_args(&o, "/tmp/in.mp4", "/tmp/out.mp4", &info, false, false, false);
    assert!(args.iter().any(|a| a == "-an"));
}

#[test]
fn preset_values_favour_speed() {
    assert_eq!(preset_values("small").x264_preset, "ultrafast");
    assert_eq!(preset_values("medium").x264_preset, "veryfast");
    assert_eq!(preset_values("high").x264_preset, "faster");
}

#[test]
fn build_args_speed_applies_setpts_and_atempo() {
    let mut o = opts("medium", "720p", "mp4");
    o.speed = 2.0;
    let info = sample_info();
    let args = build_args(&o, "/tmp/in.mp4", "/tmp/out.mp4", &info, false, false, false);
    assert!(args.iter().any(|a| a.contains("setpts=PTS/2")));
    assert!(args.iter().any(|a| a.contains("atempo=2.0000")));
}

#[test]
fn build_args_reverse_and_color_and_slowmo() {
    let mut o = opts("medium", "720p", "mp4");
    o.reverse = true;
    o.brightness = 0.1;
    o.contrast = 1.2;
    o.saturation = 0.8;
    o.speed = 0.5;
    o.fade_in_secs = 0.4;
    let info = sample_info();
    let args = build_args(&o, "/tmp/in.mp4", "/tmp/out.mp4", &info, false, false, false);
    let joined = args.join(" ");
    assert!(joined.contains("reverse"));
    assert!(joined.contains("areverse"));
    assert!(joined.contains("eq=brightness=0.100:contrast=1.200:saturation=0.800"));
    assert!(joined.contains("setpts=PTS/0.5"));
    assert!(joined.contains("atempo=0.5000"));
    assert!(joined.contains("afade=t=in"));
}

#[test]
fn build_args_gif_has_fps_and_no_audio() {
    let o = opts("medium", "480p", "gif");
    let info = sample_info();
    let args = build_args(&o, "/tmp/in.mp4", "/tmp/out.gif", &info, false, false, false);
    assert!(args.iter().any(|a| a.contains("fps=12")));
    assert!(args.iter().any(|a| a == "-an"));
}

#[test]
fn analyze_video_suggests_compression_for_heavy_clips() {
    let info = sample_info();
    let analysis = analyze_video_info(&info);
    assert!(analysis.has_room_to_compress);
    assert_eq!(analysis.suggested_preset, "medium");
}

#[test]
fn export_estimate_marks_stream_copy() {
    let info = sample_info();
    let o = opts("medium", "original", "mp4");
    let est = compute_export_estimate(&info, &o);
    assert!(est.stream_copy);
}

#[test]
fn build_output_path_avoids_clobbering() {
    let dir = std::env::temp_dir().join(format!("bloom-vid-{}", uuid::Uuid::new_v4()));
    fs::create_dir_all(&dir).unwrap();
    let input = dir.join("clip.mp4");
    fs::write(&input, b"x").unwrap();

    let o = opts("medium", "720p", "mp4");
    let first = build_output_path(&o, &input);
    assert_eq!(first.file_name().unwrap().to_str().unwrap(), "clip-720p-medium.mp4");

    fs::write(&first, b"x").unwrap();
    let second = build_output_path(&o, &input);
    assert_eq!(second.file_name().unwrap().to_str().unwrap(), "clip-720p-medium-2.mp4");

    fs::remove_dir_all(&dir).ok();
}

#[test]
fn tail_lines_keeps_last_non_empty_lines() {
    let text = "line1\n\nline2\nline3\nline4";
    assert_eq!(tail_lines(text, 2), "line3\nline4");
}

#[test]
fn shell_path_prefix_includes_homebrew_on_macos() {
    let prefix = shell_path_prefix();
    #[cfg(target_os = "macos")]
    {
        assert!(prefix.contains("/opt/homebrew/bin"));
        assert!(prefix.contains("/usr/local/bin"));
    }
}

#[test]
fn ffprobe_prefers_sibling_next_to_ffmpeg() {
    use std::os::unix::fs::PermissionsExt;

    let dir = std::env::temp_dir().join(format!("bloom-ffprobe-{}", uuid::Uuid::new_v4()));
    fs::create_dir_all(&dir).unwrap();

    let ffmpeg = dir.join("ffmpeg");
    let ffprobe = dir.join("ffprobe");
    fs::write(&ffmpeg, b"#!/bin/sh\necho ffmpeg\n").unwrap();
    fs::write(&ffprobe, b"#!/bin/sh\necho ffprobe\n").unwrap();
    for path in [&ffmpeg, &ffprobe] {
        let mut perms = fs::metadata(path).unwrap().permissions();
        perms.set_mode(0o755);
        fs::set_permissions(path, perms).unwrap();
    }

    let found = find_ffprobe(Some(&ffmpeg));
    assert_eq!(found.as_deref(), Some(ffprobe.as_path()));

    fs::remove_dir_all(&dir).ok();
}

#[test]
fn parse_srt_reads_basic_file() {
    let dir = std::env::temp_dir().join(format!("bloom-srt-{}", uuid::Uuid::new_v4()));
    fs::create_dir_all(&dir).unwrap();
    let path = dir.join("test.srt");
    fs::write(
        &path,
        "1\n00:00:01,000 --> 00:00:03,000\nAhoj svet\n\n",
    )
    .unwrap();
    let cards = parse_srt(path.to_str().unwrap()).unwrap();
    assert_eq!(cards.len(), 1);
    assert_eq!(cards[0].text, "Ahoj svet");
    fs::remove_dir_all(&dir).ok();
}

#[test]
fn find_fourcc_locates_atoms() {
    let buf = b"....ftypisom....moov....mdat....";
    assert_eq!(find_fourcc(buf, b"moov"), Some(16));
    assert_eq!(find_fourcc(buf, b"mdat"), Some(24));
    assert!(find_fourcc(buf, b"free").is_none());
}

#[test]
fn mp4_faststart_detection_from_header() {
    let dir = std::env::temp_dir().join(format!("bloom-moov-{}", uuid::Uuid::new_v4()));
    fs::create_dir_all(&dir).unwrap();

    let fast = dir.join("fast.mp4");
    let mut head = vec![0u8; 64];
    head.extend_from_slice(b"moov");
    head.extend_from_slice(&[0u8; 32]);
    head.extend_from_slice(b"mdat");
    fs::write(&fast, &head).unwrap();
    assert!(mp4_moov_is_faststarted(&fast));

    let slow = dir.join("slow.mp4");
    let mut tail = vec![0u8; 64];
    tail.extend_from_slice(b"mdat");
    tail.extend_from_slice(&[0u8; 32]);
    tail.extend_from_slice(b"moov");
    fs::write(&slow, &tail).unwrap();
    assert!(!mp4_moov_is_faststarted(&slow));

    fs::remove_dir_all(&dir).ok();
}

#[test]
fn parse_clicks_skips_bad_lines() {
    let raw = "{\"t\":1.5,\"x\":100,\"y\":200}\nnot json\n{\"t\":-1,\"x\":1,\"y\":1}\n{\"t\":2,\"x\":3.5,\"y\":4}\n";
    let clicks = parse_clicks_jsonl(raw);
    assert_eq!(clicks.len(), 2);
    assert!((clicks[0].t - 1.5).abs() < f64::EPSILON);
}

#[test]
fn spotlight_filter_maps_coords_and_flashes_for_300ms() {
    let clicks = vec![
        ClickEvent { t: 1.0, x: 960.0, y: 540.0 },
        ClickEvent { t: 2.0, x: 99999.0, y: 0.0 }, // outside capture
    ];
    let bounds = CaptureBounds { x: 0.0, y: 0.0, width: 1920.0, height: 1080.0 };
    let vf = build_spotlight_filter(&clicks, 1920, 1080, bounds).unwrap();
    assert!(vf.contains("between(t,1.000,1.300)"));
    assert!(!vf.contains("2.000"));
    assert!(vf.contains("drawbox=x=926:y=506"));
    assert!(build_spotlight_filter(&[], 1920, 1080, bounds).is_none());
}

#[test]
fn spotlight_filter_scales_retina_bounds() {
    // 2x capture: video is 3840 wide, logical display is 1920.
    let clicks = vec![ClickEvent { t: 0.5, x: 960.0, y: 540.0 }];
    let bounds = CaptureBounds { x: 0.0, y: 0.0, width: 1920.0, height: 1080.0 };
    let vf = build_spotlight_filter(&clicks, 3840, 2160, bounds).unwrap();
    assert!(vf.contains("x=1852")); // 1920 - 68
}

#[test]
fn concat_list_escapes_single_quotes() {
    assert_eq!(concat_list_line("/a/b.mp4"), "file '/a/b.mp4'\n");
    assert_eq!(concat_list_line("/a/it's.mp4"), "file '/a/it'\\''s.mp4'\n");
}

#[test]
fn companion_paths_sit_next_to_video() {
    let v = companion_paths(Path::new("/lib/x/clip.mp4"));
    assert!(v.contains(&PathBuf::from("/lib/x/clip.thumb.jpg")));
    assert!(v.contains(&PathBuf::from("/lib/x/clip.clicks.jsonl")));
}

#[test]
fn ebur128_summary_parses_integrated_and_peak() {
    let sample = "\
[Parsed_ebur128_0 @ 0x0] t: 1.0 TARGET:-23 LUFS
[Parsed_ebur128_0 @ 0x0] Summary:

  Integrated loudness:
    I:         -18.4 LUFS
    Threshold: -28.6 LUFS

  Loudness range:
    LRA:         6.1 LU
    Threshold: -38.2 LUFS

  True peak:
    Peak:       -1.2 dBFS
";
    let report = parse_ebur128(sample);
    assert_eq!(report.integrated_lufs, Some(-18.4));
    assert_eq!(report.loudness_range_lu, Some(6.1));
    assert_eq!(report.true_peak_db, Some(-1.2));
}
