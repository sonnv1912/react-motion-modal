import { useCallback, useSyncExternalStore } from 'react';
import type { ActiveModalInstance } from '../system/modal-system';
import type { ModalOpenOptions } from '../types/modal-system';
import { applyResponsiveOptions, mergeModalOptions } from './modal-options';

// "Narrower than the breakpoint". The fraction keeps zoomed viewports, whose
// width is not a whole pixel, on the narrow side.
const matchBreakpoint = (view: Window, breakpoint: string) =>
   view.matchMedia(`(max-width: ${Number(breakpoint) - 0.02}px)`);

const getServerSnapshot = () => '';

/**
 * Resolves the options of one modal for the current viewport of the window it
 * renders into, and re-renders when that viewport crosses a breakpoint.
 */
export const useModalOptions = (
   data: ActiveModalInstance | undefined,
   defaultOptions: ModalOpenOptions | undefined,
   view: Window | null,
): ModalOpenOptions => {
   const preset = data?.definition.preset;
   const options = mergeModalOptions(
      defaultOptions,
      preset ? { position: preset.position, motion: preset.motion } : undefined,
      data?.definition.defaultOptions,
      data?.options,
   );
   // Strings keep the subscription and the snapshot stable between renders.
   const breakpoints = Object.keys(options.responsive ?? {}).join();

   const subscribe = useCallback(
      (onChange: () => void) => {
         const queries =
            view && breakpoints
               ? breakpoints
                    .split(',')
                    .map((breakpoint) => matchBreakpoint(view, breakpoint))
               : [];

         for (const query of queries) {
            query.addEventListener('change', onChange);
         }

         return () => {
            for (const query of queries) {
               query.removeEventListener('change', onChange);
            }
         };
      },
      [breakpoints, view],
   );

   const matched = useSyncExternalStore(
      subscribe,
      () =>
         view && breakpoints
            ? breakpoints
                 .split(',')
                 .filter(
                    (breakpoint) => matchBreakpoint(view, breakpoint).matches,
                 )
                 .join()
            : '',
      getServerSnapshot,
   );

   return matched
      ? applyResponsiveOptions(options, matched.split(',').map(Number))
      : options;
};
