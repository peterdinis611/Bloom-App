import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useDebouncedValue } from "@tanstack/react-pacer"
import { PACER } from "@/lib/pacer"
import {
  Film,
  Play,
  Trash2,
  Pencil,
  FolderOpen,
  X,
  Clock,
  HardDrive,
  RefreshCw,
  Search,
  Monitor,
  Camera,
  Layers,
  Mic,
  Volume2,
  Video,
  CopyPlus,
  ScanSearch,
  Check,
  CircleAlert,
  Sparkles,
  Terminal,
  Copy,
  Star,
  Tag,
  Share2,
  CheckSquare,
  Square,
  Folder,
  Scissors,
  Download,
  FileUp,
  Image,
  ClipboardCopy,
  StickyNote,
  Wrench,
  Combine,
  MousePointerClick,
  Bookmark,
  Archive,
} from "lucide-react"
import { open } from "@tauri-apps/plugin-dialog"
import { getCurrentWindow } from "@tauri-apps/api/window"
import { cn } from "@/lib/utils"
import type { FfmpegStatus, LibraryStats, RecordingEntry, ValidationResult } from "@/types"
import {
  listRecordings,
  getLibraryStats,
  deleteRecording,
  renameRecording,
  updateRecordingMeta,
  batchDeleteRecordings,
  deleteAllRecordings,
  revealInFinder,
  validateRecording,
  importRecording,
  checkFfmpeg,
  installFfmpeg,
  getThumbnail,
  getClickTrack,
  listLibraryFolders,
  fileSrc,
  formatBytes,
  formatDurationSecs,
  copyText,
  copyFile,
  duplicateRecording,
  concatRecordings,
  applyClickSpotlight,
  makeSpeechHighlight,
  measureLoudness,
  openLibraryFolder,
  regenerateThumbnails,
  repairSidecars,
  onLibraryChanged,
  onAutoOptimizeDone,
  createLibraryBackup,
} from "@/hooks/useBloomBackend"
import { useExportQueue } from "@/hooks/useExportQueue"
import { VideoPlayerModal } from "@/components/video/VideoPlayerModal"
import { EditorModal } from "@/components/editor/EditorModal"
import { BatchOptimizeModal } from "@/components/BatchOptimizeModal"
import { ConfirmDeleteAll } from "@/components/library/ConfirmDeleteAll"
import { ShareVideoSheet } from "@/components/library/ShareVideoSheet"
import { PageScrollArea } from "@/components/layout/PageScrollArea"
import { MacPageHeader } from "@/components/mac/MacUIKit"
import { MacSelect } from "@/components/mac/MacSelect"
import { useMessages } from "@/lib/i18n/i18nContext"
import { getMessagesSync } from "@/lib/i18n/messagesSync"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useToast } from "@/hooks/useToast"
import { useSettings } from "@/hooks/useSettings"
import { isBackupReminderDue } from "@/lib/backupReminder"
import { localizeError } from "@/lib/i18n/localizeError"
import {
  entryInFolder,
  loadLibraryFilters,
  saveLibraryFilters,
  type SavedLibraryView,
} from "@/lib/libraryFilters"

// ── Helpers ────────────────────────────────────────────────────────────────
function relativeDate(iso: string): string {
  const sk = getMessagesSync()
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return sk.library.dates.unknown
  const now = Date.now()
  const diffMs = now - d.getTime()
  const day = 24 * 60 * 60 * 1000
  const days = Math.floor(diffMs / day)
  const time = d.toLocaleTimeString("sk-SK", { hour: "numeric", minute: "2-digit" })
  if (days <= 0 && new Date(now).getDate() === d.getDate()) return sk.library.dates.today(time)
  if (days <= 1) return sk.library.dates.yesterday(time)
  if (days < 7) return sk.library.dates.daysAgo(days)
  return d.toLocaleDateString("sk-SK", { month: "short", day: "numeric", year: "numeric" })
}

