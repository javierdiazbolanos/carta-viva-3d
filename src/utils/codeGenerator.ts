import { EnvelopeConfig, getPaperTonePreset } from '../types/envelope';

function escapeSingleQuote(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

export function generateReactSnippet(config: EnvelopeConfig): string {
  const paper = getPaperTonePreset(config.paperTone);
  const lines = [
    `import { EnvelopeReveal3D } from './components/EnvelopeReveal3D';`,
    `import { DemoRsvpForm } from './components/DemoRsvpForm';`,
    ``,
    `export function InvitacionBoda() {`,
    `  return (`,
    `    <EnvelopeReveal3D`,
    `      config={{`,
    `        showRecipient: ${config.showRecipient},`,
    `        recipientSalutation: '${escapeSingleQuote(config.recipientSalutation)}',`,
    `        recipientName: '${escapeSingleQuote(config.recipientName)}',`,
    `        recipientCourtesy: '${escapeSingleQuote(config.recipientCourtesy)}',`,
    `        printStyle: '${config.printStyle}',`,
    `        paperTone: '${config.paperTone}', // ${paper.hex}`,
    `        paperBitmapPreset: '${config.paperBitmapPreset}',`,
    `        normalScale: ${config.normalScale},`,
    `        paperGrainOpacity: ${config.paperGrainOpacity},`,
    `        paperTextureScale: ${config.paperTextureScale},`,
    `        linerStyle: '${config.linerStyle}',`,
    `        showWaxSeal: ${config.showWaxSeal},`,
    `        waxInitials: '${escapeSingleQuote(config.waxInitials)}',`,
    `        waxColor: '${config.waxColor}',`,
    `        backdropPreset: '${config.backdropPreset}',`,
    `        speed: '${config.speed}',`,
    `        triggerMode: '${config.triggerMode}',`,
    `        removeEnvelopeAfterReveal: ${config.removeEnvelopeAfterReveal},`,
    `        invitationEyebrow: '${escapeSingleQuote(config.invitationEyebrow)}',`,
    `        invitationTitle: '${escapeSingleQuote(config.invitationTitle)}',`,
    `        invitationSubtitle: '${escapeSingleQuote(config.invitationSubtitle)}',`,
    `      }}`,
    `    >`,
    `      <DemoRsvpForm`,
    `        eyebrow="${escapeSingleQuote(config.invitationEyebrow)}"`,
    `        title="${escapeSingleQuote(config.invitationTitle)}"`,
    `        subtitle="${escapeSingleQuote(config.invitationSubtitle)}"`,
    `      />`,
    `    </EnvelopeReveal3D>`,
    `  );`,
    `}`,
  ];
  return lines.join('\n');
}

export function generateHtmlSnippet(config: EnvelopeConfig): string {
  const paper = getPaperTonePreset(config.paperTone);
  const lines = [
    `<div id="cartaviva-stage" style="position: fixed; inset: 0;"></div>`,
    ``,
    `<script type="module">`,
    `  import { Envelope3DScene } from './envelope/Envelope3DScene.js';`,
    ``,
    `  const mount = document.getElementById('cartaviva-stage');`,
    `  const scene = new Envelope3DScene(mount, {`,
    `    showRecipient: ${config.showRecipient},`,
    `    recipientSalutation: '${escapeSingleQuote(config.recipientSalutation)}',`,
    `    recipientName: '${escapeSingleQuote(config.recipientName)}',`,
    `    recipientCourtesy: '${escapeSingleQuote(config.recipientCourtesy)}',`,
    `    printStyle: '${config.printStyle}',`,
    `    paperTone: '${config.paperTone}', // ${paper.hex}`,
    `    paperBitmapPreset: '${config.paperBitmapPreset}',`,
    `    normalScale: ${config.normalScale},`,
    `    paperGrainOpacity: ${config.paperGrainOpacity},`,
    `    paperTextureScale: ${config.paperTextureScale},`,
    `    linerStyle: '${config.linerStyle}',`,
    `    showWaxSeal: ${config.showWaxSeal},`,
    `    waxInitials: '${escapeSingleQuote(config.waxInitials)}',`,
    `    waxColor: '${config.waxColor}',`,
    `    backdropPreset: '${config.backdropPreset}',`,
    `    speed: '${config.speed}',`,
    `    triggerMode: '${config.triggerMode}',`,
    `    invitationTitle: '${escapeSingleQuote(config.invitationTitle)}',`,
    `    invitationSubtitle: '${escapeSingleQuote(config.invitationSubtitle)}',`,
    `  }, {`,
    `    onPhaseChange: (phase) => {`,
    `      if (phase === 'revealed') {`,
    `        document.getElementById('rsvp-form').hidden = false;`,
    `        scene.dispose();`,
    `      }`,
    `    }`,
    `  });`,
    `</script>`,
  ];
  return lines.join('\n');
}
