// Share dialog: a live preview of a card about the system (src/share/), and the ways out: the device's share sheet,
// the clipboard, a file, a short video or plain text.

import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { useGame } from '../app/store.ts';
import { createBoardRenderer } from '../render/board.ts';
import { H, W } from '../render/layout.ts';
import { createProbeRenderer } from '../render/probe.ts';
import { drawCard, loadCardFonts, planCard } from '../share/draw.ts';
import { FORMATS, NAME_MAX, availableCards, buildCard, gameUrl, shareText, type CardFormat, type CardKind } from '../share/model.ts';
import { lang, t } from '../i18n/index.ts';
import { Icon } from './icons.tsx';
import { Dialog } from './Modals.tsx';

const VIDEO_S = 6;
const FORMAT_IDS = Object.keys(FORMATS) as CardFormat[];
const VIDEO_TYPES = ['video/mp4;codecs=avc1.42E028', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'];
const videoType = (): string | null =>
  typeof MediaRecorder === 'undefined' || !('captureStream' in HTMLCanvasElement.prototype) ? null : VIDEO_TYPES.find((x) => MediaRecorder.isTypeSupported(x)) ?? null;

const canCopyImage = (): boolean => typeof ClipboardItem !== 'undefined' && !!navigator.clipboard?.write;
function canShareImage(): boolean {
  try { return !!navigator.canShare?.({ files: [new File([new Uint8Array(1)], 'a.png', { type: 'image/png' })] }); } catch { return false; }
}

function save(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function Share({ card }: { card?: CardKind }) {
  const store = useGame();
  const S = t.share;
  const kinds = availableCards(store.state);
  const [prefs] = useState(() => store.actions.sharePrefs());
  const pick = card ?? prefs.kind;
  const [kind, setKind] = useState<CardKind>(kinds.includes(pick) ? pick : 'showcase');
  const [format, setFormat] = useState<CardFormat>(prefs.format);
  const [name, setName] = useState(prefs.name);
  const [status, setStatus] = useState('');
  const [left, setLeft] = useState(0);                    // seconds of video still to record
  const ref = useRef<HTMLCanvasElement>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const url = gameUrl(location);
  const text = shareText(store.state, name, url);
  const can = useMemo(() => ({ share: canShareImage(), copy: canCopyImage(), video: videoType() }), []);
  const shape: CardFormat = kind === 'plain' ? 'wide' : format;   // a bare board has the board's shape
  const size = FORMATS[shape];

  useEffect(() => store.actions.saveSharePrefs({ kind, format, name }), [store, kind, format, name]);

  // the picture runs live under the still rest of the card
  useEffect(() => {
    const out = ref.current!.getContext('2d')!;
    const scene = document.createElement('canvas');
    const still = document.createElement('canvas');
    scene.width = W; scene.height = H;
    still.width = size.w; still.height = size.h;
    const what = buildCard(store.state, kind, name);
    const { picture } = planCard(kind, shape);
    const board = what.scene === 'board' ? createBoardRenderer(scene) : null;
    const probe = what.scene === 'probe' ? createProbeRenderer(scene) : null;
    const step = (dt: number) => { board?.draw(store.state, dt); probe?.draw(store.state, dt, store.state.mission?.phase === 'done' ? 'ending' : 'live'); };
    const paint = () => {
      out.imageSmoothingEnabled = false;
      out.drawImage(scene, picture.x, picture.y, picture.w, picture.h);
      out.drawImage(still, 0, 0);
    };
    const rest = () => drawCard(still.getContext('2d')!, what, shape, url);
    let gone = false;
    rest();
    for (let i = 0; i < 40; i++) step(0.05);              // traffic on the board from the first frame on
    paint();
    void loadCardFonts().then(() => { if (!gone) { rest(); paint(); } });
    const off = store.loop.onFrame((dt) => { step(dt); paint(); });
    return () => { gone = true; off(); board?.destroy(); probe?.destroy(); };
  }, [store, kind, shape, name, url, lang]);

  useEffect(() => () => { const r = recorder.current; recorder.current = null; if (r && r.state !== 'inactive') r.stop(); }, []);

  const png = () => new Promise<Blob>((ok, no) => ref.current!.toBlob((b) => (b ? ok(b) : no(new Error('toBlob'))), 'image/png'));
  const file = (ext: string) => `firmware-architect-${kind}.${ext}`;
  const attempt = async (fn: () => Promise<unknown>, done: string) => {
    try { await fn(); setStatus(done); store.audio.play('unlock'); }
    catch (e) { if ((e as Error).name !== 'AbortError') setStatus(S.failed); }
  };
  const share = () => attempt(async () => navigator.share({ files: [new File([await png()], file('png'), { type: 'image/png' })], text }), '');
  const copyImage = () => attempt(() => navigator.clipboard.write([new ClipboardItem({ 'image/png': png() })]), S.copiedImage);
  const copyText = () => attempt(() => navigator.clipboard.writeText(text), S.copiedText);
  const download = () => attempt(async () => save(await png(), file('png')), S.saved);
  const record = () => attempt(async () => {
    const type = can.video!;
    const r = new MediaRecorder(ref.current!.captureStream(30), { mimeType: type, videoBitsPerSecond: 8_000_000 });
    recorder.current = r;
    const chunks: Blob[] = [];
    r.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    const stopped = new Promise<void>((ok) => { r.onstop = () => ok(); });
    setStatus('');
    r.start();
    for (let s = VIDEO_S; s > 0 && recorder.current === r; s--) { setLeft(s); await new Promise((ok) => setTimeout(ok, 1000)); }
    if (recorder.current !== r) return;                   // closed meanwhile
    r.stop();
    await stopped;
    recorder.current = null;
    setLeft(0);
    save(new Blob(chunks, { type }), file(type.startsWith('video/mp4') ? 'mp4' : 'webm'));
  }, S.saved);
  const busy = left > 0;

  return (
    <Dialog title={S.title} wide onClose={() => store.setUi({ modal: null })}>
      <div class="share">
        <div class="share-preview">
          <canvas ref={ref} width={size.w} height={size.h} role="img" aria-label={`${S.preview}: ${S.kinds[kind][0]}`} />
        </div>
        <div class="share-side">
          <div class="share-kinds" role="group" aria-label={S.kind}>
            {kinds.map((k) => (
              <button key={k} class="share-kind" aria-pressed={k === kind} disabled={busy} onClick={() => setKind(k)}>
                <b>{S.kinds[k][0]}</b><span>{S.kinds[k][1]}</span>
              </button>
            ))}
          </div>
          {kind !== 'plain' && <div class="seg share-formats" role="group" aria-label={S.format}>
            {FORMAT_IDS.map((f) => <button key={f} aria-pressed={f === format} disabled={busy} onClick={() => setFormat(f)}>{S.formats[f]}</button>)}
          </div>}
          {kind !== 'plain' && (
            <label class="share-name">
              <span>{S.name}</span>
              <input type="text" value={name} maxLength={NAME_MAX} disabled={busy} placeholder={S.namePlaceholder} autocomplete="off" onInput={(e) => setName((e.target as HTMLInputElement).value)} />
            </label>
          )}
        </div>
        <div class="share-out">
          <div class="share-actions">
            {can.share && <button class="btn btn-primary" disabled={busy} onClick={share}><Icon name="share" size={12} /> {S.share}</button>}
            {can.copy && <button class={`btn ${can.share ? '' : 'btn-primary'}`} disabled={busy} onClick={copyImage}>{S.copyImage}</button>}
            <button class="btn" disabled={busy} onClick={download}>{S.download}</button>
            {can.video && <button class="btn" disabled={busy} onClick={record}>{busy ? S.recording(left) : S.video(VIDEO_S)}</button>}
            <button class="btn" onClick={copyText}>{S.copyText}</button>
          </div>
          <div class="share-links">
            <a class="btn btn-small" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer">WhatsApp</a>
            <a class="btn btn-small" href={`https://x.com/intent/post?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer">X</a>
            <span>{S.help}</span>
          </div>
          <p class="share-status" role="status">{status}</p>
        </div>
      </div>
    </Dialog>
  );
}
