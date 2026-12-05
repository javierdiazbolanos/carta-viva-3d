import { EnvelopePhase } from '../types/envelope';

export type ActiveNavView = 'preview' | 'params' | 'code';

interface TopBarProps {
  phase: EnvelopePhase;
  activeNav: ActiveNavView;
  onSelectNav: (nav: ActiveNavView) => void;
  onResetToFront: () => void;
  onPrimaryAction: () => void;
}

export function TopBar({
  phase,
  activeNav,
  onSelectNav,
  onResetToFront,
  onPrimaryAction,
}: TopBarProps) {
  const primaryLabelDesktop =
    phase === 'front-idle'
      ? 'Voltear sobre'
      : phase === 'back-sealed'
        ? 'Romper sello y abrir'
        : 'Repetir sobre';

  const primaryLabelMobile =
    phase === 'front-idle'
      ? 'Voltear'
      : phase === 'back-sealed'
        ? 'Abrir'
        : 'Repetir';

  const primaryDisabled =
    phase === 'flipping' || phase === 'breaking-seal' || phase === 'opening' || phase === 'emerging';

  return (
    <header className="fixed top-0 inset-x-0 z-40 h-[57px] bg-[#FAF9F6]/96 border-b border-stone-200/90">
      <div className="h-full max-w-[1440px] mx-auto px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-8">
        {/* Zone 1: Editorial Wordmark */}
        <button
          type="button"
          onClick={onResetToFront}
          className="font-serif text-[19px] sm:text-[23px] font-medium tracking-[-0.01em] text-stone-900 hover:text-stone-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-stone-900"
          aria-label="CartaViva — Reiniciar sobre al frente"
        >
          CartaViva
        </button>

        {/* Zone 2: Clean Single-Line Navigation */}
        <nav aria-label="Navegación principal" className="flex items-center gap-3 sm:gap-7">
          {(
            [
              { id: 'preview', label: 'Vista previa' },
              { id: 'params', label: 'Parámetros' },
              { id: 'code', label: 'Código' },
            ] as Array<{ id: ActiveNavView; label: string }>
          ).map((item) => {
            const isActive = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectNav(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative py-1.5 text-[11.5px] sm:text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-stone-900 ${
                  isActive
                    ? 'text-stone-900'
                    : 'text-stone-500 hover:text-stone-900'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-[15px] h-[1.5px] bg-stone-900"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single Contextual Primary CTA */}
        <div className="shrink-0">
          <button
            type="button"
            onClick={onPrimaryAction}
            disabled={primaryDisabled}
            aria-label={primaryLabelDesktop}
            className="px-3 sm:px-4 py-1.5 sm:py-2 text-[11.5px] sm:text-[12.5px] font-medium bg-stone-900 text-stone-50 rounded-md hover:bg-stone-800 disabled:opacity-55 disabled:cursor-wait transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-900"
          >
            <span className="hidden sm:inline">{primaryLabelDesktop}</span>
            <span className="sm:hidden">{primaryLabelMobile}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