// ── Empty library hero ───────────────────────────────────────────────────────
function EmptyLibrary({ onStartRecording, ffmpeg, onRecheckFfmpeg, onInstallFfmpeg, checkingFfmpeg, installingFfmpeg }: {
  onStartRecording?: () => void
  ffmpeg: FfmpegStatus | null
  onRecheckFfmpeg: () => void
  onInstallFfmpeg: () => void
  checkingFfmpeg: boolean
  installingFfmpeg: boolean
}) {
  const sk = useMessages()
  const hints = [
    { icon: Monitor, label: sk.library.screenCapture },
    { icon: Camera, label: sk.library.webcam },
    { icon: Sparkles, label: sk.library.optimiseTrim },
  ]

  return (
    <div className="flex h-full flex-col items-center justify-center px-6 py-10 text-center">
      <div className="mb-5 flex size-16 items-center justify-center rounded-[18px] bg-secondary">
        <Film className="size-7 text-primary" strokeWidth={1.75} />
      </div>

      <h2 className="text-[22px] font-semibold tracking-[-0.022em] text-foreground">{sk.library.emptyTitle}</h2>
      <p className="mt-2 max-w-[280px] text-[13px] leading-relaxed text-muted-foreground">
        {sk.library.emptyBody}
      </p>

      <div className="mt-5 flex flex-wrap items-center justify-center gap-1.5">
        {hints.map((h) => (
          <span key={h.label} className="flex items-center gap-1.5 rounded-lg bg-secondary px-2.5 py-1.5 text-[11px] font-medium text-muted-foreground">
            <h.icon className="size-3.5 text-primary" /> {h.label}
          </span>
        ))}
      </div>

      <button
        onClick={onStartRecording}
        className="mac-btn mac-btn-primary mt-8 min-w-[10rem] gap-2 px-5 py-3 text-[14px] font-semibold"
      >
        <Video className="size-4" />
        {sk.library.startFirst}
      </button>

      {/* ffmpeg status – compact, not a big warning banner */}
      {ffmpeg && (
        <div className="mt-8 w-full max-w-sm">
          {ffmpeg.available ? (
            <div className="flex items-center justify-center gap-2 rounded-xl border tone-soft-success px-3 py-2 text-[11px] font-semibold">
              <Check className="size-3.5" />
              {sk.library.ffmpeg.ready}
            </div>
          ) : (
            <div className="rounded-xl border border-border/60 bg-[var(--surface)] px-3.5 py-3 text-left">
              <p className="text-[11px] font-bold text-muted-foreground">{sk.library.ffmpeg.optionalTitle}</p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground/70">
                {sk.library.ffmpeg.optionalBody}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <code className="min-w-0 flex-1 truncate rounded-md bg-black/40 px-2 py-1 font-mono text-[10px] text-foreground/70">
                  {ffmpeg.install_hint.split(/:\s+/).pop()}
                </code>
                {ffmpeg.can_auto_install && (
                  <button
                    type="button"
                    onClick={() => void onInstallFfmpeg()}
                    disabled={installingFfmpeg || checkingFfmpeg}
                    className="flex shrink-0 items-center gap-1 rounded-md border border-primary/40 bg-primary/15 px-2 py-1 text-[10px] font-semibold text-primary transition-colors hover:bg-primary/25 disabled:opacity-40"
                  >
                    <Download className={cn("size-3", installingFfmpeg && "animate-pulse")} />
                    {installingFfmpeg ? sk.library.ffmpeg.installing : sk.library.ffmpeg.install}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void onRecheckFfmpeg()}
                  disabled={checkingFfmpeg || installingFfmpeg}
                  className="flex shrink-0 items-center gap-1 rounded-md border border-border/60 px-2 py-1 text-[10px] font-semibold text-muted-foreground transition-colors hover:text-foreground disabled:opacity-40"
                >
                  <RefreshCw className={cn("size-3", checkingFfmpeg && "animate-spin")} />
                  {sk.library.ffmpeg.recheck}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// ── Stat pill ────────────────────────────────────────────────────────────────
function StatPill({ icon: Icon, label, value }: {
  icon: React.FC<{ className?: string }>; label: string; value: string
}) {
  return (
    <div className="bloom-card flex flex-1 items-center gap-2.5 px-3 py-2.5">
      <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/12">
        <Icon className="size-4 text-accent" />
      </div>
      <div className="min-w-0">
        <p className="truncate text-sm font-bold text-foreground tabular-nums">{value}</p>
        <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/60">{label}</p>
      </div>
    </div>
  )
}

// ── Confirm delete dialog ──────────────────────────────────────────────────
function ConfirmDelete({ title, open, onCancel, onConfirm }: {
  title: string; open: boolean; onCancel: () => void; onConfirm: () => void
}) {
  const sk = useMessages()
  return (
    <Dialog open={open} onOpenChange={(v) => !v && onCancel()}>
      <DialogContent className="[&>button]:hidden">
        <DialogHeader>
          <div className="flex size-11 items-center justify-center rounded-xl tone-icon-error">
            <Trash2 className="size-5" />
          </div>
          <DialogTitle className="mt-3">{sk.library.deleteOneTitle}</DialogTitle>
          <DialogDescription>
            {sk.library.deleteOneBody(title)}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="mt-2">
          <Button variant="outline" className="flex-1" onClick={onCancel}>{sk.library.cancel}</Button>
          <Button variant="destructive" className="flex-1" onClick={onConfirm}>{sk.library.delete}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ── Recording card ─────────────────────────────────────────────────────────
function RecordingCard({ entry, onPlay, onDelete, onReveal, onRename, onValidate, onEdit, onToggleStar, onShare, onCopyPath, onCopyFile, onDuplicate, onGif, onSpotlight, onHighlight, onLoudness, clickCount, validation, busy, ffmpegReady, batchMode, selected, onSelect, tagValue, onTagChange, onTagCommit, onFolderChange, onNotesChange, showMetaInputs }: {
  entry: RecordingEntry
  onPlay: () => void
  onDelete: () => void
  onReveal: () => void
  onRename: (title: string) => void
  onValidate: () => void
  onEdit: () => void
  onToggleStar: () => void
  onShare: () => void
  onCopyPath: () => void
  onCopyFile: () => void
  onDuplicate: () => void
  onGif: () => void
  onSpotlight?: () => void
  onHighlight?: () => void
  onLoudness?: () => void
  /** Recorded clicks for this recording (0 / undefined = none). */
  clickCount?: number
  validation?: ValidationResult
  busy: boolean
  ffmpegReady: boolean
  batchMode?: boolean
  selected?: boolean
  onSelect?: () => void
  tagValue?: string
  onTagChange?: (value: string) => void
  onTagCommit?: () => void
  onFolderChange?: (folder: string) => void
  onNotesChange?: (notes: string) => void
  showMetaInputs?: boolean
}) {
  const sk = useMessages()
  const sourceMeta: Record<string, { icon: React.FC<{ className?: string }>; label: string; tint: string }> = {
    screen: { icon: Monitor, label: sk.library.sources.screen, tint: "text-accent bg-primary/12" },
    camera: { icon: Camera, label: sk.library.sources.camera, tint: "tone-fg-success bg-[var(--status-success-bg)]" },
    both: { icon: Layers, label: sk.library.sources.both, tint: "tone-fg-info bg-[var(--status-info-bg)]" },
    import: { icon: FileUp, label: sk.library.sources.import, tint: "tone-fg-info bg-[var(--status-info-bg)]" },
  }
  const meta = entry.meta
  const starred = meta.starred ?? false
  const tags = meta.tags ?? []
  const folder = meta.folder ?? ""
  const notes = meta.notes ?? ""
  const src = sourceMeta[meta.source] ?? sourceMeta.screen
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(meta.title)
  const [thumb, setThumb] = useState<string | null>(null)
  const [notesOpen, setNotesOpen] = useState(Boolean(notes.trim()))
  const [notesDraft, setNotesDraft] = useState(notes)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => { if (editing) inputRef.current?.select() }, [editing])

  useEffect(() => {
    setNotesDraft(notes)
    if (notes.trim()) setNotesOpen(true)
  }, [notes, meta.id])

  // Lazily fetch a thumbnail (backend only regenerates if missing).
  useEffect(() => {
    let alive = true
    if (ffmpegReady) {
      getThumbnail(meta.id)
        .then((p) => { if (alive) setThumb(fileSrc(p)) })
        .catch(() => {})
    }
    return () => { alive = false }
  }, [ffmpegReady, meta.id])

  const commit = () => {
    const next = draft.trim()
    setEditing(false)
    if (next && next !== meta.title) onRename(next)
    else setDraft(meta.title)
  }

  const commitNotes = () => {
    if (notesDraft !== notes) onNotesChange?.(notesDraft)
  }

  return (
    <div className={cn(
      "bloom-card group flex flex-col gap-3 p-3",
      selected && "bloom-card-active",
    )}>
      <div className="flex items-start gap-3">
        {batchMode && (
          <button
            onClick={onSelect}
            className="mt-1 shrink-0 text-muted-foreground hover:text-primary active:scale-95"
          >
            {selected ? <CheckSquare className="size-5 text-primary" /> : <Square className="size-5" />}
          </button>
        )}
        {/* Thumbnail */}
        <button
          onClick={onPlay}
          className="relative flex aspect-video w-28 shrink-0 items-center justify-center overflow-hidden rounded-[10px] bg-secondary"
        >
          {thumb ? (
            <img src={thumb} alt="" className="absolute inset-0 h-full w-full object-cover" />
          ) : (
            <src.icon className={cn("size-6 opacity-40", src.tint.split(" ")[0])} />
          )}
          <div className="absolute inset-0 flex items-center justify-center bg-black/0 transition-colors group-hover:bg-black/25">
            <div className="flex size-8 scale-95 items-center justify-center rounded-full bg-white/92 opacity-0 transition-[opacity,transform] duration-150 group-hover:scale-100 group-hover:opacity-100">
              <Play className="size-3.5 translate-x-0.5 fill-black text-black" />
            </div>
          </div>
          <span className="absolute bottom-1 right-1 rounded-md bg-black/65 px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-white">
            {formatDurationSecs(meta.duration_secs)}
          </span>
        </button>

        {/* Info */}
        <div className="min-w-0 flex-1">
          {editing ? (
            <input
              ref={inputRef}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onBlur={commit}
              onKeyDown={(e) => {
                if (e.key === "Enter") commit()
                if (e.key === "Escape") { setDraft(meta.title); setEditing(false) }
              }}
              className="w-full rounded-md border border-primary/40 bg-black/40 px-2 py-1 text-sm font-semibold text-foreground outline-none ring-1 ring-primary/20"
            />
          ) : (
            <div className="flex items-center gap-1.5">
              <button onClick={() => setEditing(true)} className="flex min-w-0 flex-1 items-center gap-1.5 text-left" title={sk.library.renameHint}>
                <span className="truncate text-sm font-bold text-foreground">{meta.title}</span>
                <Pencil className="size-3 shrink-0 text-muted-foreground/0 transition-colors group-hover:text-muted-foreground/60" />
              </button>
              <button
                type="button"
                onClick={onToggleStar}
                className="shrink-0 rounded-md p-1 hover:bg-secondary"
                title={starred ? sk.library.unstar : sk.library.star}
              >
                <Star className={cn("size-3.5", starred ? "fill-[var(--status-warning-fg)] tone-fg-warning" : "text-muted-foreground/40 hover:tone-fg-warning")} />
              </button>
            </div>
          )}

          <p className="mt-0.5 text-[11px] text-muted-foreground">{relativeDate(meta.created_at)}</p>

          {(folder || tags.length > 0 || notes.trim()) && (
            <div className="mt-1.5 flex flex-wrap items-center gap-1">
              {folder && (
                <span className="flex items-center gap-0.5 rounded-md bg-secondary px-1.5 py-0.5 text-[10px] font-bold text-muted-foreground">
                  <Folder className="size-2.5" /> {folder}
                </span>
              )}
              {tags.map((t) => (
                <span key={t} className="flex items-center gap-0.5 rounded-md bg-primary/10 px-1.5 py-0.5 text-[10px] font-bold text-primary">
                  <Tag className="size-2.5" /> {t}
                </span>
              ))}
              {notes.trim() && (
                <span className="flex items-center gap-0.5 rounded-md bg-accent/12 px-1.5 py-0.5 text-[10px] font-bold text-accent">
                  <StickyNote className="size-2.5" /> {sk.library.notes}
                </span>
              )}
            </div>
          )}

          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <span className={cn("flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-bold", src.tint)}>
              <src.icon className="size-3" /> {src.label}
            </span>
            <span className="rounded-md bg-secondary px-1.5 py-0.5 text-[10px] font-bold text-muted-foreground">{meta.quality}</span>
            <span className="rounded-md bg-secondary px-1.5 py-0.5 text-[10px] font-bold text-muted-foreground">{formatBytes(meta.file_size_bytes)}</span>
            {(clickCount ?? 0) > 0 && (
              <span
                title={sk.ux.clicks.badgeTitle(clickCount ?? 0)}
                className="flex items-center gap-1 rounded-md bg-accent/12 px-1.5 py-0.5 text-[10px] font-bold text-accent"
              >
                <MousePointerClick className="size-3" /> {sk.ux.clicks.badge}
              </span>
            )}
            {meta.has_microphone && <Mic className="size-3 text-muted-foreground/60" />}
            {meta.has_system_audio && <Volume2 className="size-3 text-muted-foreground/60" />}
          </div>

          {validation && (
            <div className={cn(
              "mt-2 flex items-center gap-1.5 rounded-md px-2 py-1 text-[10px] font-semibold",
              validation.is_valid ? "tone-soft-success" : "tone-soft-error"
            )}>
              {validation.is_valid ? <Check className="size-3" /> : <CircleAlert className="size-3" />}
              {validation.is_valid ? sk.library.validation.ok : validation.error ?? sk.library.validation.invalid}
            </div>
          )}
        </div>
      </div>

      {/* Actions */}
      <div className="flex flex-col gap-2 border-t border-border/40 pt-2">
        <div className="flex flex-wrap gap-1">
          <ActionBtn icon={Play} label={sk.library.actions.play} onClick={onPlay} primary />
          {ffmpegReady && <ActionBtn icon={Scissors} label={sk.library.actions.edit} onClick={onEdit} accent />}
          {ffmpegReady && <ActionBtn icon={Image} label={sk.library.actions.gif} onClick={onGif} />}
          {ffmpegReady && onSpotlight && (clickCount ?? 0) > 0 && (meta.source === "screen" || meta.source === "both") && (
            <ActionBtn icon={MousePointerClick} label={sk.library.actions.spotlight} onClick={onSpotlight} disabled={busy} />
          )}
          {ffmpegReady && onHighlight && (meta.has_microphone || meta.has_system_audio) && (
            <ActionBtn icon={Scissors} label={sk.library.actions.highlight} onClick={onHighlight} disabled={busy} />
          )}
          {ffmpegReady && onLoudness && (meta.has_microphone || meta.has_system_audio) && (
            <ActionBtn icon={Volume2} label={sk.library.actions.loudness} onClick={onLoudness} disabled={busy} />
          )}
          <ActionBtn icon={ScanSearch} label={sk.library.actions.verify} onClick={onValidate} disabled={busy} />
          <ActionBtn icon={FolderOpen} label={sk.library.actions.reveal} onClick={onReveal} />
          <ActionBtn icon={Share2} label={sk.library.actions.share} onClick={onShare} />
          <ActionBtn icon={Copy} label={sk.library.actions.copyPath} onClick={onCopyPath} />
          <ActionBtn icon={ClipboardCopy} label={sk.library.actions.copyFile} onClick={onCopyFile} />
          <ActionBtn icon={CopyPlus} label={sk.library.actions.duplicate} onClick={onDuplicate} disabled={busy} />
          <ActionBtn
            icon={StickyNote}
            label={sk.library.notes}
            onClick={() => setNotesOpen((o) => !o)}
            accent={Boolean(notes.trim())}
          />
          <ActionBtn icon={Trash2} label={sk.library.delete} onClick={onDelete} danger />
        </div>

        {notesOpen && !batchMode && (
          <div className="rounded-xl border border-border/50 bg-[var(--surface)]/80 p-2.5">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <p className="flex items-center gap-1.5 text-[11px] font-semibold text-foreground">
                <StickyNote className="size-3 text-accent" />
                {sk.library.notes}
              </p>
              <span className="text-[10px] text-muted-foreground">{sk.library.notesHint}</span>
            </div>
            <textarea
              value={notesDraft}
              onChange={(e) => setNotesDraft(e.target.value)}
              onBlur={commitNotes}
              rows={3}
              placeholder={sk.library.notesPlaceholder}
              className="w-full resize-y rounded-lg border border-border/50 bg-background/60 px-3 py-2 text-[12.5px] leading-relaxed text-foreground outline-none placeholder:text-muted-foreground/60 focus:border-primary/40"
            />
          </div>
        )}

        {showMetaInputs && !batchMode && (
          <div className="flex flex-wrap items-center gap-2">
            <input
              value={tagValue ?? ""}
              onChange={(e) => onTagChange?.(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") onTagCommit?.() }}
              placeholder={sk.library.addTag}
              className="min-h-[36px] min-w-[140px] flex-1 rounded-lg border border-border/50 bg-[var(--surface)] px-3 py-2 text-[12px] outline-none focus:border-primary/40"
            />
            <input
              defaultValue={folder}
              onBlur={(e) => onFolderChange?.(e.target.value.trim())}
              placeholder={sk.library.folder}
              className="min-h-[36px] w-32 rounded-lg border border-border/50 bg-[var(--surface)] px-3 py-2 text-[12px] outline-none focus:border-primary/40"
            />
          </div>
        )}
      </div>
    </div>
  )
}

function ActionBtn({ icon: Icon, label, onClick, danger, accent, primary, disabled }: {
  icon: React.FC<{ className?: string }>; label: string; onClick: () => void; danger?: boolean; accent?: boolean; primary?: boolean; disabled?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 py-2 text-[12px] font-medium transition-colors disabled:opacity-40",
        danger
          ? "text-muted-foreground tone-hover-error"
          : primary
            ? "bg-primary/15 text-primary hover:bg-primary/22"
          : accent
            ? "text-primary hover:bg-primary/15 hover:text-primary"
            : "text-muted-foreground hover:bg-secondary hover:text-foreground",
      )}
    >
      <Icon className="size-3.5 shrink-0" />
      {label}
    </button>
  )
}

// ── Main page ────────────────────────────────────────────────────────────────
interface LibraryPageProps {
  onStartRecording?: () => void
  active?: boolean
  openRecordingId?: string | null
  onOpenRecordingHandled?: () => void
  editRecordingId?: string | null
  onEditRecordingHandled?: () => void
}

export function LibraryPage({
  onStartRecording,
  active = true,
  openRecordingId = null,
  onOpenRecordingHandled,
  editRecordingId = null,
  onEditRecordingHandled,
}: LibraryPageProps) {
  const sk = useMessages()
  const { settings, updateFolders } = useSettings()
  const { success: toastSuccess, error: toastError, info: toastInfo } = useToast()
  const [entries, setEntries] = useState<RecordingEntry[]>([])
  const [stats, setStats] = useState<LibraryStats | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState("")
  const [debouncedQuery, searchDebouncer] = useDebouncedValue(
    query,
    { wait: PACER.search },
    (state) => ({ isPending: state.isPending }),
  )
  const searchPending = searchDebouncer.state.isPending ?? false
  const [playing, setPlaying] = useState<RecordingEntry | null>(null)
  const [confirmId, setConfirmId] = useState<string | null>(null)
  const [confirmDeleteAll, setConfirmDeleteAll] = useState(false)
  const [deleteAllBusy, setDeleteAllBusy] = useState(false)
  const [validations, setValidations] = useState<Record<string, ValidationResult>>({})
  const [busyId, setBusyId] = useState<string | null>(null)
  const [ffmpeg, setFfmpeg] = useState<FfmpegStatus | null>(null)
  const [checkingFfmpeg, setCheckingFfmpeg] = useState(false)
  const [installingFfmpeg, setInstallingFfmpeg] = useState(false)
  const [editing, setEditing] = useState<RecordingEntry | null>(null)
  const [batchOptimizing, setBatchOptimizing] = useState<RecordingEntry[] | null>(null)
  const [copied, setCopied] = useState(false)
  const [starredOnly, setStarredOnly] = useState(false)
  const [folderFilter, setFolderFilter] = useState<string>("")
  const [hasClicksOnly, setHasClicksOnly] = useState(false)
  const [savedViews, setSavedViews] = useState<SavedLibraryView[]>([])
  const [filtersLoaded, setFiltersLoaded] = useState(false)
  const [fsFolders, setFsFolders] = useState<string[]>([])
  const [clickCounts, setClickCounts] = useState<Record<string, number>>({})
  const clickCheckedRef = useRef(new Set<string>())
  const [savingView, setSavingView] = useState(false)
  const [viewName, setViewName] = useState("")
  const [batchMode, setBatchMode] = useState(false)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [tagDraft, setTagDraft] = useState<Record<string, string>>({})
  const [importBusy, setImportBusy] = useState(false)
  const [dragActive, setDragActive] = useState(false)
  const [shareEntry, setShareEntry] = useState<RecordingEntry | null>(null)
  const [concatBusy, setConcatBusy] = useState(false)
  const [maintBusy, setMaintBusy] = useState<"thumbs" | "repair" | null>(null)
  const [backupReminderDismissed, setBackupReminderDismissed] = useState(false)
  const [backupFromBannerBusy, setBackupFromBannerBusy] = useState(false)

  const showBackupReminder =
    !backupReminderDismissed &&
    isBackupReminderDue(
      settings.folders.lastBackupAt,
      settings.folders.backupReminderDays,
    )

  const recheckFfmpeg = useCallback(async (showToast = false) => {
    setCheckingFfmpeg(true)
    try {
      const status = await checkFfmpeg()
      setFfmpeg(status)
      if (showToast) {
        if (status.available) {
          toastSuccess({
            title: sk.library.ffmpeg.toastInstalled,
            description: status.version ?? sk.library.ffmpeg.toastInstalledBody,
          })
        } else {
          toastError({
            title: sk.library.ffmpeg.toastNotFound,
            description: sk.library.ffmpeg.toastNotFoundBody,
          })
        }
      }
    } catch (e) {
      if (showToast) {
        toastError({
          title: sk.library.ffmpeg.toastCheckFailed,
          description: localizeError(e),
        })
      }
    } finally {
      setCheckingFfmpeg(false)
    }
  }, [toastSuccess, toastError])

  const runInstallFfmpeg = useCallback(async () => {
    setInstallingFfmpeg(true)
    toastInfo({
      title: sk.library.ffmpeg.toastInstalling,
      description: sk.library.ffmpeg.toastInstallingBody,
    })
    try {
      const result = await installFfmpeg()
      setFfmpeg(result.status)
      if (result.success) {
        toastSuccess({
          title: sk.library.ffmpeg.toastInstalled,
          description: result.message,
        })
      } else {
        toastError({
          title: sk.library.ffmpeg.toastInstallFailed,
          description: result.message,
        })
      }
    } catch (e) {
      toastError({
        title: sk.library.ffmpeg.toastInstallFailed,
        description: localizeError(e),
      })
    } finally {
      setInstallingFfmpeg(false)
    }
  }, [toastSuccess, toastError, toastInfo])

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [recs, st] = await Promise.all([listRecordings(), getLibraryStats()])
      setEntries(recs)
      setStats(st)
      void listLibraryFolders().then(setFsFolders).catch(() => {})
    } catch (e) {
      const msg = localizeError(e)
      setError(msg)
      toastError({ title: sk.toast.loadFailed, description: msg })
    } finally {
      setLoading(false)
    }
  }, [toastError])

  const { activeCount, enqueue } = useExportQueue()
  const prevQueueActive = useRef(0)

  useEffect(() => { load() }, [load])
  useEffect(() => {
    if (prevQueueActive.current > 0 && activeCount === 0) void load()
    prevQueueActive.current = activeCount
  }, [activeCount, load])
  useEffect(() => { recheckFfmpeg() }, [recheckFfmpeg])

  /** Refresh without the full-page spinner (watcher / background events). */
  const silentReload = useCallback(async () => {
    try {
      const [recs, st] = await Promise.all([listRecordings(), getLibraryStats()])
      setEntries(recs)
      setStats(st)
      void listLibraryFolders().then(setFsFolders).catch(() => {})
    } catch { /* keep current list */ }
  }, [])

  // Backend events: debounced reload on library changes / auto-optimize.
  useEffect(() => {
    let timer: number | undefined
    const schedule = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => { void silentReload() }, 400)
    }
    const unsubs: Array<() => void> = []
    let disposed = false
    const track = (p: Promise<() => void>) =>
      p.then((fn) => { if (disposed) fn(); else unsubs.push(fn) }).catch(() => {})
    track(onLibraryChanged(schedule))
    track(onAutoOptimizeDone(schedule))
    return () => {
      disposed = true
      window.clearTimeout(timer)
      unsubs.forEach((fn) => fn())
    }
  }, [silentReload])

  useEffect(() => {
    if (!openRecordingId || loading) return
    const entry = entries.find((e) => e.meta.id === openRecordingId)
    if (entry) {
      setPlaying(entry)
      onOpenRecordingHandled?.()
    }
  }, [openRecordingId, entries, loading, onOpenRecordingHandled])

  useEffect(() => {
    if (!editRecordingId || loading) return
    const entry = entries.find((e) => e.meta.id === editRecordingId)
    if (entry) {
      setEditing(entry)
      onEditRecordingHandled?.()
    }
  }, [editRecordingId, entries, loading, onEditRecordingHandled])

  // Saved filters (IndexedDB): restore once, then persist on every change.
  useEffect(() => {
    let alive = true
    void loadLibraryFilters().then((f) => {
      if (!alive) return
      setStarredOnly(f.starredOnly)
      setFolderFilter(f.folderFilter)
      setHasClicksOnly(f.hasClicksOnly)
      setSavedViews(f.savedViews)
      setFiltersLoaded(true)
    })
    return () => { alive = false }
  }, [])

  useEffect(() => {
    if (!filtersLoaded) return
    void saveLibraryFilters({ starredOnly, folderFilter, hasClicksOnly, savedViews })
  }, [filtersLoaded, starredOnly, folderFilter, hasClicksOnly, savedViews])

  // Click tracks: batch-check new screen/both recordings (cached per id).
  useEffect(() => {
    const pending = entries.filter(
      (e) =>
        (e.meta.source === "screen" || e.meta.source === "both")
        && !clickCheckedRef.current.has(e.meta.id),
    )
    if (pending.length === 0) return
    pending.forEach((e) => clickCheckedRef.current.add(e.meta.id))
    let alive = true
    void Promise.all(
      pending.map((e) =>
        getClickTrack(e.meta.id)
          .then((t) => [e.meta.id, t?.count ?? 0] as const)
          .catch(() => [e.meta.id, 0] as const),
      ),
    ).then((pairs) => {
      if (!alive) return
      setClickCounts((prev) => {
        const next = { ...prev }
        for (const [id, count] of pairs) next[id] = count
        return next
      })
    })
    return () => { alive = false }
  }, [entries])

  const importPaths = useCallback(async (paths: string[]) => {
    if (paths.length === 0) return
    setImportBusy(true)
    try {
      for (const path of paths) {
        const entry = await importRecording(path)
        setEntries((prev) => [entry, ...prev.filter((e) => e.meta.id !== entry.meta.id)])
      }
      const st = await getLibraryStats().catch(() => null)
      if (st) setStats(st)
      toastSuccess({
        title: sk.library.importDone,
        description: paths.length === 1 ? paths[0].split("/").pop() : `${paths.length} súborov`,
      })
    } catch (e) {
      toastError({ title: sk.library.importFailed, description: localizeError(e) })
    } finally {
      setImportBusy(false)
      setDragActive(false)
    }
  }, [toastSuccess, toastError])

  const handleImportClick = useCallback(async () => {
    try {
      const selected = await open({
        multiple: true,
        filters: [{
          name: "Video",
          extensions: [
            "mp4", "m4v", "mov", "webm", "mkv", "avi", "mpeg", "mpg", "ts", "mts", "m2ts",
            "flv", "f4v", "wmv", "asf", "3gp", "ogv", "vob", "mxf",
          ],
        }],
        title: sk.library.importBtn,
      })
      if (!selected) return
      const paths = Array.isArray(selected) ? selected : [selected]
      await importPaths(paths)
    } catch (e) {
      toastError({ title: sk.library.importFailed, description: localizeError(e) })
    }
  }, [importPaths, toastError])

  useEffect(() => {
    if (!active) return
    let unlisten: (() => void) | undefined
    getCurrentWindow()
      .onDragDropEvent((event) => {
        if (event.payload.type === "over") {
          setDragActive(true)
        } else if (event.payload.type === "leave") {
          setDragActive(false)
        } else if (event.payload.type === "drop") {
          void importPaths(event.payload.paths)
        }
      })
      .then((fn) => { unlisten = fn })
    return () => { unlisten?.() }
  }, [active, importPaths])

  const copyInstall = useCallback(() => {
    const cmd = ffmpeg?.install_hint.split(/:\s+/).pop() ?? "brew install ffmpeg"
    navigator.clipboard?.writeText(cmd).then(() => {
      setCopied(true)
      toastSuccess({ title: sk.toast.copied, description: cmd })
      setTimeout(() => setCopied(false), 1800)
    }).catch(() => {})
  }, [ffmpeg, toastSuccess])

  const filtered = useMemo(() => {
    let list = entries
    if (starredOnly) list = list.filter((e) => e.meta.starred)
    if (folderFilter) list = list.filter((e) => entryInFolder(e, folderFilter))
    if (hasClicksOnly) list = list.filter((e) => (clickCounts[e.meta.id] ?? 0) > 0)
    const q = debouncedQuery.trim().toLowerCase()
    if (!q) return list
    return list.filter((e) =>
      e.meta.title.toLowerCase().includes(q)
      || e.meta.source.includes(q)
      || (e.meta.tags ?? []).some((t) => t.toLowerCase().includes(q))
      || (e.meta.notes ?? "").toLowerCase().includes(q)
      || (e.meta.folder ?? "").toLowerCase().includes(q),
    )
  }, [entries, debouncedQuery, starredOnly, folderFilter, hasClicksOnly, clickCounts])

  const folders = useMemo(() => {
    const set = new Set<string>()
    for (const e of entries) {
      const f = e.meta.folder?.trim()
      if (f) set.add(f)
    }
    for (const f of fsFolders) {
      if (f.trim()) set.add(f.trim())
    }
    return [...set].sort()
  }, [entries, fsFolders])

  const activeFilterCount = Number(starredOnly) + Number(Boolean(folderFilter)) + Number(hasClicksOnly)

  const commitSaveView = () => {
    const name = viewName.trim()
    if (!name) return
    if (activeFilterCount === 0) {
      toastInfo({ title: sk.ux.filters.noFilters })
      return
    }
    const view: SavedLibraryView = {
      id: crypto.randomUUID(),
      name,
      starredOnly,
      folder: folderFilter,
      hasClicks: hasClicksOnly,
    }
    setSavedViews((prev) => [...prev.filter((v) => v.name !== name), view])
    setSavingView(false)
    setViewName("")
    toastSuccess({ title: sk.ux.filters.viewSaved(name) })
  }

  const applyView = (v: SavedLibraryView) => {
    setStarredOnly(v.starredOnly)
    setFolderFilter(v.folder)
    setHasClicksOnly(v.hasClicks)
  }

  const isViewActive = (v: SavedLibraryView) =>
    v.starredOnly === starredOnly && v.folder === folderFilter && v.hasClicks === hasClicksOnly

  const handleRename = async (id: string, title: string) => {
    try {
      const meta = await renameRecording(id, title)
      setEntries((prev) => prev.map((e) => (e.meta.id === id ? { ...e, meta } : e)))
      toastSuccess({ title: sk.toast.renamed(title) })
    } catch (e) {
      const msg = localizeError(e)
      setError(msg)
      toastError({ title: sk.toast.actionFailed, description: msg })
    }
  }

  const handleDelete = async (id: string) => {
    setConfirmId(null)
    try {
      await deleteRecording(id)
      setEntries((prev) => prev.filter((e) => e.meta.id !== id))
      const st = await getLibraryStats().catch(() => null)
      if (st) setStats(st)
      toastSuccess({ title: sk.toast.deleted })
    } catch (e) {
      const msg = localizeError(e)
      setError(msg)
      toastError({ title: sk.toast.actionFailed, description: msg })
    }
  }

  const handleDuplicate = async (id: string) => {
    setBusyId(id)
    try {
      const copy = await duplicateRecording(id)
      setEntries((prev) => [copy, ...prev])
      const st = await getLibraryStats().catch(() => null)
      if (st) setStats(st)
      toastSuccess({ title: sk.toast.duplicated(copy.meta.title) })
    } catch (e) {
      const msg = localizeError(e)
      setError(msg)
      toastError({ title: sk.toast.actionFailed, description: msg })
    } finally {
      setBusyId(null)
    }
  }

  const handleBatchDelete = async () => {
    const ids = [...selectedIds]
    if (ids.length === 0) return
    try {
      await batchDeleteRecordings(ids)
      setEntries((prev) => prev.filter((e) => !selectedIds.has(e.meta.id)))
      setSelectedIds(new Set())
      setBatchMode(false)
      const st = await getLibraryStats().catch(() => null)
      if (st) setStats(st)
      toastSuccess({ title: sk.toast.batchDeleted(ids.length) })
    } catch (e) {
      const msg = localizeError(e)
      setError(msg)
      toastError({ title: sk.toast.actionFailed, description: msg })
    }
  }

  const handleDeleteAll = async () => {
    const count = entries.length
    setDeleteAllBusy(true)
    try {
      await deleteAllRecordings()
      setEntries([])
      setStats({
        total_recordings: 0,
        total_size_bytes: 0,
        total_duration_secs: 0,
        oldest_created_at: null,
        newest_created_at: null,
      })
      setSelectedIds(new Set())
      setBatchMode(false)
      setConfirmDeleteAll(false)
      setPlaying(null)
      setValidations({})
      toastSuccess({ title: sk.toast.deletedAll(count) })
    } catch (e) {
      const msg = localizeError(e)
      setError(msg)
      toastError({ title: sk.toast.actionFailed, description: msg })
    } finally {
      setDeleteAllBusy(false)
    }
  }

  const handleToggleStar = async (id: string, starred: boolean) => {
    try {
      const meta = await updateRecordingMeta(id, { starred: !starred })
      setEntries((prev) => prev.map((e) => (e.meta.id === id ? { ...e, meta } : e)))
    } catch (e) {
      setError(localizeError(e))
    }
  }

  const handleSetFolder = async (id: string, folder: string) => {
    const trimmed = folder.trim()
    try {
      const meta = await updateRecordingMeta(id, { folder: trimmed })
      setEntries((prev) => prev.map((e) => (e.meta.id === id ? { ...e, meta } : e)))
      toastSuccess({ title: sk.toast.folderSet(trimmed) })
    } catch (e) {
      const msg = localizeError(e)
      setError(msg)
      toastError({ title: sk.toast.actionFailed, description: msg })
    }
  }

  const handleSetNotes = async (id: string, notes: string) => {
    try {
      const meta = await updateRecordingMeta(id, { notes })
      setEntries((prev) => prev.map((e) => (e.meta.id === id ? { ...e, meta } : e)))
      toastSuccess({ title: sk.toast.notesSaved })
    } catch (e) {
      const msg = localizeError(e)
      setError(msg)
      toastError({ title: sk.toast.actionFailed, description: msg })
    }
  }

  const handleAddTag = async (id: string) => {
    const raw = tagDraft[id]?.trim()
    if (!raw) return
    const entry = entries.find((e) => e.meta.id === id)
    if (!entry) return
    const tags = [...new Set([...(entry.meta.tags ?? []), raw])]
    try {
      const meta = await updateRecordingMeta(id, { tags })
      setEntries((prev) => prev.map((e) => (e.meta.id === id ? { ...e, meta } : e)))
      setTagDraft((d) => ({ ...d, [id]: "" }))
      toastSuccess({ title: sk.toast.tagAdded(raw) })
    } catch (e) {
      const msg = localizeError(e)
      setError(msg)
      toastError({ title: sk.toast.actionFailed, description: msg })
    }
  }

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const handleValidate = async (id: string) => {
    setBusyId(id)
    try {
      const res = await validateRecording(id)
      setValidations((prev) => ({ ...prev, [id]: res }))
      if (res.is_valid) {
        toastSuccess({ title: sk.toast.validateOk })
      } else {
        toastError({
          title: sk.toast.validateFail,
          description: res.error ?? undefined,
        })
      }
    } catch (e) {
      const msg = localizeError(e)
      setError(msg)
      toastError({ title: sk.toast.validateFail, description: msg })
    } finally {
      setBusyId(null)
    }
  }

  const handleConcat = async () => {
    // Keep library order (newest-first) reversed → oldest first, which is the natural play order.
    const picked = entries.filter((e) => selectedIds.has(e.meta.id)).reverse()
    if (picked.length < 2) {
      toastInfo({ title: sk.library.concatNeedTwo })
      return
    }
    setConcatBusy(true)
    try {
      const entry = await concatRecordings(picked.map((e) => e.meta.id))
      setEntries((prev) => [entry, ...prev.filter((e) => e.meta.id !== entry.meta.id)])
      setSelectedIds(new Set())
      setBatchMode(false)
      const st = await getLibraryStats().catch(() => null)
      if (st) setStats(st)
      toastSuccess({ title: sk.toast.concatDone(entry.meta.title) })
    } catch (e) {
      toastError({ title: sk.toast.actionFailed, description: localizeError(e) })
    } finally {
      setConcatBusy(false)
    }
  }

  const handleSpotlight = async (id: string) => {
    setBusyId(id)
    try {
      const entry = await applyClickSpotlight(id)
      setEntries((prev) => [entry, ...prev.filter((e) => e.meta.id !== entry.meta.id)])
      const st = await getLibraryStats().catch(() => null)
      if (st) setStats(st)
      toastSuccess({ title: sk.toast.spotlightDone(entry.meta.title) })
    } catch (e) {
      toastError({ title: sk.toast.actionFailed, description: localizeError(e) })
    } finally {
      setBusyId(null)
    }
  }

  const handleHighlight = async (id: string) => {
    setBusyId(id)
    try {
      const entry = await makeSpeechHighlight(id)
      setEntries((prev) => [entry, ...prev.filter((e) => e.meta.id !== entry.meta.id)])
      const st = await getLibraryStats().catch(() => null)
      if (st) setStats(st)
      toastSuccess({ title: sk.toast.highlightDone(entry.meta.title) })
    } catch (e) {
      toastError({ title: sk.toast.actionFailed, description: localizeError(e) })
    } finally {
      setBusyId(null)
    }
  }

  const handleLoudness = async (path: string, id: string) => {
    setBusyId(id)
    try {
      const report = await measureLoudness(path)
      const lufs = report.integrated_lufs
      toastSuccess({
        title: report.has_audio && lufs != null
          ? sk.toast.loudnessDone(lufs.toFixed(1))
          : sk.library.actions.loudness,
        description: report.true_peak_db != null ? `Peak ${report.true_peak_db.toFixed(1)} dB` : undefined,
      })
    } catch (e) {
      toastError({ title: sk.toast.actionFailed, description: localizeError(e) })
    } finally {
      setBusyId(null)
    }
  }

  const handleRegenThumbs = async () => {
    setMaintBusy("thumbs")
    try {
      const { updated } = await regenerateThumbnails(false)
      toastSuccess({ title: sk.toast.thumbsRegenerated(updated) })
    } catch (e) {
      toastError({ title: sk.toast.actionFailed, description: localizeError(e) })
    } finally {
      setMaintBusy(null)
    }
  }

  const handleBackupFromReminder = useCallback(async () => {
    setBackupFromBannerBusy(true)
    try {
      const result = await createLibraryBackup()
      updateFolders({ lastBackupAt: new Date().toISOString() })
      setBackupReminderDismissed(true)
      toastSuccess({
        title: sk.settings.backupCreated,
        description: sk.settings.backupCreatedHint(result.files, formatBytes(result.bytes)),
      })
    } catch (e) {
      toastError({ title: sk.toast.actionFailed, description: localizeError(e) })
    } finally {
      setBackupFromBannerBusy(false)
    }
  }, [updateFolders, toastSuccess, toastError, sk])

  const handleRepair = async () => {
    setMaintBusy("repair")
    try {
      const { repaired } = await repairSidecars()
      toastSuccess({ title: sk.toast.sidecarsRepaired(repaired) })
      await silentReload()
    } catch (e) {
      toastError({ title: sk.toast.actionFailed, description: localizeError(e) })
    } finally {
      setMaintBusy(null)
    }
  }

  const confirmEntry = entries.find((e) => e.meta.id === confirmId)

  return (
    <div className="relative flex h-full flex-col">
      {dragActive && (
        <div className="pointer-events-none absolute inset-3 z-20 flex items-center justify-center rounded-2xl border-2 border-dashed border-[var(--accent)] bg-[var(--accent-muted)]/40 backdrop-blur-sm">
          <div className="flex flex-col items-center gap-2 text-center">
            <FileUp className="size-8 text-accent" />
            <p className="text-sm font-semibold">{sk.library.importDrop}</p>
          </div>
        </div>
      )}
      <MacPageHeader
        eyebrow={sk.pageEyebrow.library}
        title={sk.library.title}
        subtitle={loading ? sk.library.loading : stats ? sk.library.recordingCount(stats.total_recordings) : sk.library.subtitle}
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                void openLibraryFolder().catch((e) =>
                  toastError({ title: sk.toast.actionFailed, description: localizeError(e) }),
                )
              }}
              className="text-[10px] font-bold"
            >
              <FolderOpen className="size-3" /> {sk.library.openFolder}
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={importBusy}
              onClick={() => { void handleImportClick() }}
              className="text-[10px] font-bold"
            >
              <FileUp className="size-3" /> {sk.library.importBtn}
            </Button>
            {entries.length > 0 && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setConfirmDeleteAll(true)}
                className="hidden border tone-soft-error text-[10px] font-bold hover:opacity-90 sm:flex"
              >
                <Trash2 className="size-3" /> {sk.library.deleteAllBtn}
              </Button>
            )}
            {entries.length > 0 && (
              <Button
                variant={batchMode ? "default" : "outline"}
                size="sm"
                onClick={() => { setBatchMode((b) => !b); setSelectedIds(new Set()) }}
                className="hidden text-[10px] font-bold sm:flex"
              >
                <CheckSquare className="size-3" /> {sk.library.select}
              </Button>
            )}
            {ffmpeg?.available && (
              <Badge variant="secondary" className="hidden border tone-soft-success text-[10px] font-bold sm:flex">
                <Sparkles className="size-3" /> ffmpeg
              </Badge>
            )}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="icon" title={sk.library.maintenance}>
                  <Wrench className={cn("size-4", maintBusy && "animate-pulse")} />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem
                  disabled={maintBusy !== null || !ffmpeg?.available}
                  onClick={() => { void handleRegenThumbs() }}
                >
                  <RefreshCw className="size-3" /> {sk.library.regenThumbs}
                </DropdownMenuItem>
                <DropdownMenuItem
                  disabled={maintBusy !== null}
                  onClick={() => { void handleRepair() }}
                >
                  <Wrench className="size-3" /> {sk.library.repairSidecars}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <Button
              variant="outline"
              size="icon"
              onClick={load}
              title={sk.library.refresh}
            >
              <RefreshCw className={cn("size-4", loading && "animate-spin")} />
            </Button>
          </>
        }
      />

      <PageScrollArea active={active}>
      <div className="flex flex-col gap-3 px-6 pb-5">
      {/* Stats */}
      {stats && stats.total_recordings > 0 && (
        <div className="flex gap-2">
          <StatPill icon={Film} label={sk.library.stats.clips} value={String(stats.total_recordings)} />
          <StatPill icon={Clock} label={sk.library.stats.duration} value={formatDurationSecs(stats.total_duration_secs)} />
          <StatPill icon={HardDrive} label={sk.library.stats.size} value={formatBytes(stats.total_size_bytes)} />
        </div>
      )}

      {showBackupReminder && (
        <div className="flex items-start gap-3 rounded-xl border border-primary/30 bg-primary/10 px-3.5 py-3">
          <Archive className="mt-0.5 size-4 shrink-0 text-primary" />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-foreground">{sk.library.backupReminder.title}</p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">{sk.library.backupReminder.body}</p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => { void handleBackupFromReminder() }}
                disabled={backupFromBannerBusy}
                className="flex shrink-0 items-center gap-1 rounded-md border border-primary/40 bg-primary/15 px-2 py-1 text-[11px] font-semibold text-primary transition-colors hover:bg-primary/25 disabled:opacity-40"
              >
                <Download className={cn("size-3", backupFromBannerBusy && "animate-pulse")} />
                {sk.library.backupReminder.action}
              </button>
              <button
                type="button"
                onClick={() => setBackupReminderDismissed(true)}
                className="rounded-md border border-border/60 px-2 py-1 text-[11px] font-semibold text-muted-foreground transition-colors hover:text-foreground"
              >
                {sk.library.backupReminder.dismiss}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ffmpeg missing – only when library has clips (empty state handles its own) */}
      {ffmpeg && !ffmpeg.available && entries.length > 0 && (
        <div className="flex items-start gap-3 rounded-xl border border-border/60 bg-[var(--surface)] px-3.5 py-3">
          <Sparkles className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-foreground">{sk.library.ffmpeg.installTitle}</p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              {sk.library.ffmpeg.installBody}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <code className="flex min-w-0 flex-1 items-center gap-1.5 truncate rounded-md bg-black/40 px-2 py-1 font-mono text-[11px] text-foreground/80">
                <Terminal className="size-3 shrink-0 text-muted-foreground" />
                {ffmpeg.install_hint.split(/:\s+/).pop()}
              </code>
              {ffmpeg.can_auto_install && (
                <button
                  type="button"
                  onClick={() => void runInstallFfmpeg()}
                  disabled={installingFfmpeg || checkingFfmpeg}
                  className="flex shrink-0 items-center gap-1 rounded-md border border-primary/40 bg-primary/15 px-2 py-1 text-[11px] font-semibold text-primary transition-colors hover:bg-primary/25 disabled:opacity-40"
                >
                  <Download className={cn("size-3", installingFfmpeg && "animate-pulse")} />
                  {installingFfmpeg ? sk.library.ffmpeg.installing : sk.library.ffmpeg.install}
                </button>
              )}
              <button
                type="button"
                onClick={copyInstall}
                className="flex shrink-0 items-center gap-1 rounded-md border border-border/60 bg-[var(--surface)] px-2 py-1 text-[11px] font-semibold text-muted-foreground transition-colors hover:text-foreground"
              >
                {copied ? <Check className="size-3 tone-fg-success" /> : <Copy className="size-3" />}
                {copied ? sk.library.ffmpeg.copied : sk.library.ffmpeg.copy}
              </button>
              <button
                type="button"
                onClick={() => void recheckFfmpeg(true)}
                disabled={checkingFfmpeg || installingFfmpeg}
                title={sk.library.ffmpeg.recheck}
                className="flex shrink-0 items-center gap-1 rounded-md border border-border/60 px-2 py-1 text-[11px] font-semibold text-muted-foreground transition-colors hover:text-foreground disabled:opacity-40"
              >
                <RefreshCw className={cn("size-3", checkingFfmpeg && "animate-spin")} />
                {sk.library.ffmpeg.recheck}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Filters */}
      {entries.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setStarredOnly((s) => !s)}
            className={cn(
              "choice-chip flex min-h-[32px] items-center gap-1.5 px-3 py-1.5 text-[12px] font-medium",
              starredOnly && "choice-chip-active",
            )}
          >
            <Star className={cn("size-3", starredOnly && "fill-current")} /> {sk.library.starred}
          </button>
          <button
            type="button"
            onClick={() => setHasClicksOnly((v) => !v)}
            className={cn(
              "choice-chip flex min-h-[32px] items-center gap-1.5 px-3 py-1.5 text-[12px] font-medium",
              hasClicksOnly && "choice-chip-active",
            )}
          >
            <MousePointerClick className="size-3" /> {sk.ux.filters.hasClicks}
          </button>
          <MacSelect
            value={folderFilter}
            onChange={setFolderFilter}
            placeholder={sk.library.allFolders}
            icon={Folder}
            options={[
              { value: "", label: sk.library.allFolders },
              ...folders.map((f) => ({ value: f, label: f })),
            ]}
          />
          {batchMode && selectedIds.size > 0 && ffmpeg?.available && (
            <button
              onClick={() => {
                const picked = entries.filter((e) => selectedIds.has(e.meta.id))
                setBatchOptimizing(picked)
              }}
              className="flex items-center gap-1 rounded-lg border border-primary/30 bg-primary/10 px-2.5 py-1.5 text-[11px] font-bold text-primary hover:bg-primary/15"
            >
              <Sparkles className="size-3" /> {sk.library.optimiseSelected(selectedIds.size)}
            </button>
          )}
          {batchMode && selectedIds.size > 0 && ffmpeg?.available && (
            <button
              onClick={() => { void handleConcat() }}
              disabled={concatBusy || selectedIds.size < 2}
              title={selectedIds.size < 2 ? sk.library.concatNeedTwo : undefined}
              className="flex items-center gap-1 rounded-lg border border-border/60 px-2.5 py-1.5 text-[11px] font-bold text-foreground hover:bg-secondary disabled:opacity-40"
            >
              <Combine className={cn("size-3", concatBusy && "animate-pulse")} />
              {concatBusy ? sk.library.concatBusy : sk.library.concatSelected(selectedIds.size)}
            </button>
          )}
          {batchMode && selectedIds.size > 0 && (
            <button
              onClick={handleBatchDelete}
              className="ml-auto flex min-h-[36px] items-center gap-1 rounded-lg border tone-soft-error px-3 py-2 text-[12px] font-bold hover:opacity-90"
            >
              <Trash2 className="size-3" /> {sk.library.batchDelete(selectedIds.size)}
            </button>
          )}
        </div>
      )}

      {/* Folder sidebar chips + saved views */}
      {entries.length > 0 && (folders.length > 0 || savedViews.length > 0 || activeFilterCount > 0) && (
        <div className="flex flex-col gap-2">
          {folders.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5" role="tablist" aria-label={sk.ux.filters.folders}>
              <Folder className="size-3.5 shrink-0 text-muted-foreground/60" />
              {[{ value: "", label: sk.ux.filters.allFolders }, ...folders.map((f) => ({ value: f, label: f }))].map((f) => (
                <button
                  key={f.value || "__all"}
                  type="button"
                  role="tab"
                  aria-selected={folderFilter === f.value}
                  onClick={() => setFolderFilter(f.value)}
                  className={cn(
                    "shrink-0 rounded-full border px-3 py-1 text-[11px] font-semibold transition-colors",
                    folderFilter === f.value
                      ? "border-primary/40 bg-primary/15 text-primary"
                      : "border-border/60 text-muted-foreground hover:bg-secondary hover:text-foreground",
                  )}
                >
                  {f.label}
                </button>
              ))}
            </div>
          )}
          {(savedViews.length > 0 || activeFilterCount > 0) && (
            <div className="flex flex-wrap items-center gap-1.5">
              <Bookmark className="size-3.5 shrink-0 text-muted-foreground/60" />
              {savedViews.map((v) => (
                <span
                  key={v.id}
                  className={cn(
                    "group/chip inline-flex items-center overflow-hidden rounded-full border text-[11px] font-semibold transition-colors",
                    isViewActive(v)
                      ? "border-accent/40 bg-accent/12 text-accent"
                      : "border-border/60 text-muted-foreground hover:text-foreground",
                  )}
                >
                  <button type="button" onClick={() => applyView(v)} className="py-1 pl-3 pr-2">
                    {v.name}
                  </button>
                  <button
                    type="button"
                    title={sk.ux.filters.removeView}
                    aria-label={sk.ux.filters.removeView}
                    onClick={() => setSavedViews((prev) => prev.filter((x) => x.id !== v.id))}
                    className="py-1 pl-0.5 pr-2 opacity-50 hover:opacity-100"
                  >
                    <X className="size-3" />
                  </button>
                </span>
              ))}
              {savingView ? (
                <span className="inline-flex items-center gap-1">
                  <input
                    autoFocus
                    value={viewName}
                    onChange={(e) => setViewName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") commitSaveView()
                      if (e.key === "Escape") { setSavingView(false); setViewName("") }
                    }}
                    placeholder={sk.ux.filters.viewName}
                    className="h-7 w-36 rounded-full border border-border/60 bg-[var(--surface)] px-3 text-[11px] outline-none focus:border-primary/40"
                  />
                  <button
                    type="button"
                    onClick={commitSaveView}
                    disabled={!viewName.trim()}
                    className="flex size-7 items-center justify-center rounded-full border border-primary/40 bg-primary/15 text-primary disabled:opacity-40"
                    aria-label={sk.ux.filters.saveView}
                  >
                    <Check className="size-3.5" />
                  </button>
                </span>
              ) : (
                activeFilterCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setSavingView(true)}
                    className="inline-flex items-center gap-1 rounded-full border border-dashed border-border/70 px-3 py-1 text-[11px] font-semibold text-muted-foreground transition-colors hover:border-primary/40 hover:text-primary"
                  >
                    <Bookmark className="size-3" /> {sk.ux.filters.saveView}
                  </button>
                )
              )}
            </div>
          )}
        </div>
      )}

      {/* Search */}
      {entries.length > 0 && (
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground/50" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={sk.library.searchPlaceholder}
            className={cn("min-h-[40px] pl-9", searchPending && "opacity-80")}
          />
        </div>
      )}

      {/* Error */}
      {error && (
        <div className="fade-up banner-error flex items-start gap-3 rounded-xl px-3.5 py-2.5">
          <CircleAlert className="mt-0.5 size-4 shrink-0 opacity-80" />
          <p className="flex-1 text-xs font-medium">{error}</p>
          <button onClick={() => setError(null)} className="text-muted-foreground hover:text-foreground">
            <X className="size-3.5" />
          </button>
        </div>
      )}

      {/* List */}
      <div className="-mx-1 px-1">
        {loading ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 text-muted-foreground">
            <div className="size-8 animate-spin rounded-full border-2 border-border border-t-primary" />
            <p className="text-sm">{sk.library.loadingLibrary}</p>
          </div>
        ) : entries.length === 0 ? (
          <EmptyLibrary
            onStartRecording={onStartRecording}
            ffmpeg={ffmpeg}
            onRecheckFfmpeg={() => void recheckFfmpeg(true)}
            onInstallFfmpeg={() => void runInstallFfmpeg()}
            checkingFfmpeg={checkingFfmpeg}
            installingFfmpeg={installingFfmpeg}
          />
        ) : filtered.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-muted-foreground">
            <Search className="size-6 opacity-40" />
            <p className="text-sm">{sk.library.noMatches(query)}</p>
          </div>
        ) : (
          <div className="flex flex-col gap-2.5">
            {filtered.map((entry) => (
              <RecordingCard
                key={entry.meta.id}
                entry={entry}
                busy={busyId === entry.meta.id}
                ffmpegReady={!!ffmpeg?.available}
                validation={validations[entry.meta.id]}
                batchMode={batchMode}
                selected={selectedIds.has(entry.meta.id)}
                onSelect={() => toggleSelect(entry.meta.id)}
                onPlay={() => setPlaying(entry)}
                onDelete={() => {
                  if (settings.general.confirmDelete) {
                    setConfirmId(entry.meta.id)
                  } else {
                    void handleDelete(entry.meta.id)
                  }
                }}
                onReveal={() => revealInFinder(entry.path).catch((e) => setError(localizeError(e)))}
                onShare={() => setShareEntry(entry)}
                onCopyPath={() => {
                  void copyText(entry.path)
                    .then(() => toastSuccess({ title: sk.toast.pathCopied }))
                    .catch((e) => toastError({ title: sk.toast.actionFailed, description: localizeError(e) }))
                }}
                onCopyFile={() => {
                  void copyFile(entry.path)
                    .then(() => toastSuccess({ title: sk.toast.fileCopied }))
                    .catch((e) => toastError({ title: sk.toast.actionFailed, description: localizeError(e) }))
                }}
                onDuplicate={() => { void handleDuplicate(entry.meta.id) }}
                onGif={() => {
                  enqueue({
                    label: `GIF · ${entry.meta.title}`,
                    options: {
                      input_path: entry.path,
                      preset: "medium",
                      resolution: "480p",
                      format: "gif",
                      add_to_library: false,
                      output_name: `${entry.meta.title.replace(/\s+/g, "-").slice(0, 40)}.gif`,
                    },
                  })
                  toastSuccess({
                    title: sk.toast.gifQueued,
                    description: sk.toast.gifQueuedBody,
                  })
                }}
                clickCount={clickCounts[entry.meta.id] ?? 0}
                onSpotlight={() => { void handleSpotlight(entry.meta.id) }}
                onHighlight={() => { void handleHighlight(entry.meta.id) }}
                onLoudness={() => { void handleLoudness(entry.path, entry.meta.id) }}
                onRename={(title) => handleRename(entry.meta.id, title)}
                onValidate={() => handleValidate(entry.meta.id)}
                onEdit={() => setEditing(entry)}
                onToggleStar={() => handleToggleStar(entry.meta.id, entry.meta.starred ?? false)}
                showMetaInputs
                tagValue={tagDraft[entry.meta.id] ?? ""}
                onTagChange={(value) => setTagDraft((d) => ({ ...d, [entry.meta.id]: value }))}
                onTagCommit={() => handleAddTag(entry.meta.id)}
                onFolderChange={(folder) => {
                  if (folder !== (entry.meta.folder ?? "")) handleSetFolder(entry.meta.id, folder)
                }}
                onNotesChange={(notes) => {
                  if (notes !== (entry.meta.notes ?? "")) void handleSetNotes(entry.meta.id, notes)
                }}
              />
            ))}
          </div>
        )}
      </div>
      </div>
      </PageScrollArea>

      {playing && (
        <VideoPlayerModal entry={playing} open onClose={() => setPlaying(null)} />
      )}
      <ShareVideoSheet
        entry={shareEntry}
        open={Boolean(shareEntry)}
        onClose={() => setShareEntry(null)}
      />
      {confirmEntry && (
        <ConfirmDelete
          title={confirmEntry.meta.title}
          open
          onCancel={() => setConfirmId(null)}
          onConfirm={() => handleDelete(confirmEntry.meta.id)}
        />
      )}
      {editing && (
        <EditorModal
          entry={editing}
          onClose={() => setEditing(null)}
          onComplete={load}
        />
      )}
      <ConfirmDeleteAll
        open={confirmDeleteAll}
        count={stats?.total_recordings ?? entries.length}
        sizeLabel={formatBytes(
          stats?.total_size_bytes ?? entries.reduce((sum, e) => sum + e.meta.file_size_bytes, 0),
        )}
        busy={deleteAllBusy}
        onCancel={() => setConfirmDeleteAll(false)}
        onConfirm={() => { void handleDeleteAll() }}
      />
      {batchOptimizing && (
        <BatchOptimizeModal
          entries={batchOptimizing}
          onClose={() => setBatchOptimizing(null)}
          onComplete={load}
        />
      )}
    </div>
  )
}
