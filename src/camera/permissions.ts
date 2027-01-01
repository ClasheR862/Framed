/**
 * Why is there no camera?
 *
 * "It fell back to a picture" is not an answer a user can act on. Every reason a
 * camera fails to start is one of a handful of cases, each with a different fix, so
 * we classify the case and say the useful thing instead of a generic message.
 *
 * Pure and platform-agnostic so it can be tested without a browser.
 */
export type CameraBlock =
  | 'ok'
  | 'pending'
  | 'insecure-origin'
  | 'embedded'
  | 'no-device'
  | 'denied'
  | 'dismissed'
  | 'error';

export type CameraEnv = {
  isWeb: boolean;
  /** window.isSecureContext: https, or localhost */
  secure: boolean;
  /** the page is inside an iframe, which needs allow="camera" to reach a camera */
  embedded: boolean;
  /** navigator.mediaDevices exists at all */
  hasMediaDevices: boolean;
};

export type CameraVerdict = {
  block: CameraBlock;
  /** one line for the banner */
  headline: string;
  /** what to do about it */
  detail: string;
  /** whether asking again could plausibly work */
  retryable: boolean;
};

const OK: CameraVerdict = { block: 'ok', headline: '', detail: '', retryable: true };

export function classifyCamera(
  input: CameraEnv & { granted?: boolean | null; canAskAgain?: boolean; threw?: boolean },
): CameraVerdict {
  const { isWeb, secure, embedded, hasMediaDevices, granted, canAskAgain, threw } = input;

  if (isWeb && !secure) {
    return {
      block: 'insecure-origin',
      headline: 'Camera needs a secure page',
      detail: 'Browsers only hand over the camera on https:// or localhost. Open this page that way and it will use the real camera.',
      retryable: false,
    };
  }
  if (isWeb && embedded && granted !== true) {
    return {
      block: 'embedded',
      headline: 'Camera blocked by the preview frame',
      detail: 'This page is inside a frame that was not given camera access. Open the link in its own tab to use the camera.',
      retryable: true,
    };
  }
  if (isWeb && !hasMediaDevices) {
    return {
      block: 'no-device',
      headline: 'No camera on this browser',
      detail: 'This browser exposes no camera to the page — no device, or a locked-down profile. Everything else works, so the demo scene stands in.',
      retryable: false,
    };
  }
  if (threw) {
    return {
      block: 'error',
      headline: 'The camera did not start',
      detail: 'The device reported an error opening the camera. Try again, or another app may be holding it.',
      retryable: true,
    };
  }
  if (granted === true) return OK;
  if (granted === false) {
    if (canAskAgain === false) {
      return {
        block: 'denied',
        headline: 'Camera access is blocked',
        detail: 'Allow the camera for this site in your browser settings, then come back and tap Try camera.',
        retryable: true,
      };
    }
    return {
      block: 'dismissed',
      headline: 'Camera permission was dismissed',
      detail: 'The prompt was closed without an answer. Tap Try camera to ask again.',
      retryable: true,
    };
  }
  return {
    block: 'pending',
    headline: 'Starting the camera',
    detail: 'Waiting for permission.',
    retryable: true,
  };
}

/** the environment as the browser sees it, or a plain native default */
export function readCameraEnv(): CameraEnv {
  const g = globalThis as {
    isSecureContext?: boolean;
    self?: unknown;
    top?: unknown;
    window?: unknown;
    document?: unknown;
    navigator?: { mediaDevices?: unknown };
  };
  // react-native has navigator on some runtimes but never a document
  const web = typeof g.document !== 'undefined';
  return {
    isWeb: web,
    secure: g.isSecureContext !== false,
    embedded: web && g.self !== g.top,
    hasMediaDevices: !!g.navigator?.mediaDevices,
  };
}
