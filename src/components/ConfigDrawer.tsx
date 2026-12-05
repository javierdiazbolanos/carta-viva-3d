import React, { useRef, useState } from 'react';
import { RotateCcw, Upload, X } from 'lucide-react';
import {
  ANIMATION_SPEEDS,
  AnimationSpeedId,
  BACKDROP_PRESETS,
  BackdropPresetId,
  EnvelopeConfig,
  LinerStyle,
  PAPER_BITMAP_PRESETS,
  PAPER_TONE_PRESETS,
  PrintStyle,
  WAX_PRESETS,
} from '../types/envelope';
import { PAPER_BITMAP_ASSET_URLS } from '../envelope/paperBitmapAssets';

interface ConfigDrawerProps {
  open: boolean;
  config: EnvelopeConfig;
  onChange: (patch: Partial<EnvelopeConfig>) => void;
  onResetDefaults: () => void;
  onTestSequence: () => void;
  onClose: () => void;
}

export function ConfigDrawer({
  open,
  config,
  onChange,
  onResetDefaults,
  onTestSequence,
  onClose,
}: ConfigDrawerProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [bitmapUrlInput, setBitmapUrlInput] = useState(
    config.paperBitmapPreset === 'custom' && !config.customPaperBitmapUrl.startsWith('data:')
      ? config.customPaperBitmapUrl
      : ''
  );

  if (!open) return null;

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onChange({
          paperBitmapPreset: 'custom',
          customPaperBitmapUrl: reader.result,
          customPaperBitmapName: file.name,
        });
      }
    };
    reader.readAsDataURL(file);
  };

  const handleApplyBitmapUrl = () => {
    const trimmed = bitmapUrlInput.trim();
    if (!trimmed) return;
    onChange({
      paperBitmapPreset: 'custom',
      customPaperBitmapUrl: trimmed,
      customPaperBitmapName: 'Bitmap desde URL',
    });
  };

  return (
    <aside
      aria-label="Parámetros del sobre 3D"
      className="fixed top-[57px] right-0 bottom-0 z-40 w-full max-w-[410px] bg-[#FAF9F6] border-l border-stone-200/90 shadow-2xl flex flex-col"
    >
      {/* Drawer Header */}
      <div className="px-5 py-4 border-b border-stone-200 flex items-center justify-between gap-3 shrink-0">
        <div>
          <h2 className="font-serif text-[22px] font-medium text-stone-900 leading-tight">
            Parámetros
          </h2>
          <p className="text-[12px] text-stone-500 mt-0.5">
            Ajustes en tiempo real sobre el modelo 3D y la tarjeta.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar panel de parámetros"
          className="p-2 text-stone-500 hover:text-stone-900 rounded-md hover:bg-stone-200/60 transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Scrollable Sections */}
      <div className="flex-1 overflow-y-auto px-5 py-5 space-y-7">
        {/* 1. Destinatario en el frente */}
        <section className="space-y-3.5">
          <div className="flex items-center justify-between">
            <h3 className="text-[12px] font-semibold tracking-wide text-stone-800 uppercase">
              01. Destinatario en el frente
            </h3>
            <label className="inline-flex items-center gap-2 text-xs text-stone-600 cursor-pointer">
              <input
                type="checkbox"
                checked={config.showRecipient}
                onChange={(e) => onChange({ showRecipient: e.target.checked })}
                className="accent-stone-900 w-3.5 h-3.5"
              />
              Mostrar
            </label>
          </div>

          {config.showRecipient && (
            <div className="space-y-3">
              <div>
                <label
                  htmlFor="cfg-sender-eyebrow"
                  className="block text-[11.5px] font-medium text-stone-600 mb-1"
                >
                  Encabezado remitente (arriba izq.)
                </label>
                <input
                  id="cfg-sender-eyebrow"
                  type="text"
                  value={config.senderEyebrow}
                  onChange={(e) => onChange({ senderEyebrow: e.target.value })}
                  className="w-full px-3 py-1.5 text-[13px] bg-white border border-stone-300/90 rounded-md text-stone-900 focus:outline-none focus:border-stone-900"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label
                    htmlFor="cfg-salutation"
                    className="block text-[11.5px] font-medium text-stone-600 mb-1"
                  >
                    Tratamiento
                  </label>
                  <input
                    id="cfg-salutation"
                    type="text"
                    value={config.recipientSalutation}
                    onChange={(e) => onChange({ recipientSalutation: e.target.value })}
                    className="w-full px-3 py-1.5 text-[13px] bg-white border border-stone-300/90 rounded-md text-stone-900 focus:outline-none focus:border-stone-900"
                  />
                </div>
                <div>
                  <label
                    htmlFor="cfg-courtesy"
                    className="block text-[11.5px] font-medium text-stone-600 mb-1"
                  >
                    Línea de cortesía
                  </label>
                  <input
                    id="cfg-courtesy"
                    type="text"
                    value={config.recipientCourtesy}
                    onChange={(e) => onChange({ recipientCourtesy: e.target.value })}
                    className="w-full px-3 py-1.5 text-[13px] bg-white border border-stone-300/90 rounded-md text-stone-900 focus:outline-none focus:border-stone-900"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="cfg-recipient-name"
                  className="block text-[11.5px] font-medium text-stone-600 mb-1"
                >
                  Nombre del invitado
                </label>
                <input
                  id="cfg-recipient-name"
                  type="text"
                  value={config.recipientName}
                  onChange={(e) => onChange({ recipientName: e.target.value })}
                  className="w-full px-3 py-1.5 text-[13px] bg-white border border-stone-300/90 rounded-md text-stone-900 focus:outline-none focus:border-stone-900"
                />
              </div>

              <div>
                <span className="block text-[11.5px] font-medium text-stone-600 mb-1.5">
                  Estilo de impresión
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'ink', label: 'Tinta carbón' },
                      { id: 'letterpress', label: 'Letterpress' },
                      { id: 'gold-foil', label: 'Foil dorado' },
                    ] as Array<{ id: PrintStyle; label: string }>
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onChange({ printStyle: item.id })}
                      className={`px-2 py-1.5 text-[11.5px] font-medium rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
                        config.printStyle === item.id
                          ? 'bg-stone-900 text-stone-50 border-stone-900'
                          : 'bg-white text-stone-700 border-stone-300/90 hover:border-stone-500'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-2 border-t border-stone-200/80 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11.5px] font-medium text-stone-700">
                    Estampilla postal 3D (escudo dorado)
                  </span>
                  <label className="inline-flex items-center gap-2 text-xs text-stone-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.showStamp}
                      onChange={(e) => onChange({ showStamp: e.target.checked })}
                      className="accent-stone-900 w-3.5 h-3.5"
                    />
                    Mostrar
                  </label>
                </div>

                {config.showStamp && (
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label
                        htmlFor="cfg-stamp-top"
                        className="block text-[11px] font-medium text-stone-500 mb-1"
                      >
                        Texto superior
                      </label>
                      <input
                        id="cfg-stamp-top"
                        type="text"
                        value={config.stampTopLabel}
                        onChange={(e) => onChange({ stampTopLabel: e.target.value })}
                        className="w-full px-2.5 py-1.5 text-[12.5px] bg-white border border-stone-300/90 rounded-md text-stone-900 focus:outline-none focus:border-stone-900"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="cfg-stamp-bottom"
                        className="block text-[11px] font-medium text-stone-500 mb-1"
                      >
                        Texto inferior
                      </label>
                      <input
                        id="cfg-stamp-bottom"
                        type="text"
                        value={config.stampBottomLabel}
                        onChange={(e) => onChange({ stampBottomLabel: e.target.value })}
                        className="w-full px-2.5 py-1.5 text-[12.5px] bg-white border border-stone-300/90 rounded-md text-stone-900 focus:outline-none focus:border-stone-900"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </section>

        <hr className="border-stone-200/90" />

        {/* 2. Papel, Textura Bitmap 3D y Forro Interior */}
        <section className="space-y-4">
          <h3 className="text-[12px] font-semibold tracking-wide text-stone-800 uppercase">
            02. Papel, textura bitmap 3D y forro
          </h3>

          {/* 10 Curated Luxury Paper Tones: 5 Light + 5 Dark */}
          <div className="space-y-3">
            <div>
              <span className="block text-[11px] font-medium text-stone-500 uppercase tracking-wider mb-1.5">
                Tonos claros (5)
              </span>
              <div className="grid grid-cols-5 gap-1.5">
                {PAPER_TONE_PRESETS.filter((t) => t.group === 'light').map((tone) => {
                  const active = config.paperTone === tone.id;
                  return (
                    <button
                      key={tone.id}
                      type="button"
                      onClick={() => onChange({ paperTone: tone.id })}
                      title={tone.label}
                      aria-label={tone.label}
                      aria-pressed={active}
                      className={`flex flex-col items-center gap-1 p-1.5 rounded-md border transition-colors cursor-pointer ${
                        active
                          ? 'border-stone-900 bg-stone-100'
                          : 'border-stone-200 hover:border-stone-400 bg-white'
                      }`}
                    >
                      <span
                        className="w-7 h-7 rounded-full border border-stone-300/90 shadow-inner"
                        style={{ backgroundColor: tone.hex }}
                      />
                      <span className="text-[10px] text-stone-700 leading-tight text-center truncate w-full">
                        {tone.shortLabel}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <span className="block text-[11px] font-medium text-stone-500 uppercase tracking-wider mb-1.5">
                Tonos oscuros (5)
              </span>
              <div className="grid grid-cols-5 gap-1.5">
                {PAPER_TONE_PRESETS.filter((t) => t.group === 'dark').map((tone) => {
                  const active = config.paperTone === tone.id;
                  return (
                    <button
                      key={tone.id}
                      type="button"
                      onClick={() => onChange({ paperTone: tone.id })}
                      title={tone.label}
                      aria-label={tone.label}
                      aria-pressed={active}
                      className={`flex flex-col items-center gap-1 p-1.5 rounded-md border transition-colors cursor-pointer ${
                        active
                          ? 'border-stone-900 bg-stone-100'
                          : 'border-stone-200 hover:border-stone-400 bg-white'
                      }`}
                    >
                      <span
                        className="w-7 h-7 rounded-full border border-stone-500/40 shadow-inner"
                        style={{ backgroundColor: tone.hex }}
                      />
                      <span className="text-[10px] text-stone-700 leading-tight text-center truncate w-full">
                        {tone.shortLabel}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 4 Distinct Seamless Photographic Paper Textures (2x2 Visual Picker) + Custom Upload */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="block text-[11.5px] font-medium text-stone-600">
                Textura de papel (patrón seamless)
              </span>
              {config.paperBitmapPreset === 'custom' && (
                <span className="text-[10.5px] font-medium text-stone-600 truncate max-w-[140px]">
                  {config.customPaperBitmapName || 'Personalizado'}
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              {PAPER_BITMAP_PRESETS.map((p) => {
                const active = config.paperBitmapPreset === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onChange({ paperBitmapPreset: p.id })}
                    aria-pressed={active}
                    className={`group flex items-center gap-2.5 p-2 rounded-md border text-left transition-colors cursor-pointer ${
                      active
                        ? 'border-stone-900 bg-stone-100/90'
                        : 'border-stone-200/90 hover:border-stone-400 bg-white'
                    }`}
                  >
                    <img
                      src={PAPER_BITMAP_ASSET_URLS[p.id]}
                      alt={p.label}
                      referrerPolicy="no-referrer"
                      className="w-11 h-11 rounded object-cover border border-stone-300/80 shrink-0"
                    />
                    <div className="min-w-0">
                      <span className="block text-[11.5px] font-semibold text-stone-900 leading-tight truncate">
                        {p.shortLabel}
                      </span>
                      <span className="block text-[10px] text-stone-500 leading-snug mt-0.5 line-clamp-2">
                        {p.description}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleFileUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11.5px] font-medium bg-white border border-stone-300/90 rounded-md text-stone-700 hover:border-stone-600 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                Subir PNG/JPG
              </button>
              <input
                type="url"
                placeholder="o pegar URL de bitmap..."
                value={bitmapUrlInput}
                onChange={(e) => setBitmapUrlInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleApplyBitmapUrl();
                  }
                }}
                aria-label="URL de bitmap de papel personalizado"
                className="flex-1 min-w-0 px-2.5 py-1.5 text-[12px] bg-white border border-stone-300/90 rounded-md text-stone-800 placeholder:text-stone-400 focus:outline-none focus:border-stone-900"
              />
              {bitmapUrlInput.trim() && (
                <button
                  type="button"
                  onClick={handleApplyBitmapUrl}
                  className="px-2.5 py-1.5 text-[11.5px] font-medium bg-stone-900 text-stone-50 rounded-md hover:bg-stone-800 whitespace-nowrap cursor-pointer"
                >
                  Usar
                </button>
              )}
            </div>
          </div>

          {/* 3 Real-Time PBR Sliders */}
          <div className="space-y-3 pt-1">
            <div>
              <div className="flex items-center justify-between text-[11.5px] mb-1">
                <label htmlFor="cfg-normal-scale" className="font-medium text-stone-600">
                  Profundidad de relieve 3D (volumen y sombras)
                </label>
                <span className="font-mono text-stone-700 tabular-nums">{config.normalScale}%</span>
              </div>
              <input
                id="cfg-normal-scale"
                type="range"
                min={0}
                max={100}
                step={1}
                value={config.normalScale}
                onChange={(e) => onChange({ normalScale: Number(e.target.value) })}
                className="w-full editorial-range"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-[11.5px] mb-1">
                <label htmlFor="cfg-grain-opacity" className="font-medium text-stone-600">
                  Intensidad de textura
                </label>
                <span className="font-mono text-stone-700 tabular-nums">
                  {config.paperGrainOpacity}%
                </span>
              </div>
              <input
                id="cfg-grain-opacity"
                type="range"
                min={25}
                max={100}
                step={1}
                value={config.paperGrainOpacity}
                onChange={(e) => onChange({ paperGrainOpacity: Number(e.target.value) })}
                className="w-full editorial-range"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-[11.5px] mb-1">
                <label htmlFor="cfg-grain-scale" className="font-medium text-stone-600">
                  Escala del grano
                </label>
                <span className="font-mono text-stone-700 tabular-nums">
                  {config.paperTextureScale.toFixed(2)}×
                </span>
              </div>
              <input
                id="cfg-grain-scale"
                type="range"
                min={0.5}
                max={2.4}
                step={0.05}
                value={config.paperTextureScale}
                onChange={(e) => onChange({ paperTextureScale: Number(e.target.value) })}
                className="w-full editorial-range"
              />
            </div>
          </div>

          {/* Inner Liner */}
          <div>
            <span className="block text-[11.5px] font-medium text-stone-600 mb-1.5">
              Forro interior
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'botanical', label: 'Botánico' },
                  { id: 'champagne', label: 'Champán' },
                  { id: 'plain', label: 'Papel liso' },
                ] as Array<{ id: LinerStyle; label: string }>
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onChange({ linerStyle: item.id })}
                  className={`px-2 py-1.5 text-[11.5px] font-medium rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
                    config.linerStyle === item.id
                      ? 'bg-stone-900 text-stone-50 border-stone-900'
                      : 'bg-white text-stone-700 border-stone-300/90 hover:border-stone-500'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </section>

        <hr className="border-stone-200/90" />

        {/* 3. Sello de Cera 3D */}
        <section className="space-y-3.5">
          <div className="flex items-center justify-between">
            <h3 className="text-[12px] font-semibold tracking-wide text-stone-800 uppercase">
              03. Sello de cera 3D
            </h3>
            <label className="inline-flex items-center gap-2 text-xs text-stone-600 cursor-pointer">
              <input
                type="checkbox"
                checked={config.showWaxSeal}
                onChange={(e) => onChange({ showWaxSeal: e.target.checked })}
                className="accent-stone-900 w-3.5 h-3.5"
              />
              Mostrar
            </label>
          </div>

          {config.showWaxSeal && (
            <div className="space-y-3">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label
                    htmlFor="cfg-wax-initials"
                    className="text-[11.5px] font-medium text-stone-600"
                  >
                    Iniciales grabadas
                  </label>
                  <span className="text-[11px] font-mono text-stone-400 tabular-nums">
                    {config.waxInitials.length}/7
                  </span>
                </div>
                <input
                  id="cfg-wax-initials"
                  type="text"
                  maxLength={7}
                  value={config.waxInitials}
                  onChange={(e) => onChange({ waxInitials: e.target.value.slice(0, 7) })}
                  className="w-full px-3 py-1.5 text-[13px] bg-white border border-stone-300/90 rounded-md text-stone-900 focus:outline-none focus:border-stone-900"
                />
              </div>

              <div>
                <span className="block text-[11.5px] font-medium text-stone-600 mb-2">
                  Lacre artesanal
                </span>
                <div className="flex items-center gap-2 flex-wrap">
                  {WAX_PRESETS.map((preset) => {
                    const active = config.waxColor.toLowerCase() === preset.hex.toLowerCase();
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => onChange({ waxColor: preset.hex })}
                        title={preset.label}
                        aria-label={preset.label}
                        aria-pressed={active}
                        className={`w-8 h-8 rounded-full border-2 transition-transform cursor-pointer ${
                          active
                            ? 'border-stone-900 scale-110'
                            : 'border-stone-300/80 hover:scale-105'
                        }`}
                        style={{ backgroundColor: preset.hex }}
                      />
                    );
                  })}
                  <label className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white border border-stone-300/90 rounded-md text-[11.5px] text-stone-600 cursor-pointer">
                    <input
                      type="color"
                      aria-label="Color de cera personalizado"
                      value={config.waxColor}
                      onChange={(e) => onChange({ waxColor: e.target.value })}
                      className="w-4 h-4 border-0 bg-transparent p-0 cursor-pointer"
                    />
                    <span className="font-mono uppercase">{config.waxColor}</span>
                  </label>
                </div>
              </div>
            </div>
          )}
        </section>

        <hr className="border-stone-200/90" />

        {/* 4. Fondo / Superficie del Escenario */}
        <section className="space-y-3">
          <h3 className="text-[12px] font-semibold tracking-wide text-stone-800 uppercase">
            04. Superficie del escenario
          </h3>

          <div className="grid grid-cols-2 gap-1.5">
            {[
              ...BACKDROP_PRESETS.map((b) => ({ id: b.id as BackdropPresetId, label: b.label })),
              { id: 'solid' as BackdropPresetId, label: 'Color sólido' },
              { id: 'image-url' as BackdropPresetId, label: 'URL de imagen' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onChange({ backdropPreset: item.id })}
                className={`px-2.5 py-1.5 text-[11.5px] font-medium rounded-md border text-left transition-colors whitespace-nowrap truncate cursor-pointer ${
                  config.backdropPreset === item.id
                    ? 'bg-stone-900 text-stone-50 border-stone-900'
                    : 'bg-white text-stone-700 border-stone-300/90 hover:border-stone-500'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {config.backdropPreset === 'solid' && (
            <label className="flex items-center justify-between px-3 py-2 bg-white border border-stone-300/90 rounded-md text-xs text-stone-700">
              <span>Color de fondo sólido</span>
              <span className="inline-flex items-center gap-2">
                <span className="font-mono uppercase text-stone-500">
                  {config.backdropSolidColor}
                </span>
                <input
                  type="color"
                  aria-label="Seleccionar color de fondo sólido"
                  value={config.backdropSolidColor}
                  onChange={(e) => onChange({ backdropSolidColor: e.target.value })}
                  className="w-5 h-5 border-0 bg-transparent cursor-pointer"
                />
              </span>
            </label>
          )}

          {config.backdropPreset === 'image-url' && (
            <div>
              <label
                htmlFor="cfg-bg-url"
                className="block text-[11.5px] font-medium text-stone-600 mb-1"
              >
                URL de imagen de superficie
              </label>
              <input
                id="cfg-bg-url"
                type="url"
                placeholder="https://..."
                value={config.backdropImageUrl}
                onChange={(e) => onChange({ backdropImageUrl: e.target.value })}
                className="w-full px-3 py-1.5 text-[12.5px] bg-white border border-stone-300/90 rounded-md text-stone-900 focus:outline-none focus:border-stone-900"
              />
            </div>
          )}
        </section>

        <hr className="border-stone-200/90" />

        {/* 5. Animación y Encabezado de la Hoja */}
        <section className="space-y-3.5 pb-2">
          <h3 className="text-[12px] font-semibold tracking-wide text-stone-800 uppercase">
            05. Animación y encabezado de la hoja
          </h3>

          <div>
            <span className="block text-[11.5px] font-medium text-stone-600 mb-1.5">
              Velocidad de coreografía
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {(['slow', 'organic', 'brisk'] as AnimationSpeedId[]).map((speedId) => (
                <button
                  key={speedId}
                  type="button"
                  onClick={() => onChange({ speed: speedId })}
                  className={`px-2 py-1.5 text-[11.5px] font-medium rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
                    config.speed === speedId
                      ? 'bg-stone-900 text-stone-50 border-stone-900'
                      : 'bg-white text-stone-700 border-stone-300/90 hover:border-stone-500'
                  }`}
                >
                  {ANIMATION_SPEEDS[speedId].label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="block text-[11.5px] font-medium text-stone-600 mb-1.5">
              Disparador de apertura
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => onChange({ triggerMode: 'click' })}
                className={`px-2.5 py-1.5 text-[11.5px] font-medium rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
                  config.triggerMode === 'click'
                    ? 'bg-stone-900 text-stone-50 border-stone-900'
                    : 'bg-white text-stone-700 border-stone-300/90 hover:border-stone-500'
                }`}
              >
                Al hacer clic
              </button>
              <button
                type="button"
                onClick={() => onChange({ triggerMode: 'auto' })}
                className={`px-2.5 py-1.5 text-[11.5px] font-medium rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
                  config.triggerMode === 'auto'
                    ? 'bg-stone-900 text-stone-50 border-stone-900'
                    : 'bg-white text-stone-700 border-stone-300/90 hover:border-stone-500'
                }`}
              >
                Automática
              </button>
            </div>
          </div>

          <div>
            <label
              htmlFor="cfg-inv-title"
              className="block text-[11.5px] font-medium text-stone-600 mb-1"
            >
              Título de la tarjeta y formulario
            </label>
            <input
              id="cfg-inv-title"
              type="text"
              value={config.invitationTitle}
              onChange={(e) => onChange({ invitationTitle: e.target.value })}
              className="w-full px-3 py-1.5 text-[13px] bg-white border border-stone-300/90 rounded-md text-stone-900 focus:outline-none focus:border-stone-900"
            />
          </div>

          <div>
            <label
              htmlFor="cfg-inv-subtitle"
              className="block text-[11.5px] font-medium text-stone-600 mb-1"
            >
              Subtítulo de lugar y ciudad
            </label>
            <input
              id="cfg-inv-subtitle"
              type="text"
              value={config.invitationSubtitle}
              onChange={(e) => onChange({ invitationSubtitle: e.target.value })}
              className="w-full px-3 py-1.5 text-[13px] bg-white border border-stone-300/90 rounded-md text-stone-900 focus:outline-none focus:border-stone-900"
            />
          </div>
        </section>
      </div>

      {/* Drawer Footer */}
      <div className="px-5 py-3.5 border-t border-stone-200 bg-[#F5F2EB] flex items-center justify-between gap-3 shrink-0">
        <button
          type="button"
          onClick={onResetDefaults}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-stone-700 hover:text-stone-900 border border-stone-300/90 bg-white rounded-md hover:border-stone-500 transition-colors whitespace-nowrap cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Restablecer
        </button>

        <button
          type="button"
          onClick={onTestSequence}
          className="flex-1 px-4 py-2 text-xs font-medium bg-stone-900 text-stone-50 rounded-md hover:bg-stone-800 transition-colors whitespace-nowrap cursor-pointer"
        >
          Probar secuencia
        </button>
      </div>
    </aside>
  );
}
