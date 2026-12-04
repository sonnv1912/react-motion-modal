import { MODAL_POSITIONS } from '@configs/constant';
import { page } from '@vitest/browser/context';
import { act, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { motionPresets } from '../presets/motion';
import { defineModal } from '../system/define-modal';
import { createModalSystem } from '../system/modal-system';
import type { ModalMotion } from '../types/modal-system';
import '../assets/style/main.css';
import { ModalProvider } from './modal';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

// NOTE: async act() must be awaited directly inside each `it` body.

const Surface = (): ReactElement => (
   <div data-surface style={{ width: 200, height: 160 }}>
      <button type='button'>First action</button>
   </div>
);

const createTestSystem = () =>
   createModalSystem({
      surface: defineModal({ component: Surface }),
   });

// Holds the enter animation near its starting point so geometry can be
// inspected while the modal is still travelling.
const frozenSlide = (offset: { x?: string; y?: string }): ModalMotion => ({
   content: {
      initial: { ...offset },
      animate: { x: 0, y: 0, transition: { duration: 600, ease: 'linear' } },
   },
});

const slowExit: ModalMotion = {
   content: {
      exit: { opacity: 0, transition: { duration: 0.4 } },
   },
};

const nextFrame = () =>
   new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

const find = (selector: string): HTMLElement => {
   const element = document.querySelector<HTMLElement>(selector);

   if (!element) {
      throw new Error(`Missing element: ${selector}`);
   }

   return element;
};

describe('ModalProvider motion layout', () => {
   let host: HTMLDivElement;
   let root: Root;
   let system: ReturnType<typeof createTestSystem>;
   let portal: HTMLDivElement | undefined;

   beforeEach(async () => {
      await page.viewport(800, 600);
      system = createTestSystem();
      host = document.createElement('div');
      document.body.append(host);
      root = createRoot(host);
   });

   afterEach(async () => {
      await act(async () => root.unmount());
      portal?.remove();
      portal = undefined;
      host.remove();
      document.body.style.overflow = '';
      await page.viewport(1024, 768);
   });

   it('slides the dialog box with its content so nothing is clipped', async () => {
      await act(async () => {
         root.render(<ModalProvider system={system} />);
         await nextFrame();
      });

      await act(async () => {
         void system.open('surface', undefined, {
            position: MODAL_POSITIONS.CENTER,
            motion: frozenSlide({ x: '100%' }),
         });
         await nextFrame();
      });

      const dialog = find('[role="dialog"]').getBoundingClientRect();
      const surface = find('[data-surface]').getBoundingClientRect();

      expect(surface.left - dialog.left).toBeCloseTo(0, 0);
      expect(dialog.left).toBeGreaterThan(400);
   });

   it('does not create a scrollable area while sliding up from the bottom', async () => {
      await act(async () => {
         root.render(<ModalProvider system={system} />);
         await nextFrame();
      });

      await act(async () => {
         void system.open('surface', undefined, {
            position: MODAL_POSITIONS.BOTTOM,
            motion: frozenSlide({ y: '100%' }),
         });
         await nextFrame();
      });

      const dialog = find('[role="dialog"]');

      expect(dialog.scrollHeight).toBe(dialog.clientHeight);
   });

   it('keeps centered positions centered while motion owns the transform', async () => {
      await act(async () => {
         root.render(<ModalProvider system={system} />);
         await nextFrame();
      });

      for (const position of [
         MODAL_POSITIONS.CENTER,
         MODAL_POSITIONS.TOP_CENTER,
         MODAL_POSITIONS.BOTTOM_CENTER,
      ]) {
         await act(async () => {
            void system.open('surface', undefined, {
               position,
               motion: motionPresets.drawer().motion,
            });
            await nextFrame();
         });

         await vi.waitFor(() => {
            const bounds = find(
               '[role="dialog"][aria-modal="true"]',
            ).getBoundingClientRect();

            expect(bounds.left + bounds.width / 2, position).toBeCloseTo(
               400,
               0,
            );

            if (position === MODAL_POSITIONS.CENTER) {
               expect(bounds.top + bounds.height / 2).toBeCloseTo(300, 0);
            }
         });

         await act(async () => {
            system.cancelAll();
            await nextFrame();
         });
         await vi.waitFor(() => {
            expect(document.querySelector('[data-modal-id]')).toBeNull();
         });
      }
   });

   it('fades the blur together with the backdrop', async () => {
      await act(async () => {
         root.render(<ModalProvider system={system} />);
         await nextFrame();
      });

      await act(async () => {
         void system.open('surface', undefined, { blur: true });
         await nextFrame();
      });

      expect(
         getComputedStyle(find('.react-motion-modal__backdrop')).backdropFilter,
      ).toBe('blur(8px)');
      expect(
         getComputedStyle(find('.react-motion-modal__root')).backdropFilter,
      ).toBe('none');
   });

   it('focuses the first control even though the enter motion starts transparent', async () => {
      await act(async () => {
         root.render(<ModalProvider system={system} />);
         await nextFrame();
      });

      await act(async () => {
         void system.open('surface', undefined, {
            motion: motionPresets.dialog().motion,
         });
         await nextFrame();
      });

      expect(document.activeElement).toBe(find('[role="dialog"] button'));
   });

   it('does not scroll a clipping portal root when focusing a dialog that is still off screen', async () => {
      portal = document.createElement('div');
      Object.assign(portal.style, {
         position: 'relative',
         width: '500px',
         height: '400px',
         overflow: 'hidden',
         transform: 'translateZ(0)',
      });
      document.body.append(portal);

      await act(async () => {
         root.render(<ModalProvider system={system} portalRoot={portal} />);
         await nextFrame();
      });

      await act(async () => {
         void system.open('surface', undefined, {
            position: MODAL_POSITIONS.RIGHT,
            motion: frozenSlide({ x: '100%' }),
         });
         await nextFrame();
      });

      expect(document.activeElement).toBe(find('[role="dialog"] button'));
      expect(portal.scrollLeft).toBe(0);
   });

   it('keeps the page locked until the exit animation finishes', async () => {
      document.body.style.overflow = 'auto';

      await act(async () => {
         root.render(<ModalProvider system={system} />);
         await nextFrame();
      });

      await act(async () => {
         void system.open('surface', undefined, { motion: slowExit });
         await nextFrame();
      });

      await act(async () => {
         system.cancel();
         await nextFrame();
      });

      expect(document.querySelector('[data-modal-id]')).not.toBeNull();
      expect(document.body.style.overflow).toBe('hidden');

      await vi.waitFor(() => {
         expect(document.querySelector('[data-modal-id]')).toBeNull();
         expect(document.body.style.overflow).toBe('auto');
      });
   });

   it('holds one lock across a reopen and releases it after the last exit', async () => {
      document.body.style.overflow = 'auto';

      await act(async () => {
         root.render(<ModalProvider system={system} />);
         await nextFrame();
      });

      await act(async () => {
         void system.open('surface', undefined, { motion: slowExit });
         await nextFrame();
      });

      await act(async () => {
         system.cancel();
         void system.open('surface', undefined, { motion: slowExit });
         await nextFrame();
      });

      await vi.waitFor(() => {
         expect(document.querySelectorAll('[data-modal-id]')).toHaveLength(1);
      });
      expect(document.body.style.overflow).toBe('hidden');

      await act(async () => {
         system.cancel();
         await nextFrame();
      });

      await vi.waitFor(() => {
         expect(document.body.style.overflow).toBe('auto');
      });
   });

   it('releases the lock when the provider unmounts during an exit', async () => {
      document.body.style.overflow = 'auto';

      await act(async () => {
         root.render(<ModalProvider system={system} />);
         await nextFrame();
      });

      await act(async () => {
         void system.open('surface', undefined, { motion: slowExit });
         await nextFrame();
      });

      await act(async () => {
         system.cancel();
         await nextFrame();
      });

      await act(async () => root.unmount());

      expect(document.body.style.overflow).toBe('auto');
      root = createRoot(host);
   });

   it('releases the lock when the portal moves during an exit', async () => {
      document.body.style.overflow = 'auto';
      portal = document.createElement('div');
      document.body.append(portal);

      await act(async () => {
         root.render(<ModalProvider system={system} />);
         await nextFrame();
      });

      await act(async () => {
         void system.open('surface', undefined, { motion: slowExit });
         await nextFrame();
      });

      await act(async () => {
         system.cancel();
         await nextFrame();
      });

      await act(async () => {
         root.render(<ModalProvider system={system} portalRoot={portal} />);
         await nextFrame();
      });

      await vi.waitFor(() => {
         expect(document.body.style.overflow).toBe('auto');
      });
   });
});
