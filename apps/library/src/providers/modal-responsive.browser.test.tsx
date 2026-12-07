import { MODAL_POSITIONS } from '@configs/constant';
import { page, userEvent } from '@vitest/browser/context';
import { act, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { motionPresets } from '../presets/motion';
import { defineModal } from '../system/define-modal';
import { createModalSystem } from '../system/modal-system';
import type { ModalMotion } from '../types/modal-system';
import '../assets/style/main.css';
import { ModalProvider } from './modal';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

// NOTE: async act() must be awaited directly inside each `it` body.

const LongText = (): ReactElement => (
   <p>{'A sentence long enough to wrap on any phone. '.repeat(6)}</p>
);

const Fixed = (): ReactElement => (
   <div style={{ width: 200, height: 120 }}>
      <button type='button'>First action</button>
   </div>
);

const Wide = (): ReactElement => <div style={{ width: 600, height: 120 }} />;

const AlmostFull = (): ReactElement => (
   <div style={{ width: 360, height: 120 }} />
);

const createTestSystem = () =>
   createModalSystem({
      text: defineModal({ component: LongText }),
      fixed: defineModal({ component: Fixed }),
      wide: defineModal({ component: Wide }),
      almostFull: defineModal({ component: AlmostFull }),
      dialog: defineModal({
         component: Fixed,
         preset: motionPresets.dialog(),
      }),
   });

const nextFrame = () =>
   new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

// Long enough for preset enter animations and media query listeners.
const settle = () =>
   new Promise<void>((resolve) => setTimeout(() => resolve(), 400));

const dialogElement = (scope: Document = document): HTMLElement => {
   const element = scope.querySelector<HTMLElement>('[role="dialog"]');

   if (!element) {
      throw new Error('Missing dialog');
   }

   return element;
};

const hasPosition = (position: string, scope?: Document) =>
   dialogElement(scope).classList.contains(
      `react-motion-modal__body--${position}`,
   );

const centeredPositions = [
   MODAL_POSITIONS.CENTER,
   MODAL_POSITIONS.TOP_CENTER,
   MODAL_POSITIONS.BOTTOM_CENTER,
];

describe('ModalProvider responsive', () => {
   let host: HTMLDivElement;
   let root: Root;
   let system: ReturnType<typeof createTestSystem>;
   let frame: HTMLIFrameElement | undefined;

   beforeEach(async () => {
      await page.viewport(375, 700);
      system = createTestSystem();
      host = document.createElement('div');
      document.body.append(host);
      root = createRoot(host);
   });

   afterEach(async () => {
      await act(async () => root.unmount());
      frame?.remove();
      frame = undefined;
      host.remove();
      document.body.style.overflow = '';
      await page.viewport(1024, 768);
   });

   for (const position of centeredPositions) {
      it(`uses the phone width for ${position} content`, async () => {
         await act(async () => {
            root.render(<ModalProvider system={system} />);
            await nextFrame();
         });

         await act(async () => {
            void system.open('text', undefined, { position });
            await settle();
         });

         const dialog = dialogElement().getBoundingClientRect();

         expect(dialog.width).toBeCloseTo(375 - 32, 0);
         expect(dialog.left).toBeCloseTo(16, 0);
      });
   }

   it('keeps short content compact on phones', async () => {
      await act(async () => {
         root.render(<ModalProvider system={system} />);
         await nextFrame();
      });

      await act(async () => {
         void system.open('fixed');
         await settle();
      });

      expect(dialogElement().getBoundingClientRect().width).toBeCloseTo(200, 0);
   });

   it('never clips fixed content to keep the gutter', async () => {
      await act(async () => {
         root.render(<ModalProvider system={system} />);
         await nextFrame();
      });

      await act(async () => {
         void system.open('almostFull');
         await settle();
      });

      const dialog = dialogElement().getBoundingClientRect();

      expect(dialog.width).toBeCloseTo(360, 0);
      expect(dialog.left).toBeCloseTo((375 - 360) / 2, 0);
   });

   it('still caps oversized content at the viewport', async () => {
      await act(async () => {
         root.render(<ModalProvider system={system} />);
         await nextFrame();
      });

      await act(async () => {
         void system.open('wide');
         await settle();
      });

      const dialog = dialogElement().getBoundingClientRect();

      expect(dialog.width).toBeCloseTo(375, 0);
      expect(dialog.left).toBeCloseTo(0, 0);
   });

   it('leaves the width from 640px up unchanged', async () => {
      await page.viewport(1024, 700);

      await act(async () => {
         root.render(<ModalProvider system={system} />);
         await nextFrame();
      });

      await act(async () => {
         void system.open('text');
         await settle();
      });

      expect(dialogElement().getBoundingClientRect().width).toBeCloseTo(512, 0);
   });

   it('lets consumer styles override the phone width', async () => {
      await act(async () => {
         root.render(<ModalProvider system={system} />);
         await nextFrame();
      });

      await act(async () => {
         void system.open('text', undefined, {
            body: { style: { width: 280 } },
         });
         await settle();
      });

      expect(dialogElement().getBoundingClientRect().width).toBeCloseTo(280, 0);
   });

   it('applies a breakpoint only to narrower viewports', async () => {
      await page.viewport(640, 700);

      await act(async () => {
         root.render(<ModalProvider system={system} />);
         await nextFrame();
      });

      await act(async () => {
         void system.open('fixed', undefined, {
            responsive: { 640: { position: MODAL_POSITIONS.BOTTOM } },
         });
         await settle();
      });

      expect(hasPosition('center')).toBe(true);

      await act(async () => {
         await page.viewport(639, 700);
         await settle();
      });

      expect(hasPosition('bottom')).toBe(true);
   });

   it('lets the smaller of two matching breakpoints win', async () => {
      await act(async () => {
         root.render(<ModalProvider system={system} />);
         await nextFrame();
      });

      await act(async () => {
         void system.open('fixed', undefined, {
            responsive: {
               1024: { position: MODAL_POSITIONS.RIGHT },
               640: { position: MODAL_POSITIONS.BOTTOM },
            },
         });
         await settle();
      });

      expect(hasPosition('bottom')).toBe(true);

      await act(async () => {
         await page.viewport(800, 700);
         await settle();
      });

      expect(hasPosition('right')).toBe(true);
   });

   it('lets provider breakpoints override a definition preset', async () => {
      await act(async () => {
         root.render(
            <ModalProvider
               system={system}
               defaultOptions={{
                  responsive: { 640: motionPresets.sheet() },
               }}
            />,
         );
         await nextFrame();
      });

      await act(async () => {
         void system.open('dialog');
         await settle();
      });

      const dialog = dialogElement().getBoundingClientRect();

      expect(hasPosition('bottom')).toBe(true);
      expect(dialog.width).toBeCloseTo(375, 0);
      expect(dialog.bottom).toBeCloseTo(700, 0);
   });

   it('enters with the motion of the matching breakpoint', async () => {
      const frozenSlide: ModalMotion = {
         content: {
            initial: { x: '100%' },
            animate: { x: 0, transition: { duration: 600, ease: 'linear' } },
         },
      };

      await act(async () => {
         root.render(<ModalProvider system={system} />);
         await nextFrame();
      });

      await act(async () => {
         void system.open('dialog', undefined, {
            responsive: { 640: { motion: frozenSlide } },
         });
         await nextFrame();
      });

      // Centered at rest would start near 88px; the slide starts a box further.
      expect(dialogElement().getBoundingClientRect().left).toBeGreaterThan(250);
   });

   it('settles in place when the viewport crosses a breakpoint both ways', async () => {
      await act(async () => {
         root.render(<ModalProvider system={system} />);
         await nextFrame();
      });

      await act(async () => {
         void system.open('dialog', undefined, {
            responsive: { 640: motionPresets.sheet() },
         });
         await settle();
      });

      await act(async () => {
         await page.viewport(1024, 700);
         await settle();
      });

      const wide = dialogElement().getBoundingClientRect();

      expect(hasPosition('center')).toBe(true);
      expect(wide.width).toBeCloseTo(200, 0);
      expect(wide.left).toBeCloseTo((1024 - 200) / 2, 0);
      expect(wide.top).toBeCloseTo((700 - 120) / 2, 0);
      expect(getComputedStyle(dialogElement()).opacity).toBe('1');

      await act(async () => {
         await page.viewport(375, 700);
         await settle();
      });

      const narrow = dialogElement().getBoundingClientRect();

      expect(hasPosition('bottom')).toBe(true);
      expect(narrow.width).toBeCloseTo(375, 0);
      expect(narrow.bottom).toBeCloseTo(700, 0);
   });

   it('follows the breakpoint for Escape handling', async () => {
      await act(async () => {
         root.render(<ModalProvider system={system} />);
         await nextFrame();
      });

      await act(async () => {
         void system.open('fixed', undefined, {
            responsive: { 640: { closeOnPressEsc: false } },
         });
         await settle();
      });

      await act(async () => {
         await userEvent.keyboard('{Escape}');
         await settle();
      });

      expect(document.querySelector('[role="dialog"]')).not.toBeNull();

      await act(async () => {
         await page.viewport(1024, 700);
         await settle();
      });

      await act(async () => {
         await userEvent.keyboard('{Escape}');
         await settle();
      });

      expect(document.querySelector('[role="dialog"]')).toBeNull();
   });

   it('measures breakpoints against the portal document', async () => {
      await page.viewport(1024, 700);
      frame = document.createElement('iframe');
      frame.style.cssText = 'width:375px;height:600px;border:0';
      document.body.append(frame);
      const frameDocument = frame.contentDocument as Document;

      await act(async () => {
         root.render(
            <ModalProvider system={system} portalRoot={frameDocument.body} />,
         );
         await nextFrame();
      });

      await act(async () => {
         void system.open('fixed', undefined, {
            responsive: { 640: { position: MODAL_POSITIONS.BOTTOM } },
         });
         await settle();
      });

      expect(hasPosition('bottom', frameDocument)).toBe(true);
   });
});
