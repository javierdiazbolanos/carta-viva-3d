import { useState } from 'react';
import { Check, Copy, X } from 'lucide-react';
import {
  ANIMATION_SPEEDS,
  EnvelopeConfig,
  getBackdropPreset,
  getPaperTonePreset,
  PAPER_BITMAP_PRESETS,
} from '../types/envelope';
import { generateHtmlSnippet, generateReactSnippet } from '../utils/codeGenerator';

interface CodeExportModalProps {
  open: boolean;
  config: EnvelopeConfig;
  onClose: () => void;
}

export function CodeExportModal({ open, config, onClose }: CodeExportModalProps) {
  const [tab, setTab] = useState<'react' | 'html'>('react');
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const snippet = tab === 'react' ? generateReactSnippet(config) : generateHtmlSnippet(config);
  const paper = getPaperTonePreset(config.paperTone);
  const bitmapLabel =
    config.paperBitmapPreset === 'custom'
      ? config.customPaperBitmapName || 'Bitmap personalizado'
      : PAPER_BITMAP_PRESETS.find((b) => b.id === config.paperBitmapPreset)?.label ??
        'Algodón 350g';
  const backdropLabel =
    config.backdropPreset === 'solid'
      ? `Color sólido (${config.backdropSolidColor})`
      : config.backdropPreset === 'image-url'
        ? 'URL de imagen'
        : getBackdropPreset(config.backdropPreset).label;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(snippet);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback copy via temporary textarea
      const ta = document.createElement('textarea');
      ta.value = snippet;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  };

  const summaryRows: Array<[string, string]> = [
    ['Tono de papel', `${paper.label} (${paper.hex})`],
    ['Textura bitmap PBR', `${bitmapLabel} · Relieve ${config.normalScale}% · Grano ${config.paperGrainOpacity}%`],
    ['Forro interior', config.linerStyle === 'botanical' ? 'Botánico' : config.linerStyle === 'champagne' ? 'Champán' : 'Papel liso'],
    ['Sello de cera 3D', config.showWaxSeal ? `${config.waxInitials || 'S & M'} (${config.waxColor})` : 'Oculto'],
    ['Superficie del escenario', backdropLabel],
    ['Velocidad y disparo', `${ANIMATION_SPEEDS[config.speed].label} · ${config.triggerMode === 'click' ? 'Al hacer clic' : 'Automática'}`],
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="code-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[780px] max-h-[88vh] flex flex-col bg-[#FAF9F6] border border-stone-300/90 rounded-lg shadow-xl overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-stone-200 flex items-center justify-between gap-4">
          <div>
            <h2 id="code-modal-title" className="font-serif text-2xl font-medium text-stone-900">
              Código de integración
            </h2>
            <p className="text-xs text-stone-500 mt-0.5">
              Generado dinámicamente con tus parámetros actuales de papel 3D, sello y tipografía.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ventana de código"
            className="p-2 text-stone-500 hover:text-stone-900 rounded-md hover:bg-stone-200/60 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs & Copy CTA */}
        <div className="px-6 py-3 border-b border-stone-200 bg-stone-100/60 flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-1 p-1 bg-stone-200/70 rounded-md" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'react'}
              onClick={() => setTab('react')}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                tab === 'react'
                  ? 'bg-[#FAF9F6] text-stone-900 shadow-xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              React / TypeScript
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'html'}
              onClick={() => setTab('html')}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                tab === 'html'
                  ? 'bg-[#FAF9F6] text-stone-900 shadow-xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              HTML / JavaScript
            </button>
          </div>

          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-medium bg-stone-900 text-stone-50 rounded-md hover:bg-stone-800 transition-colors whitespace-nowrap cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5" />
                Código copiado
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                Copiar código
              </>
            )}
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="overflow-y-auto p-6 space-y-6">
          <pre className="p-4 bg-stone-900 text-stone-100 rounded-md text-[12px] leading-relaxed font-mono overflow-x-auto">
            <code>{snippet}</code>
          </pre>

          <div>
            <h3 className="text-xs font-semibold text-stone-800 tracking-wide uppercase mb-3">
              Parámetros activos
            </h3>
            <div className="border border-stone-200 rounded-md overflow-hidden bg-white">
              <table className="w-full text-left border-collapse text-xs">
                <tbody>
                  {summaryRows.map(([label, val], idx) => (
                    <tr
                      key={label}
                      className={idx < summaryRows.length - 1 ? 'border-b border-stone-100' : ''}
                    >
                      <th className="py-2.5 px-3.5 font-medium text-stone-500 w-44">{label}</th>
                      <td className="py-2.5 px-3.5 text-stone-800 font-mono text-[11.5px] tabular-nums">
                        {val}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
