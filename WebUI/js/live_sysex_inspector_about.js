/**
 * AboutDialog compartido (@abdsynths/shared/components) para ABDEep.
 */
import { AboutDialog, createAboutDialog } from '@abdsynths/shared/components';

let _aboutDialogInstance = null;

export function getAboutDialog() {
  if (!_aboutDialogInstance && typeof document !== 'undefined') {
    _aboutDialogInstance = createAboutDialog({
      id: 'about-modal-backdrop',
      appName: 'ABD Eep',
      subtitle: 'Polyphonic Synthesizer & Hardware Controller — Native / Web',
      description: 'Controlador y editor avanzado unificado compatible con sintetizadores de hardware de la serie Behringer DeepMind y motor DSP TPT ZDF + PolyBLEP.',
      version: '0.2.35',
      buildNumber: 100,
      repo: 'ajabadia/ABDEep',
      manualUrl: 'https://github.com/ajabadia/ABDEep#readme',
      getJuceBackend: () => (typeof window !== 'undefined' && typeof window.getJuceBackend === 'function')
        ? window.getJuceBackend()
        : null,
    });

    if (typeof window !== 'undefined' && window.juce && typeof window.juce.getBuildInfo === 'function') {
      try {
        const res = window.juce.getBuildInfo();
        if (res && typeof res.then === 'function') {
          res.then((info) => {
            if (!info || !_aboutDialogInstance) {return;}
            if (info.version) {
              _aboutDialogInstance.options.version = String(info.version);
              if (_aboutDialogInstance.versionTextEl) {
                const v = String(info.version);
                _aboutDialogInstance.versionTextEl.textContent = v.startsWith('v') ? v : `v${v}`;
              }
            }
            if (info.buildNumber !== undefined && _aboutDialogInstance.rootEl) {
              _aboutDialogInstance.options.buildNumber = info.buildNumber;
              const buildEl = _aboutDialogInstance.rootEl.querySelector('.abd-about-build');
              if (buildEl) {
                buildEl.textContent = `Build #${info.buildNumber}${info.buildTimestamp ? ` (${info.buildTimestamp})` : ''}`;
              }
            }
          }).catch(() => {});
        }
      } catch (_) { /* ignore */ }
    }
  }
  return _aboutDialogInstance;
}

export function openAboutDialog(triggerCheck = false) {
  const dlg = getAboutDialog();
  if (!dlg) {return null;}
  if (dlg.rootEl) {
    dlg.rootEl.classList.remove('modal-backdrop');
    dlg.rootEl.classList.add('modal-overlay', 'abd-about-overlay');
    dlg.rootEl.style.removeProperty('display');
  }
  dlg.open();
  if (triggerCheck) {
    dlg.checkForUpdates();
  }
  return dlg;
}

export { AboutDialog, createAboutDialog };
