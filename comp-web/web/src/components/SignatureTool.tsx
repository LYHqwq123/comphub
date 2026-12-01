import { useEffect, useRef, useState } from 'react';
import {
  Copy,
  Download,
  Eraser,
  ImagePlus,
  PenTool,
  RotateCcw,
  RotateCw,
  ShieldCheck,
  Sparkles,
  Undo2,
} from 'lucide-react';
import { exportPngDataUrl } from '../services/nativeBridge';
import {
  SIGNATURE_INK_OPTIONS,
  cropTransparentCanvas,
  renderPhotoSignatureDataUrl,
  type SignatureInkColor,
} from '../utils/signatureProcessor';

interface SignatureToolProps {
  onNotifyToast: (msg: string) => void;
}

type SignatureMode = 'photo' | 'draw';

const DEFAULT_THRESHOLD = 34;
const DEFAULT_CONTRAST = 1.8;

export function SignatureTool({ onNotifyToast }: SignatureToolProps) {
  const [mode, setMode] = useState<SignatureMode>('photo');

  // Photo-to-signature state
  const fileInputRef = useRef<HTMLInputElement>(null);
  const loadedImageRef = useRef<HTMLImageElement | null>(null);
  const [sourceName, setSourceName] = useState<string>('');
  const [imageReadySeq, setImageReadySeq] = useState(0);
  const [threshold, setThreshold] = useState<number>(DEFAULT_THRESHOLD);
  const [contrast, setContrast] = useState<number>(DEFAULT_CONTRAST);
  const [bolden, setBolden] = useState<boolean>(false);
  const [autoCrop, setAutoCrop] = useState<boolean>(true);
  const [inkColor, setInkColor] = useState<SignatureInkColor>('black');
  const [rotation, setRotation] = useState<0 | 90 | 180 | 270>(0);
  const [previewPaper, setPreviewPaper] = useState<'checker' | 'white'>('checker');
  const [dragActive, setDragActive] = useState(false);
  const [processed, setProcessed] = useState<{
    dataUrl: string;
    width: number;
    height: number;
    hasInk: boolean;
  }>({ dataUrl: '', width: 0, height: 0, hasInk: false });

  // Hand-drawn signature pad state
  const drawCanvasRef = useRef<HTMLCanvasElement>(null);
  const isDrawingRef = useRef(false);
  const strokeHistoryRef = useRef<ImageData[]>([]);
  const [drawInk, setDrawInk] = useState<Exclude<SignatureInkColor, 'original'>>('black');
  const [drawWidth, setDrawWidth] = useState<number>(4);
  const [drawStrokeCount, setDrawStrokeCount] = useState<number>(0);

  const loadPhotoFile = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onNotifyToast('请选择图片文件（PNG / JPG / WebP 等）');
      return;
    }
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      loadedImageRef.current = img;
      setSourceName(file.name);
      setRotation(0);
      setImageReadySeq((n) => n + 1);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      onNotifyToast('图片读取失败，请更换照片重试');
    };
    img.src = objectUrl;
  };

  useEffect(() => {
    const img = loadedImageRef.current;
    if (!img || imageReadySeq === 0) return;
    const result = renderPhotoSignatureDataUrl(img, {
      threshold,
      contrast,
      bolden,
      inkColor,
      autoCrop,
      rotation,
      padding: 18,
      maxDimension: 1400,
    });
    setProcessed(result);
  }, [autoCrop, bolden, contrast, imageReadySeq, inkColor, rotation, threshold]);

  const handleExportPhotoPng = async () => {
    if (!processed.dataUrl || !processed.hasInk) {
      onNotifyToast('当前未检测到清晰笔迹，请调低「去底阈值」后再试');
      return;
    }
    try {
      const baseName = sourceName.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_-]/g, '-') || 'signature';
      const status = await exportPngDataUrl(
        `comphub-sign-${baseName}.png`,
        processed.dataUrl,
        '导出透明底电子签名',
      );
      if (status === 'exported') {
        onNotifyToast('已生成透明背景电子签名 (.png)');
      }
    } catch {
      onNotifyToast('导出电子签名失败，请重试');
    }
  };

  const handleCopyPhotoPng = async () => {
    if (!processed.dataUrl || !processed.hasInk) return;
    if (typeof navigator === 'undefined' || !navigator.clipboard?.write || typeof ClipboardItem === 'undefined') {
      onNotifyToast('当前环境不支持直接复制图片，请点击「导出透明 PNG」');
      return;
    }
    try {
      const res = await fetch(processed.dataUrl);
      const blob = await res.blob();
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      onNotifyToast('已复制透明电子签名图片，可直接粘贴到 Word / WPS');
    } catch {
      onNotifyToast('复制图片未授权，请改用「导出透明 PNG」');
    }
  };

  // Drawing pad helpers
  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = drawCanvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / Math.max(1, rect.width)) * canvas.width,
      y: ((e.clientY - rect.top) / Math.max(1, rect.height)) * canvas.height,
    };
  };

  const handlePadPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = drawCanvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    strokeHistoryRef.current.push(ctx.getImageData(0, 0, canvas.width, canvas.height));
    if (strokeHistoryRef.current.length > 20) strokeHistoryRef.current.shift();

    canvas.setPointerCapture(e.pointerId);
    isDrawingRef.current = true;

    const pt = getCanvasPoint(e);
    const inkHex = SIGNATURE_INK_OPTIONS.find((o) => o.id === drawInk)?.hex ?? '#111827';
    ctx.strokeStyle = inkHex;
    ctx.fillStyle = inkHex;
    ctx.lineWidth = drawWidth * 2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    ctx.lineTo(pt.x + 0.01, pt.y + 0.01);
    ctx.stroke();
  };

  const handlePadPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    const ctx = drawCanvasRef.current?.getContext('2d');
    if (!ctx) return;
    const pt = getCanvasPoint(e);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
  };

  const handlePadPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    drawCanvasRef.current?.releasePointerCapture(e.pointerId);
    setDrawStrokeCount((c) => c + 1);
  };

  const handlePadUndo = () => {
    const canvas = drawCanvasRef.current;
    const ctx = canvas?.getContext('2d');
    const prev = strokeHistoryRef.current.pop();
    if (!canvas || !ctx || !prev) return;
    ctx.putImageData(prev, 0, 0);
    setDrawStrokeCount((c) => Math.max(0, c - 1));
  };

  const handlePadClear = () => {
    const canvas = drawCanvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    strokeHistoryRef.current = [];
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setDrawStrokeCount(0);
  };

  const handleExportPadPng = async () => {
    const canvas = drawCanvasRef.current;
    if (!canvas) return;
    const cropped = cropTransparentCanvas(canvas, 18);
    if (!cropped.hasInk || !cropped.dataUrl) {
      onNotifyToast('画板为空，请先手写签名后再导出');
      return;
    }
    try {
      const status = await exportPngDataUrl(
        'comphub-hand-signature.png',
        cropped.dataUrl,
        '导出手写透明电子签名',
      );
      if (status === 'exported') {
        onNotifyToast(`已导出手写电子签名 (${cropped.width}×${cropped.height}px)`);
      }
    } catch {
      onNotifyToast('导出手写签名失败，请重试');
    }
  };

  return (
    <div className="space-y-4">
      <section className="glass-panel rounded-2xl p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-500/15 text-brand-700 dark:text-brand-300">
              <PenTool className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-50">
                图片转电子签名（透明底 PNG）
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                拍一张白纸手写签名照片，自动去除阴影与纸张底色、裁切白边并输出透明背景 PNG，可直接插入报名表 / Word / PDF。
              </p>
            </div>
          </div>

          <div className="glass-sub inline-flex rounded-xl p-1">
            <button
              type="button"
              onClick={() => setMode('photo')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                mode === 'photo'
                  ? 'glass-btn-primary'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
              }`}
            >
              照片提取签名
            </button>
            <button
              type="button"
              onClick={() => setMode('draw')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                mode === 'draw'
                  ? 'glass-btn-primary'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
              }`}
            >
              手写画板直签
            </button>
          </div>
        </div>

        <div className="mt-3 flex items-center gap-2 rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-3 py-2 text-[11px] text-emerald-900 dark:text-emerald-200">
          <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <span>
            离线本地处理：签名照片仅在你的设备内存 Canvas 中运算，<strong>不会上传到任何服务器</strong>。
          </span>
        </div>
      </section>

      {mode === 'photo' ? (
        <section className="glass-panel space-y-4 rounded-2xl p-4 sm:p-5">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={(e) => {
              loadPhotoFile(e.target.files?.[0]);
              e.target.value = '';
            }}
            className="hidden"
          />

          {imageReadySeq === 0 ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragActive(false);
                loadPhotoFile(e.dataTransfer.files?.[0]);
              }}
              onClick={() => fileInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-12 text-center transition-all ${
                dragActive
                  ? 'border-brand-500 bg-brand-500/10'
                  : 'border-slate-300/70 bg-white/40 hover:border-brand-400 hover:bg-white/60 dark:border-white/20 dark:bg-white/5 dark:hover:bg-white/10'
              }`}
            >
              <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-500/15 text-brand-700 dark:text-brand-300">
                <ImagePlus className="h-6 w-6" />
              </span>
              <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
                点击选择或拖入签名照片
              </p>
              <p className="mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400">
                建议在白纸上用黑色或蓝黑色水笔书写后拍照（有轻微阴影也支持自适应去除）
              </p>
            </div>
          ) : (
            <div className="grid gap-4 lg:grid-cols-12">
              {/* Preview Area */}
              <div className="space-y-2.5 lg:col-span-7">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-slate-700 dark:text-slate-200">
                      透明效果预览
                    </span>
                    {processed.hasInk && (
                      <span className="tabular-nums rounded-md bg-brand-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-brand-800 dark:text-brand-200">
                        {processed.width} × {processed.height} px
                      </span>
                    )}
                  </div>
                  <div className="glass-sub inline-flex rounded-lg p-0.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setPreviewPaper('checker')}
                      className={`rounded-md px-2 py-0.5 font-medium ${
                        previewPaper === 'checker'
                          ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      透明棋盘格
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewPaper('white')}
                      className={`rounded-md px-2 py-0.5 font-medium ${
                        previewPaper === 'white'
                          ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      白纸效果
                    </button>
                  </div>
                </div>

                <div
                  className={`flex min-h-[240px] items-center justify-center overflow-hidden rounded-2xl border border-slate-300/60 p-4 dark:border-white/15 ${
                    previewPaper === 'checker' ? 'signature-checkerboard' : 'bg-white'
                  }`}
                >
                  {processed.hasInk && processed.dataUrl ? (
                    <img
                      src={processed.dataUrl}
                      alt="提取后的透明电子签名预览"
                      className="max-h-72 max-w-full object-contain"
                    />
                  ) : (
                    <p className="text-xs font-medium text-slate-500">
                      未检测到明显笔迹，请尝试调低右侧「去底阈值」滑块。
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleExportPhotoPng()}
                    disabled={!processed.hasInk}
                    className="glass-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs disabled:opacity-45"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>导出透明 PNG</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopyPhotoPng()}
                    disabled={!processed.hasInk}
                    className="glass-pill-btn inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold disabled:opacity-45"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    <span>复制图片</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="glass-pill-btn ml-auto inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold"
                  >
                    <ImagePlus className="h-3.5 w-3.5" />
                    <span>换一张图</span>
                  </button>
                </div>
              </div>

              {/* Controls Area */}
              <div className="glass-sub space-y-3.5 rounded-2xl p-4 lg:col-span-5">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-100">
                    <Sparkles className="h-3.5 w-3.5 text-brand-600 dark:text-brand-400" />
                    精修参数
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setThreshold(DEFAULT_THRESHOLD);
                      setContrast(DEFAULT_CONTRAST);
                      setBolden(false);
                      setAutoCrop(true);
                      setInkColor('black');
                      setRotation(0);
                    }}
                    className="text-[11px] font-medium text-brand-700 hover:underline dark:text-brand-300"
                  >
                    恢复默认
                  </button>
                </div>

                {/* Ink color */}
                <div className="space-y-1.5">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    笔迹颜色
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {SIGNATURE_INK_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setInkColor(opt.id)}
                        className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold transition-all ${
                          inkColor === opt.id
                            ? 'border-brand-500 bg-brand-500/15 text-brand-900 dark:text-brand-100'
                            : 'border-slate-300/50 bg-white/60 text-slate-700 dark:border-white/15 dark:bg-white/5 dark:text-slate-200'
                        }`}
                      >
                        <span
                          className="h-3 w-3 rounded-full ring-1 ring-black/15"
                          style={{
                            background:
                              opt.id === 'original'
                                ? 'linear-gradient(135deg, #0f172a, #64748b, #cbd5e1)'
                                : opt.hex,
                          }}
                        />
                        <span>{opt.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Rotation */}
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    方向旋转（当前 {rotation}°）
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setRotation((r) => (((r + 270) % 360) as 0 | 90 | 180 | 270))
                      }
                      className="glass-pill-btn inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>左转 90°</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setRotation((r) => (((r + 90) % 360) as 0 | 90 | 180 | 270))
                      }
                      className="glass-pill-btn inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium"
                    >
                      <RotateCw className="h-3 w-3" />
                      <span>右转 90°</span>
                    </button>
                  </div>
                </div>

                {/* Threshold Slider */}
                <label className="block space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span className="font-semibold text-slate-700 dark:text-slate-200">
                      去底阈值（去掉纸张灰底/阴影）
                    </span>
                    <span className="tabular-nums font-bold text-brand-700 dark:text-brand-300">
                      {threshold}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={85}
                    step={1}
                    value={threshold}
                    onChange={(e) => setThreshold(Number(e.target.value))}
                    className="w-full accent-brand-600"
                  />
                </label>

                {/* Contrast Slider */}
                <label className="block space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span className="font-semibold text-slate-700 dark:text-slate-200">
                      笔迹加深锐度
                    </span>
                    <span className="tabular-nums font-bold text-brand-700 dark:text-brand-300">
                      {contrast.toFixed(1)}×
                    </span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={3}
                    step={0.1}
                    value={contrast}
                    onChange={(e) => setContrast(Number(e.target.value))}
                    className="w-full accent-brand-600"
                  />
                </label>

                {/* Toggles */}
                <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-slate-700 dark:text-slate-200">
                  <label className="inline-flex cursor-pointer items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={autoCrop}
                      onChange={(e) => setAutoCrop(e.target.checked)}
                      className="h-3.5 w-3.5 rounded accent-brand-600"
                    />
                    <span>自动裁切白边</span>
                  </label>
                  <label className="inline-flex cursor-pointer items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={bolden}
                      onChange={(e) => setBolden(e.target.checked)}
                      className="h-3.5 w-3.5 rounded accent-brand-600"
                    />
                    <span>笔画微加粗</span>
                  </label>
                </div>
              </div>
            </div>
          )}
        </section>
      ) : (
        <section className="glass-panel space-y-3.5 rounded-2xl p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {SIGNATURE_INK_OPTIONS.filter((o) => o.id !== 'original').map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setDrawInk(opt.id as Exclude<SignatureInkColor, 'original'>)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-[11px] font-semibold transition-all ${
                    drawInk === opt.id
                      ? 'border-brand-500 bg-brand-500/15 text-brand-900 dark:text-brand-100'
                      : 'border-slate-300/50 bg-white/60 text-slate-700 dark:border-white/15 dark:bg-white/5 dark:text-slate-200'
                  }`}
                >
                  <span
                    className="h-3 w-3 rounded-full"
                    style={{ backgroundColor: opt.hex }}
                  />
                  <span>{opt.label}</span>
                </button>
              ))}
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200">
              <span>笔锋粗细</span>
              <input
                type="range"
                min={2}
                max={8}
                step={1}
                value={drawWidth}
                onChange={(e) => setDrawWidth(Number(e.target.value))}
                className="w-24 accent-brand-600"
              />
            </label>
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-300/60 signature-checkerboard dark:border-white/15">
            <canvas
              ref={drawCanvasRef}
              width={960}
              height={420}
              onPointerDown={handlePadPointerDown}
              onPointerMove={handlePadPointerMove}
              onPointerUp={handlePadPointerUp}
              onPointerCancel={handlePadPointerUp}
              className="h-56 w-full cursor-crosshair touch-none sm:h-72"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handlePadUndo}
              disabled={drawStrokeCount === 0}
              className="glass-pill-btn inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold disabled:opacity-45"
            >
              <Undo2 className="h-3.5 w-3.5" />
              <span>撤销一笔</span>
            </button>
            <button
              type="button"
              onClick={handlePadClear}
              className="glass-pill-btn inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold"
            >
              <Eraser className="h-3.5 w-3.5" />
              <span>清空重写</span>
            </button>
            <button
              type="button"
              onClick={() => void handleExportPadPng()}
              className="glass-btn-primary ml-auto inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs"
            >
              <Download className="h-3.5 w-3.5" />
              <span>导出透明 PNG</span>
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
