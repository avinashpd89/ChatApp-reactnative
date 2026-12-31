import 'react-native-get-random-values';
import { Buffer } from 'buffer';
import { TextEncoder, TextDecoder } from 'text-encoding';

if (typeof global.Buffer === 'undefined') {
  global.Buffer = Buffer;
}

// Install react-native-quick-crypto (v1+ uses Nitro Modules, so do not gate
// on TurboModuleRegistry.get('QuickBase64')).
try {
  const existingGetRandomValues = global.crypto?.getRandomValues;
  const qcModule = require('react-native-quick-crypto');
  const QuickCrypto = qcModule?.default || qcModule;

  if (typeof qcModule?.install === 'function') {
    qcModule.install();
  } else if (!global.crypto && QuickCrypto) {
    global.crypto = QuickCrypto;
  }

  if (global.crypto && !global.crypto.getRandomValues && existingGetRandomValues) {
    global.crypto.getRandomValues = existingGetRandomValues;
  }

  if (global.crypto && !global.crypto.subtle && (qcModule?.subtle || QuickCrypto?.subtle)) {
    global.crypto.subtle = qcModule.subtle || QuickCrypto.subtle;
  }
} catch (err) {
  console.log('[polyfills] react-native-quick-crypto unavailable:', err?.message || err);
}

// Fallback to libsignal's bundled pure-JS msrcrypto if crypto.subtle is still missing
// (e.g. when react-native-quick-crypto native module is unavailable or throws on load).
if (!global.crypto || !global.crypto.subtle) {
  try {
    const msrcrypto = require('@privacyresearch/libsignal-protocol-typescript/lib/msrcrypto');
    const existingGetRandomValues = global.crypto?.getRandomValues;
    if (!global.crypto) {
      global.crypto = msrcrypto;
    } else if (msrcrypto?.subtle) {
      global.crypto.subtle = msrcrypto.subtle;
    }
    if (global.crypto && !global.crypto.getRandomValues) {
      global.crypto.getRandomValues = existingGetRandomValues || msrcrypto?.getRandomValues;
    }
    console.log('[polyfills] Using msrcrypto fallback for crypto.subtle');
  } catch (fallbackErr) {
    console.log('[polyfills] msrcrypto fallback failed:', fallbackErr?.message || fallbackErr);
  }
}

// Polyfill btoa and atob
if (typeof global.btoa === 'undefined') {
  global.btoa = (str) => Buffer.from(str, 'binary').toString('base64');
}

if (typeof global.atob === 'undefined') {
  global.atob = (b64Encoded) => Buffer.from(b64Encoded, 'base64').toString('binary');
}

// TextEncoder/Decoder polyfills
if (typeof global.TextEncoder === 'undefined') {
  global.TextEncoder = TextEncoder;
}
if (typeof global.TextDecoder === 'undefined') {
  global.TextDecoder = TextDecoder;
}
