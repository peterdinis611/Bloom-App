import type { PipPosition, PipSize } from "@/lib/capture"
import type { RecordingQuality } from "@/lib/videoOptions"

// ── App state ──────────────────────────────────────────────────────────────
export type RecordingStatus = "idle" | "preparing" | "region" | "countdown" | "recording" | "paused" | "processing" | "done"

export type RecordingSource = "screen" | "camera" | "both"

export interface ScreenTarget {
  id: string
  label: string
  type: "screen" | "window"
  index?: number
  appName?: string
}

export interface RecordingSettings {
  source: RecordingSource
  screenTarget: ScreenTarget
  microphone: boolean
  systemAudio: boolean
  quality: RecordingQuality
  countdown: 0 | 3 | 5
  /** Selected camera deviceId (empty = system default). */
  cameraDeviceId: string
  /** Selected microphone deviceId (empty = system default). */
  micDeviceId: string
  /** Highlight cursor with spotlight overlay during recording. */
  cursorHighlight: boolean
  /** Blur camera background in PiP / camera-only mode. */
  cameraBlur: boolean
  pipSize: PipSize
  pipPosition: PipPosition
}

// ── Backend API types (mirror Rust structs) ────────────────────────────────

/** Passed to open_session – mirrors SessionMeta in Rust */
export interface SessionMeta {
  source: string
  quality: string
  has_microphone: boolean
  has_system_audio: boolean
  target_label: string
}

/** Mirrors RecordingMeta in Rust */
export interface RecordingMeta {
  id: string
  title: string
  filename: string
  created_at: string        // ISO-8601 UTC
  duration_secs: number
  file_size_bytes: number
  source: string
  quality: string
  has_microphone: boolean
  has_system_audio: boolean
  target_label: string
  starred?: boolean
  tags?: string[]
  folder?: string
  /** Free-form user notes */
  notes?: string
  /** Named chapter markers (seconds). */
  chapters?: { id: string; time: number; title: string }[]
}

/** Mirrors RecordingEntry in Rust */
export interface RecordingEntry {
  meta: RecordingMeta
  path: string
  meta_path: string
}

/** Mirrors LibraryStats in Rust */
export interface LibraryStats {
  total_recordings: number
  total_size_bytes: number
  total_duration_secs: number
  oldest_created_at: string | null
  newest_created_at: string | null
}

/** Mirrors DiskInfo in Rust */
export interface DiskInfo {
  available_bytes: number
  total_bytes: number
  used_bytes: number
  bloom_dir_size_bytes: number
}

export interface LibraryDirectoryInfo {
  path: string
  is_custom: boolean
  default_path: string
  /** Files moved by the last set_library_directory(.., migrate = true). */
  migrated_files?: number
}

/** Mirrors BackupDirectoryInfo in Rust. */
export interface BackupDirectoryInfo {
  path: string
  is_custom: boolean
  default_path: string
}

/** Mirrors BackupResult in Rust. */
export interface BackupResult {
  path: string
  files: number
  bytes: number
}

/** Mirrors RestoreResult in Rust. */
export interface RestoreResult {
  safety_backup_path: string
  restored_files: number
  restored_bytes: number
}

/** Mirrors ChapterExport in Rust. */
export interface ChapterExport {
  srt_path: string
  youtube_path: string
  youtube_text: string
  count: number
}

/** Mirrors EncodeCapabilities in Rust. */
export interface EncodeCapabilities {
  ffmpeg_available: boolean
  prefer_hardware_encode: boolean
  videotoolbox_h264: boolean
  videotoolbox_hevc: boolean
  nvenc: boolean
}

/** Mirrors LoudnessReport in Rust. */
export interface LoudnessReport {
  integrated_lufs: number | null
  loudness_range_lu: number | null
  true_peak_db: number | null
  has_audio: boolean
}

/** Mirrors BackupEntry in Rust. */
export interface BackupEntry {
  name: string
  path: string
  created_at: string
  size_bytes: number
  file_count: number
}

/** Mirrors CapturePermissions in Rust. */
export interface CapturePermissions {
  screen: boolean
  microphone: boolean
  camera: boolean
}

