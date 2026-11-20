/**
 * @purpose Data constants and helpers for the SysEx dump viewer.
 * @purpose_en Dump viewer data: region colors, tooltip formatting.
 */

const DUMP_REGION_COLORS = {
  'LFO1':     { bg: 'var(--dump-reg-lfo-bg)',     fg: 'var(--dump-reg-lfo-fg)' },
  'LFO2':     { bg: 'var(--dump-reg-lfo-bg)',     fg: 'var(--dump-reg-lfo-fg)' },
  'OSC1':     { bg: 'var(--dump-reg-osc-bg)',     fg: 'var(--dump-reg-osc-fg)' },
  'OSC2':     { bg: 'var(--dump-reg-osc-bg)',     fg: 'var(--dump-reg-osc-fg)' },
  'OSC':      { bg: 'var(--dump-reg-osc-bg)',     fg: 'var(--dump-reg-osc-fg)' },
  'Noise':    { bg: 'var(--dump-reg-noise-bg)',   fg: 'var(--dump-reg-noise-fg)' },
  'Porta':    { bg: 'var(--dump-reg-porta-bg)',   fg: 'var(--dump-reg-porta-fg)' },
  'Pitch':    { bg: 'var(--dump-reg-porta-bg)',   fg: 'var(--dump-reg-porta-fg)' },
  'VCF':      { bg: 'var(--dump-reg-vcf-bg)',     fg: 'var(--dump-reg-vcf-fg)' },
  'HPF':      { bg: 'var(--dump-reg-vcf-bg)',     fg: 'var(--dump-reg-vcf-fg)' },
  'ENV1':     { bg: 'var(--dump-reg-env-bg)',     fg: 'var(--dump-reg-env-fg)' },
  'ENV2':     { bg: 'var(--dump-reg-env-bg)',     fg: 'var(--dump-reg-env-fg)' },
  'ENV3':     { bg: 'var(--dump-reg-env-bg)',     fg: 'var(--dump-reg-env-fg)' },
  'VCA':      { bg: 'var(--dump-reg-vca-bg)',     fg: 'var(--dump-reg-vca-fg)' },
  'Voice':    { bg: 'var(--dump-reg-voice-bg)',   fg: 'var(--dump-reg-voice-fg)' },
  'ModMat':   { bg: 'var(--dump-reg-modmat-bg)',  fg: 'var(--dump-reg-modmat-fg)' },
  'Seq':      { bg: 'var(--dump-reg-seq-bg)',     fg: 'var(--dump-reg-seq-fg)' },
  'SeqSteps': { bg: 'var(--dump-reg-seq-bg)',     fg: 'var(--dump-reg-seq-fg)' },
  'Arp':      { bg: 'var(--dump-reg-arp-bg)',     fg: 'var(--dump-reg-arp-fg)' },
  'FX':       { bg: 'var(--dump-reg-fx-bg)',      fg: 'var(--dump-reg-fx-fg)' },
  'FX1':      { bg: 'var(--dump-reg-fx-bg)',      fg: 'var(--dump-reg-fx-fg)' },
  'FX2':      { bg: 'var(--dump-reg-fx-bg)',      fg: 'var(--dump-reg-fx-fg)' },
  'FX3':      { bg: 'var(--dump-reg-fx-bg)',      fg: 'var(--dump-reg-fx-fg)' },
  'FX4':      { bg: 'var(--dump-reg-fx-bg)',      fg: 'var(--dump-reg-fx-fg)' },
  'Name':     { bg: 'var(--dump-reg-name-bg)',    fg: 'var(--dump-reg-name-fg)' },
  'Tail':     { bg: 'var(--dump-reg-tail-bg)',    fg: 'var(--dump-reg-tail-fg)' },
  'Firmware': { bg: 'var(--dump-reg-fw-bg)',      fg: 'var(--dump-reg-fw-fg)' },
  '?':        { bg: 'var(--dump-reg-unknown-bg)', fg: 'var(--dump-reg-unknown-fg)' },
};

const RESERVED_REGION = '?';
const DEFAULT_REGION_COLOR = { bg: 'var(--dump-reg-default-bg)', fg: 'var(--dump-reg-default-fg)' };

function getRegionColor(region) {
  return DUMP_REGION_COLORS[region] || DEFAULT_REGION_COLOR;
}

function formatTooltip(info, val) {
  const pct = (val / 255 * 100).toFixed(1);
  const lines = ['Byte ' + info.idx + ' \u2014 ' + info.param];
  lines.push('Region: ' + info.region + ' | Type: ' + info.type);
  lines.push('Value: ' + val + ' (0x' + val.toString(16).toUpperCase().padStart(2,'0') + ') [' + pct + '%]');

  if (info.type === 'toggle') {
    lines.push('\u2192 ' + (val > 0 ? 'ON (1)' : 'OFF (0)'));
  } else if (info.type === 'enum' && info.enumLabels) {
    const idx = Math.min(val, info.enumLabels.length - 1);
    lines.push('\u2192 ' + info.enumLabels[idx] + ' (index ' + idx + ')');
  } else if (info.type === 'bipolar') {
    const bipolar = val - 128;
    lines.push('\u2192 Bipolar: ' + bipolar + ' (center=0, range -128..+127)');
    if (val === 128) {lines.push('\u2192 Center (no modulation)');}
    else if (val === 0) {lines.push('\u2192 Skip step (seq) or min');}
  } else if (info.type === 'time') {
    const secs = (val / 255 * 10).toFixed(3);
    lines.push('\u2192 ' + secs + 's');
  } else if (info.type === 'ascii') {
    const ch = val >= 32 && val < 127 ? String.fromCharCode(val) : '\u00b7';
    lines.push('\u2192 \'' + ch + '\'');
  }

  if (info.desc) {lines.push('Note: ' + info.desc);}

  return lines.join('\n');
}
