/**
 * jpeg-js is written for Node and touches the global `Buffer`. React Native and the
 * browser don't have one, so we install the tiny `buffer` polyfill once, at startup.
 */
import { Buffer as BufferPolyfill } from 'buffer';

const g = globalThis as unknown as { Buffer?: typeof BufferPolyfill };
if (!g.Buffer) {
  g.Buffer = BufferPolyfill;
}
