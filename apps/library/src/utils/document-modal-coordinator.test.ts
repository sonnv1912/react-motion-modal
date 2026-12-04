import { describe, expect, it } from 'vitest';
import {
   acquireScrollLock,
   releaseScrollLock,
} from './document-modal-coordinator';

// Headless browsers hide scrollbars, so the width a lock frees is simulated
// with a document whose root grows once body scrolling is hidden.
const createDocument = ({
   scrollbarWidth = 15,
   reservedGutter = false,
   inlinePadding = '',
   computedPadding = '0px',
} = {}) => {
   const body = { style: { overflow: '', overscrollBehavior: '' } };
   const hidden = () => body.style.overflow === 'hidden';
   const documentElement = {
      style: { paddingRight: inlinePadding },
      get offsetWidth() {
         return hidden() && !reservedGutter ? 1000 : 1000 - scrollbarWidth;
      },
      // Chromium reports the full viewport here even when a stable scrollbar
      // gutter keeps the layout width unchanged.
      get clientWidth() {
         return hidden() ? 1000 : 1000 - scrollbarWidth;
      },
   };
   const defaultView = {
      getComputedStyle: () => ({
         paddingRight: documentElement.style.paddingRight || computedPadding,
      }),
   };

   return { body, documentElement, defaultView } as unknown as Document;
};

describe('scroll lock scrollbar compensation', () => {
   it('pads the root by the width the hidden scrollbar frees', () => {
      const doc = createDocument();
      const token = {};

      acquireScrollLock(doc, token);
      expect(doc.documentElement.style.paddingRight).toBe('15px');

      releaseScrollLock(doc, token);
      expect(doc.documentElement.style.paddingRight).toBe('');
   });

   it('adds to existing root padding and restores the inline value', () => {
      const doc = createDocument({ inlinePadding: '8px' });
      const token = {};

      acquireScrollLock(doc, token);
      expect(doc.documentElement.style.paddingRight).toBe('23px');

      releaseScrollLock(doc, token);
      expect(doc.documentElement.style.paddingRight).toBe('8px');
   });

   it('keeps stylesheet padding without leaving an inline value behind', () => {
      const doc = createDocument({ computedPadding: '10px' });
      const token = {};

      acquireScrollLock(doc, token);
      expect(doc.documentElement.style.paddingRight).toBe('25px');

      releaseScrollLock(doc, token);
      expect(doc.documentElement.style.paddingRight).toBe('');
   });

   it('leaves padding alone when locking frees no width', () => {
      const doc = createDocument({ scrollbarWidth: 0, inlinePadding: '4px' });
      const token = {};

      acquireScrollLock(doc, token);
      doc.documentElement.style.paddingRight = '6px';
      releaseScrollLock(doc, token);

      expect(doc.documentElement.style.paddingRight).toBe('6px');
   });

   it('does not pad when a reserved scrollbar gutter keeps the layout width', () => {
      const doc = createDocument({ reservedGutter: true });
      const token = {};

      acquireScrollLock(doc, token);

      expect(doc.documentElement.style.paddingRight).toBe('');
   });

   it('compensates once however many providers hold the lock', () => {
      const doc = createDocument();
      const first = {};
      const second = {};

      acquireScrollLock(doc, first);
      acquireScrollLock(doc, second);
      releaseScrollLock(doc, first);
      expect(doc.documentElement.style.paddingRight).toBe('15px');

      releaseScrollLock(doc, second);
      expect(doc.documentElement.style.paddingRight).toBe('');
   });
});
