import { userEvent } from '@vitest/browser/context';
import { act, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { defineModal } from '../system/define-modal';
import { createModalSystem } from '../system/modal-system';
import '../assets/style/main.css';
import { ModalProvider } from './modal';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

// Dropdowns, date pickers and popovers portal outside the modal container but
// paint above it. The provider must treat them as part of the active dialog.

const FormModal = (): ReactElement => (
   <div style={{ width: 300, height: 200 }}>
      <input aria-label='modal field' />
      <button type='button'>modal action</button>
   </div>
);

const createTestSystem = () =>
   createModalSystem({ form: defineModal({ component: FormModal }) });

const nextFrame = () =>
   new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

describe('ModalProvider overlays portalled outside the dialog', () => {
   let host: HTMLDivElement;
   let root: Root;
   let system: ReturnType<typeof createTestSystem>;
   let overlay: HTMLDivElement | undefined;

   beforeEach(async () => {
      system = createTestSystem();
      host = document.createElement('div');
      document.body.append(host);
      root = createRoot(host);

      await act(async () => {
         root.render(<ModalProvider system={system} />);
         await nextFrame();
      });
      await act(async () => {
         void system.open('form');
         await nextFrame();
      });
   });

   afterEach(async () => {
      await act(async () => root.unmount());
      overlay?.remove();
      overlay = undefined;
      host.remove();
      document.body.style.overflow = '';
   });

   const modalField = () =>
      document.querySelector<HTMLInputElement>(
         '[aria-label="modal field"]',
      ) as HTMLInputElement;

   const mountOverlay = (html: string) => {
      overlay = document.createElement('div');
      overlay.style.cssText =
         'position:fixed;top:8px;left:8px;width:220px;z-index:2000;background:#fff';
      overlay.innerHTML = html;
      document.body.append(overlay);

      return overlay;
   };

   const find = <T extends HTMLElement>(selector: string) =>
      overlay?.querySelector<T>(selector) as T;

   it('lets the user click into an overlay and type', async () => {
      modalField().focus();
      mountOverlay('<input aria-label="search" />');

      await act(async () => {
         await userEvent.click(find('input'));
         await userEvent.keyboard('abc');
      });

      expect(document.activeElement).toBe(find('input'));
      expect(find<HTMLInputElement>('input').value).toBe('abc');
      expect(modalField().value).toBe('');
   });

   it('keeps programmatic focus inside an overlay', async () => {
      modalField().focus();
      mountOverlay('<input aria-label="search" />');

      await act(async () => find('input').focus());

      expect(document.activeElement).toBe(find('input'));
   });

   // Two inputs: WebKit does not Tab to buttons by default.
   it('leaves Tab to the overlay that holds focus', async () => {
      mountOverlay('<input aria-label="url" /><input aria-label="title" />');
      await act(async () => find('[aria-label="url"]').focus());

      await act(async () => userEvent.tab());

      expect(document.activeElement).toBe(find('[aria-label="title"]'));
   });

   it('still pulls focus back from content covered by the dialog', async () => {
      modalField().focus();
      overlay = document.createElement('div');
      overlay.innerHTML = '<input aria-label="page field" />';
      document.body.prepend(overlay);

      await act(async () => find('input').focus());

      expect(document.activeElement).toBe(modalField());
   });

   // WebKit rejects the Touch constructor and Firefox hides TouchEvent on
   // desktop, so these run only where synthesis works.
   const touchMove = (target: Element) =>
      new TouchEvent('touchmove', {
         bubbles: true,
         cancelable: true,
         touches: [new Touch({ identifier: 1, target })],
      });

   const supportsTouch = (() => {
      try {
         return touchMove(document.documentElement).cancelable;
      } catch {
         return false;
      }
   })();

   it.skipIf(!supportsTouch)(
      'lets a scrollable overlay list scroll by touch',
      () => {
         mountOverlay(
            '<div style="height:60px;overflow-y:auto"><div style="height:400px">item</div></div>',
         );
         const item = find('div > div');
         const event = touchMove(item);

         item.dispatchEvent(event);

         expect(event.defaultPrevented).toBe(false);
      },
   );

   it.skipIf(!supportsTouch)(
      'still blocks touch drags on an overlay that cannot scroll',
      () => {
         mountOverlay('<div>toast</div>');
         const toast = find('div');
         const event = touchMove(toast);

         toast.dispatchEvent(event);

         expect(event.defaultPrevented).toBe(true);
      },
   );
});