/** Mirrors CaptureWindow in Rust (snake_case). */
export interface CaptureWindow {
  id: string
  title: string
  app_name: string
  x: number
  y: number
  width: number
  height: number
}

/** Mirrors IncompleteSession in Rust. */
export interface IncompleteSession {
  path: string
  filename: string
  size_bytes: number
}

export interface ClickTrackSummary {
  path: string
  count: number
}

export interface ClickPoint {
  t: number
  x: number
  y: number
}

export interface ClickTrackInfo {
  path: string
  count: number
  clicks: ClickPoint[]
}

export interface ClickSpotlightOptions {
  clicksPath?: string
  outputName?: string
  captureBounds?: { x: number; y: number; width: number; height: number }
}

export interface AutoOptimizeDone {
  id: string
  path: string
  size_bytes: number
  duration_secs: number
}

/** Mirrors MonitorInfo in Rust */
export interface MonitorInfo {
  id: string
  name: string
  width: number
  height: number
  scale_factor: number
  is_primary: boolean
  x: number
  y: number
  physical_width: number
  physical_height: number
}

/** A selectable audio/video input device (camera or microphone). */
export interface MediaInputDevice {
  deviceId: string
  label: string
  kind: "videoinput" | "audioinput"
}

// ── Video optimisation (ffmpeg) ─────────────────────────────────────────────

/** Mirrors FfmpegStatus in Rust. */
export interface FfmpegStatus {
  available: boolean
  ffmpeg_path: string | null
  ffprobe_path: string | null
  version: string | null
  install_hint: string
  can_auto_install: boolean
}

/** Result of an automatic ffmpeg install attempt. */
export interface FfmpegInstallResult {
  success: boolean
  message: string
  status: FfmpegStatus
}

/** Mirrors VideoInfo in Rust. */
export interface VideoInfo {
  width: number
  height: number
  fps: number
  codec: string
  duration_secs: number
  bitrate_bps: number
  size_bytes: number
  has_audio: boolean
}

import type {
  OptimizeFormat,
  OptimizeOptions,
  OptimizePreset,
  OptimizeResolution,
  SubtitleCard,
  TimeRange,
} from "@/types/generated/optimizeOptions"

export type {
  OptimizeFormat,
  OptimizeOptions,
  OptimizePreset,
  OptimizeResolution,
  SubtitleCard,
  TimeRange,
}

/** Mirrors ExtractAudioOptions in Rust. */
export interface ExtractAudioOptions {
  path: string
  format?: "wav" | "mp3"
  denoise_audio?: boolean
  normalize_audio?: boolean
}

/** Waveform peak buckets from get_audio_peaks. */
export interface AudioPeaks {
  duration_secs: number
  peaks: number[]
}

export interface TimeSpan {
  start: number
  end: number
}

/** Silence + speech ranges from detect_silence. */
export interface SilenceReport {
  silences: TimeSpan[]
  speech_ranges: TimeSpan[]
}

/** Mirrors ExportEstimate in Rust. */
export interface ExportEstimate {
  duration_secs: number
  size_bytes: number
  resolution_label: string
  format_label: string
  stream_copy: boolean
}

/** Smart analysis + export suggestions from ffprobe. */
export interface VideoAnalyze {
  info: VideoInfo
  suggested_preset: OptimizePreset
  suggested_resolution: OptimizeResolution
  can_stream_copy_trim: boolean
  bitrate_mbps: number
  bytes_per_sec: number
  has_room_to_compress: boolean
  notes: string[]
}

/** Mirrors OptimizeProgress event payload in Rust. */
export interface OptimizeProgress {
  job_id: string
  percent: number
  done: boolean
  cancelled: boolean
  output_path: string | null
  output_size_bytes: number | null
  error: string | null
}

/** Mirrors ValidationResult in Rust */
export interface ValidationResult {
  id: string
  exists: boolean
  size_bytes: number
  meta_exists: boolean
  is_valid: boolean
  error: string | null
}

export type ShareMode =
  | "macos_sheet"
  | "windows_clipboard"
  | "linux_email"
  | "linux_clipboard"
  | "linux_file_manager"

/** Result of share_recording — mode tells the UI which toast to show. */
export interface ShareResult {
  path: string
  mode: ShareMode
}
