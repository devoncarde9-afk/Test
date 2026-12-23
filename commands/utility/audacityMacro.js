// audacityMacro.js — parses an Audacity Macro chain (.txt) and builds an
// equivalent ffmpeg filter chain. This is an emulation, not a port: it
// maps each Audacity effect to the closest ffmpeg filter and carries
// over its parameters, but the underlying DSP (Audacity's GVerb reverb,
// its specific compressor curve, its 180-band graphic EQ engine) is not
// reproduced exactly. Good enough to apply "the same shape of
// processing" to a file; not meant to be a bit-exact match.

const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const ffmpegPath = require('ffmpeg-static');

// ---- 1. Parse the macro text format ----
// Each line looks like:  EffectName:Key="Value" Key2="Value2" ...
// A bare "EffectName:" with nothing after it (Duplicate, MixAndRender)
// is valid too.
function parseMacroChain(text) {
  const steps = [];
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;

    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) continue;

    const name = line.slice(0, colonIdx);
    const rest = line.slice(colonIdx + 1);

    const params = {};
    const paramRegex = /(\S+?)="([^"]*)"/g;
    let m;
    while ((m = paramRegex.exec(rest))) {
      params[m[1]] = m[2];
    }

    steps.push({ name, params });
  }
  return steps;
}

// ---- 2. Run ffmpeg's volumedetect to find current peak (for Normalize) ----
function detectPeakDb(inputPath) {
  return new Promise((resolve, reject) => {
    const args = ['-i', inputPath, '-af', 'volumedetect', '-f', 'null', '-'];
    const proc = spawn(ffmpegPath, args);
    let stderr = '';
    proc.stderr.on('data', (d) => (stderr += d.toString()));
    proc.on('close', () => {
      const match = stderr.match(/max_volume:\s*(-?\d+(\.\d+)?)\s*dB/);
      if (!match) return reject(new Error('Could not read peak level from ffmpeg output'));
      resolve(parseFloat(match[1]));
    });
    proc.on('error', reject);
  });
}

