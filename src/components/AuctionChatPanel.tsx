import { useRef, useState } from 'react';
import { ImagePlus, Send, Smile, X } from 'lucide-react';
import type { RoomChatMessage } from '../../shared/types';
import { api } from '../utils/apiClient';

const QUICK_EMOJIS = [
  '🔥', '🔨', '💰', '🏆', '🏏', '⚡',
  '🚀', '😂', '😱', '👏', '💯', '🤝',
  '😭', '👀', '🎯', '👑', '💎', '🙏',
];

const QUICK_REACTIONS = [
  '🔨 SOLD! What a buy!',
  '🔥 Bidding war incoming!',
  '💰 Absolute steal!',
  '😭 Outbid by a whisker!',
  '👀 RTM incoming?',
  '👑 Franchise player!',
];

const MAX_DATA_URL_CHARS = 940_000;
const ALLOWED_UPLOAD_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
]);

async function fileToSafeDataUrl(file: File): Promise<{
  mediaType: 'gif' | 'image';
  dataUrl: string;
}> {
  if (!ALLOWED_UPLOAD_TYPES.has(file.type.toLowerCase())) {
    throw new Error('Only PNG, JPG, WebP, or GIF files are supported.');
  }

  const readAsDataUrl = (blob: Blob) =>
    new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result ?? ''));
      reader.onerror = () => reject(new Error('Could not read the selected file.'));
      reader.readAsDataURL(blob);
    });

  // Preserve animated GIFs directly when within payload limit
  if (file.type.toLowerCase() === 'image/gif') {
    const raw = await readAsDataUrl(file);
    if (raw.length > MAX_DATA_URL_CHARS) {
      throw new Error('GIF is too large. Please keep GIFs under ~700 KB or paste an HTTPS link.');
    }
    return { mediaType: 'gif', dataUrl: raw };
  }

  // First try direct data URL for small static images
  const raw = await readAsDataUrl(file);
  if (raw.length <= MAX_DATA_URL_CHARS) {
    return { mediaType: 'image', dataUrl: raw };
  }

  // Compress oversized static images via canvas to stay cleanly under limit
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Could not process that image file.'));
    el.src = raw;
  });

  const maxDim = 900;
  const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
  canvas.height = Math.max(1, Math.round((img.naturalHeight || 1) * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Image compression is unavailable in this browser.');
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

  const compressed = canvas.toDataURL('image/webp', 0.78);
  if (compressed.length > MAX_DATA_URL_CHARS) {
    throw new Error('Image is still too large after compression. Choose a smaller photo.');
  }
  return { mediaType: 'image', dataUrl: compressed };
}

function isSafeHttpsUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function formatChatTime(timestamp: number): string {
  const d = new Date(timestamp);
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function ChatMessageItem({ msg }: { msg: RoomChatMessage }) {
  return (
    <div className="flex items-start gap-2.5 px-3 py-1.5 hover:bg-white/[0.02] rounded-lg transition-colors">
      <span
        style={{ backgroundColor: msg.teamColor ?? '#3F3F46' }}
        className="w-6 h-6 rounded-md text-[10px] font-extrabold text-white flex items-center justify-center shrink-0 mt-0.5 uppercase shadow-sm"
      >
        {(msg.teamCode ?? msg.senderName).slice(0, 1)}
      </span>
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex items-baseline gap-1.5 min-w-0">
          <span className="text-xs font-bold text-[#FAFAFA] truncate">{msg.senderName}</span>
          {msg.teamCode && (
            <span className="font-mono-tabular text-[10px] font-semibold text-[#A1A1AA] shrink-0">
              {msg.teamCode}
            </span>
          )}
          <span className="text-[10px] text-zinc-500 ml-auto shrink-0 font-mono-tabular">
            {formatChatTime(msg.createdAt)}
          </span>
        </div>

        {msg.text && (
          <p className="text-xs text-zinc-200 leading-relaxed break-words whitespace-pre-wrap">
            {msg.text}
          </p>
        )}

        {msg.mediaUrl && (msg.mediaType === 'gif' || msg.mediaType === 'image') && (
          <div className="pt-0.5">
            <img
              src={msg.mediaUrl}
              alt={msg.mediaType === 'gif' ? 'Shared GIF' : 'Shared image'}
              loading="lazy"
              referrerPolicy="no-referrer"
              className="rounded-lg max-h-48 max-w-full object-cover border border-white/[0.08] bg-[#09090B]"
            />
          </div>
        )}
      </div>
    </div>
  );
}

export function AuctionChatComposer({
  roomCode,
  onRoomUpdate,
}: {
  roomCode: string;
  onRoomUpdate: (room: import('../../shared/types').AuctionRoom) => void;
}) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [popover, setPopover] = useState<'none' | 'emoji' | 'gif'>('none');
  const [gifUrl, setGifUrl] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  async function sendPayload(payload: {
    text?: string;
    mediaType?: 'gif' | 'image';
    mediaUrl?: string;
  }) {
    setError(null);
    setSending(true);
    try {
      const res = await api.sendChatMessage(roomCode, payload);
      onRoomUpdate(res.room);
      if (payload.text !== undefined) setText('');
      if (payload.mediaUrl) {
        setGifUrl('');
        setPopover('none');
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSending(false);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const clean = text.trim();
    if (!clean || sending) return;
    setPopover('none');
    void sendPayload({ text: clean });
  }

  function handleSendGifUrl(e: React.FormEvent) {
    e.preventDefault();
    const clean = gifUrl.trim();
    if (!isSafeHttpsUrl(clean)) {
      setError('Paste a valid HTTPS GIF or image URL.');
      return;
    }
    const inferredType: 'gif' | 'image' = /\.gif(\?|#|$)/i.test(clean) ? 'gif' : 'image';
    void sendPayload({ text: text.trim() || undefined, mediaType: inferredType, mediaUrl: clean });
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    setSending(true);
    try {
      const { mediaType, dataUrl } = await fileToSafeDataUrl(file);
      const res = await api.sendChatMessage(roomCode, {
        text: text.trim() || undefined,
        mediaType,
        mediaUrl: dataUrl,
      });
      onRoomUpdate(res.room);
      setText('');
      setPopover('none');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="relative border-t border-white/[0.08] bg-[#0B0B0F] p-2.5 shrink-0 space-y-2">
      {/* Hidden file input for GIF & Image uploads */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        onChange={handleFileChange}
        className="sr-only"
        aria-label="Upload GIF or image"
      />

      {error && (
        <div
          role="alert"
          className="flex items-center justify-between gap-2 rounded-lg bg-rose-950/60 border border-rose-500/35 px-2.5 py-1.5 text-[11px] text-rose-200"
        >
          <span className="truncate">{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            aria-label="Dismiss chat error"
            className="shrink-0 text-rose-300 hover:text-white"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Emoji Picker Popover */}
      {popover === 'emoji' && (
        <div className="absolute bottom-full left-2.5 right-2.5 mb-2 rounded-xl bg-[#141418] border border-white/[0.12] p-2.5 shadow-2xl z-20 space-y-2">
          <div className="flex items-center justify-between text-[11px] text-[#A1A1AA]">
            <span className="font-semibold text-[#FAFAFA]">Emojis &amp; Reactions</span>
            <button
              type="button"
              onClick={() => setPopover('none')}
              aria-label="Close emoji picker"
              className="p-0.5 text-zinc-400 hover:text-white"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-6 gap-1">
            {QUICK_EMOJIS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => {
                  setText((prev) => `${prev}${emoji}`.slice(0, 500));
                }}
                className="h-9 rounded-lg hover:bg-white/[0.08] text-lg flex items-center justify-center transition-colors"
              >
                {emoji}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* GIF / Media Popover */}
      {popover === 'gif' && (
        <div className="absolute bottom-full left-2.5 right-2.5 mb-2 rounded-xl bg-[#141418] border border-white/[0.12] p-3 shadow-2xl z-20 space-y-2.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-semibold text-[#FAFAFA]">Send GIF, Image or Reaction</span>
            <button
              type="button"
              onClick={() => setPopover('none')}
              aria-label="Close GIF panel"
              className="p-0.5 text-zinc-400 hover:text-white"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <form onSubmit={handleSendGifUrl} className="flex gap-1.5">
            <input
              type="url"
              value={gifUrl}
              onChange={(e) => setGifUrl(e.target.value)}
              placeholder="Paste HTTPS GIF or image URL..."
              className="flex-1 min-w-0 h-9 rounded-lg bg-[#09090B] border border-white/[0.1] focus:border-[#D4AF37] focus:outline-none px-2.5 text-xs text-[#FAFAFA] placeholder:text-zinc-500"
            />
            <button
              type="submit"
              disabled={sending || !gifUrl.trim()}
              className="h-9 px-3 rounded-lg bg-[#D4AF37] hover:bg-[#E2C15A] disabled:opacity-40 text-[#09090B] text-xs font-bold whitespace-nowrap"
            >
              Send
            </button>
          </form>

          <button
            type="button"
            disabled={sending}
            onClick={() => fileInputRef.current?.click()}
            className="w-full h-9 rounded-lg bg-[#09090B] border border-dashed border-white/[0.18] hover:border-[#D4AF37]/60 text-xs font-medium text-zinc-200 flex items-center justify-center gap-1.5 transition-colors"
          >
            <ImagePlus className="w-3.5 h-3.5 text-[#D4AF37]" />
            Upload GIF / Photo from device
          </button>

          <div className="grid grid-cols-2 gap-1.5 pt-1 border-t border-white/[0.06]">
            {QUICK_REACTIONS.map((line) => (
              <button
                key={line}
                type="button"
                disabled={sending}
                onClick={() => {
                  setPopover('none');
                  void sendPayload({ text: line });
                }}
                className="text-left px-2 py-1.5 rounded-lg bg-[#09090B] hover:bg-white/[0.06] border border-white/[0.06] text-[11px] text-zinc-200 truncate transition-colors"
              >
                {line}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Composer Row */}
      <form onSubmit={handleSubmit} className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setPopover((p) => (p === 'gif' ? 'none' : 'gif'))}
          aria-label="Send GIF or quick reaction"
          className={`min-w-[40px] h-10 px-2 rounded-lg border text-[11px] font-bold tracking-wide shrink-0 transition-colors ${
            popover === 'gif'
              ? 'bg-[#D4AF37]/20 border-[#D4AF37] text-[#E2C15A]'
              : 'bg-[#141418] border-white/[0.1] text-zinc-200 hover:text-white hover:border-white/20'
          }`}
        >
          GIF
        </button>

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          aria-label="Upload image"
          className="min-w-[38px] h-10 rounded-lg bg-[#141418] border border-white/[0.1] text-zinc-300 hover:text-white hover:border-white/20 flex items-center justify-center shrink-0 transition-colors"
        >
          <ImagePlus className="w-4 h-4" />
        </button>

        <div className="relative flex-1 min-w-0">
          <input
            type="text"
            maxLength={500}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Send a message..."
            className="w-full h-10 rounded-lg bg-[#141418] border border-white/[0.1] focus:border-[#D4AF37] focus:outline-none pl-3 pr-9 text-xs text-[#FAFAFA] placeholder:text-zinc-500"
          />
          <button
            type="button"
            onClick={() => setPopover((p) => (p === 'emoji' ? 'none' : 'emoji'))}
            aria-label="Insert emoji"
            className={`absolute right-1.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-md flex items-center justify-center transition-colors ${
              popover === 'emoji'
                ? 'text-[#E2C15A] bg-[#D4AF37]/15'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            <Smile className="w-4 h-4" />
          </button>
        </div>

        <button
          type="submit"
          disabled={sending || !text.trim()}
          aria-label="Send message"
          className="min-w-[40px] h-10 rounded-lg bg-[#1D1D24] hover:bg-[#D4AF37] hover:text-[#09090B] disabled:opacity-40 border border-white/[0.1] text-[#FAFAFA] flex items-center justify-center shrink-0 transition-colors"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
}
