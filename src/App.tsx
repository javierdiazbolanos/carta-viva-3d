import { useCallback, useMemo, useRef, useState } from 'react';
import { CodeExportModal } from './components/CodeExportModal';
import { ConfigDrawer } from './components/ConfigDrawer';
import { DemoRsvpForm } from './components/DemoRsvpForm';
import { EnvelopeReveal3D, EnvelopeReveal3DHandle } from './components/EnvelopeReveal3D';
import { ActiveNavView, TopBar } from './components/TopBar';
import {
  DEFAULT_ENVELOPE_CONFIG,
  EnvelopeConfig,
  EnvelopePhase,
} from './types/envelope';

export default function App() {
  const initialRevealed = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('autostart') === '1';
  }, []);

  const [config, setConfig] = useState<EnvelopeConfig>(DEFAULT_ENVELOPE_CONFIG);
  const [phase, setPhase] = useState<EnvelopePhase>(
    initialRevealed ? 'revealed' : 'front-idle'
  );
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [codeModalOpen, setCodeModalOpen] = useState(false);
  const [paperGrainDataUrl, setPaperGrainDataUrl] = useState<string | undefined>(undefined);

  const envelopeRef = useRef<EnvelopeReveal3DHandle | null>(null);

  const activeNav: ActiveNavView = codeModalOpen
    ? 'code'
    : drawerOpen
      ? 'params'
      : 'preview';

  const handleSelectNav = useCallback((nav: ActiveNavView) => {
    if (nav === 'preview') {
      setDrawerOpen(false);
      setCodeModalOpen(false);
    } else if (nav === 'params') {
      setCodeModalOpen(false);
      setDrawerOpen((open) => !open);
    } else {
      setDrawerOpen(false);
      setCodeModalOpen(true);
    }
  }, []);

  const handleResetToFront = useCallback(() => {
    setCodeModalOpen(false);
    envelopeRef.current?.reset();
  }, []);

  const handlePrimaryAction = useCallback(() => {
    if (phase === 'front-idle') {
      envelopeRef.current?.flip();
    } else if (phase === 'back-sealed') {
      envelopeRef.current?.breakAndOpen();
    } else {
      envelopeRef.current?.reset();
    }
  }, [phase]);

  const handleConfigChange = useCallback((patch: Partial<EnvelopeConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleResetDefaults = useCallback(() => {
    setConfig(DEFAULT_ENVELOPE_CONFIG);
  }, []);

  const handleTestSequence = useCallback(() => {
    setDrawerOpen(false);
    envelopeRef.current?.reset();
  }, []);

  return (
    <div className="min-h-screen">
      <TopBar
        phase={phase}
        activeNav={activeNav}
        onSelectNav={handleSelectNav}
        onResetToFront={handleResetToFront}
        onPrimaryAction={handlePrimaryAction}
      />

      <EnvelopeReveal3D
        ref={envelopeRef}
        config={config}
        initialRevealed={initialRevealed}
        onPhaseChange={setPhase}
        onPaperGrainReady={setPaperGrainDataUrl}
      >
        <DemoRsvpForm
          eyebrow={config.invitationEyebrow}
          title={config.invitationTitle}
          subtitle={config.invitationSubtitle}
          paperGrainDataUrl={paperGrainDataUrl}
          onReplayEnvelope={handleResetToFront}
        />
      </EnvelopeReveal3D>

      <ConfigDrawer
        open={drawerOpen}
        config={config}
        onChange={handleConfigChange}
        onResetDefaults={handleResetDefaults}
        onTestSequence={handleTestSequence}
        onClose={() => setDrawerOpen(false)}
      />

      <CodeExportModal
        open={codeModalOpen}
        config={config}
        onClose={() => setCodeModalOpen(false)}
      />
    </div>
  );
}