// ---- 3. Build ffmpeg filters for each recognized effect ----
async function buildFilterChain(steps, inputPath) {
  const filters = [];
  const notes = [];

  for (const step of steps) {
    const p = step.params;

    switch (step.name) {
      case 'Duplicate':
      case 'MixAndRender':
      case 'Message':
        // Track-level operations in Audacity, no audio effect for a
        // single rendered stream.
        break;

      case 'Normalize': {
        const target = parseFloat(p.PeakLevel ?? '-1');
        try {
          const currentPeak = await detectPeakDb(inputPath);
          const gain = target - currentPeak;
          filters.push(`volume=${gain.toFixed(2)}dB`);
        } catch {
          notes.push('Normalize: could not measure current peak, skipped.');
        }
        if (p.RemoveDcOffset === '1') {
          filters.push('highpass=f=5'); // crude DC-offset approximation
        }
        break;
      }

      case 'Compressor': {
        const attackMs = (parseFloat(p.AttackTime ?? '0.2') * 1000).toFixed(0);
        const releaseMs = (parseFloat(p.ReleaseTime ?? '1') * 1000).toFixed(0);
        const ratio = Math.min(20, Math.max(1, parseFloat(p.Ratio ?? '2')));
        const threshold = parseFloat(p.Threshold ?? '-20');
        filters.push(
          `acompressor=threshold=${threshold}dB:ratio=${ratio}:attack=${attackMs}:release=${releaseMs}:makeup=1`
        );
        notes.push('Compressor: "Normalize"/NoiseFloor params have no ffmpeg equivalent, not applied.');
        break;
      }

      case 'Sc4': {
        const attackMs = parseFloat(p['Attack_time_(ms)'] ?? '20');
        const releaseMs = parseFloat(p['Release_time_(ms)'] ?? '150');
        const ratio = Math.min(20, Math.max(1, parseFloat(p['Ratio_(1_n)'] ?? '4')));
        const threshold = parseFloat(p['Threshold_level_(dB)'] ?? '-20');
        const knee = Math.min(8, Math.max(1, parseFloat(p['Knee_radius_(dB)'] ?? '2.5')));
        const makeupDb = parseFloat(p['Makeup_gain_(dB)'] ?? '0');
        const makeupLinear = Math.pow(10, makeupDb / 20);
        filters.push(
          `acompressor=threshold=${threshold}dB:ratio=${ratio}:attack=${attackMs}:release=${releaseMs}:knee=${knee}:makeup=${makeupLinear.toFixed(3)}`
        );
        break;
      }

      case 'Limiter': {
        const threshDb = parseFloat(p.thresh ?? '-3');
        const limit = Math.pow(10, threshDb / 20);
        filters.push(`alimiter=limit=${limit.toFixed(4)}:attack=5:release=50`);
        notes.push('Limiter: hold/makeup params have no ffmpeg equivalent, not applied.');
        break;
      }

      case 'Invert': {
        filters.push('volume=-1');
        break;
      }

      case 'Reverb': {
        const reverberance = parseFloat(p.Reverberance ?? '30') / 100; // 0-1
        const wetGainDb = parseFloat(p.WetGain ?? '-12');
        const delayMs = parseFloat(p.Delay ?? '20');
        const inGain = 0.8;
        const outGain = Math.min(1, Math.pow(10, wetGainDb / 20) + 0.3);
        const decay = Math.min(0.9, Math.max(0.1, reverberance));
        filters.push(`aecho=${inGain}:${outGain.toFixed(2)}:${delayMs.toFixed(0)}:${decay.toFixed(2)}`);
        notes.push('Reverb: approximated with aecho (echo-based), not a true room-reverb match.');
        break;
      }

      case 'Amplify': {
        const ratio = parseFloat(p.Ratio ?? '1');
        filters.push(`volume=${ratio}`);
        break;
      }

      case 'ChangeTempo': {
        let pct = parseFloat(p.Percentage ?? '0');
        let speed = 1 + pct / 100;
        // atempo only accepts 0.5–2.0 per instance; chain multiple if needed
        while (speed > 2.0) {
          filters.push('atempo=2.0');
          speed /= 2.0;
        }
        while (speed < 0.5) {
          filters.push('atempo=0.5');
          speed /= 0.5;
        }
        filters.push(`atempo=${speed.toFixed(4)}`);
        break;
      }

      case 'BassAndTreble': {
        const bass = parseFloat(p.Bass ?? '0');
        const treble = parseFloat(p.Treble ?? '0');
        const gain = parseFloat(p.Gain ?? '0');
        filters.push(`bass=g=${bass}`);
        filters.push(`treble=g=${treble}`);
        if (gain) filters.push(`volume=${gain}dB`);
        break;
      }

      case 'GraphicEq': {
        // 180 points is far more granular than ffmpeg's band filters need —
        // sample ~14 log-spaced points to capture the curve's actual shape.
        const freqs = [];
        const gains = [];
        let i = 0;
        while (p[`f${i}`] !== undefined) {
          freqs.push(parseFloat(p[`f${i}`]));
          gains.push(parseFloat(p[`v${i}`] ?? '0'));
          i++;
        }
        if (freqs.length > 0) {
          const sampleCount = 14;
          for (let s = 0; s < sampleCount; s++) {
            const idx = Math.floor((s / (sampleCount - 1)) * (freqs.length - 1));
            const f = freqs[idx];
            const g = gains[idx];
            if (f >= 20 && f <= 20000 && Math.abs(g) > 0.1) {
              filters.push(`equalizer=f=${f.toFixed(0)}:width_type=o:w=1:g=${g.toFixed(2)}`);
            }
          }
          notes.push(`GraphicEq: sampled ${sampleCount} of ${freqs.length} bands.`);
        }
        break;
      }

      default:
        notes.push(`Unrecognized effect "${step.name}", skipped.`);
    }
  }

  return { filters, notes };
}

/**
 * Runs ffmpeg on inputPath with the given filter chain, writing to outputPath.
 */
function runFfmpeg(inputPath, outputPath, filters) {
  return new Promise((resolve, reject) => {
    const args = ['-y', '-i', inputPath];
    if (filters.length > 0) {
      args.push('-af', filters.join(','));
    }
    args.push(outputPath);

    const proc = spawn(ffmpegPath, args);
    let stderr = '';
    proc.stderr.on('data', (d) => (stderr += d.toString()));
    proc.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`ffmpeg exited with code ${code}: ${stderr.slice(-800)}`));
    });
    proc.on('error', reject);
  });
}

/**
 * High-level helper: parse macro text, build the filter chain (which may
 * need to analyze the input first for Normalize), run ffmpeg, return the
 * output path plus any notes about approximations/skips.
 */
async function applyMacroChain(macroText, inputPath, outputPath) {
  const steps = parseMacroChain(macroText);
  const { filters, notes } = await buildFilterChain(steps, inputPath);
  await runFfmpeg(inputPath, outputPath, filters);
  return { filters, notes, stepCount: steps.length };
}

module.exports = { parseMacroChain, buildFilterChain, runFfmpeg, applyMacroChain };
