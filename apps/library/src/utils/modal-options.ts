import type {
   ModalOpenOptions,
   ModalResponsiveOptions,
   ModalSlotOptions,
} from '../types/modal-system';

const mergeSlot = (
   current?: ModalSlotOptions,
   next?: ModalSlotOptions,
): ModalSlotOptions | undefined => {
   if (!current && !next) {
      return undefined;
   }

   return {
      ...current,
      ...next,
      style: {
         ...current?.style,
         ...next?.style,
      },
   };
};

const mergeResponsive = (
   current?: ModalResponsiveOptions,
   next?: ModalResponsiveOptions,
): ModalResponsiveOptions | undefined => {
   if (!next) {
      return current;
   }

   const responsive: ModalResponsiveOptions = { ...current };

   for (const [breakpoint, options] of Object.entries(next)) {
      const key = Number(breakpoint);
      responsive[key] = mergeModalOptions(responsive[key], options);
   }

   return responsive;
};

export const mergeModalOptions = (
   ...sources: Array<ModalOpenOptions | undefined>
): ModalOpenOptions => {
   const options: ModalOpenOptions = {};

   for (const source of sources) {
      const backdrop = mergeSlot(options.backdrop, source?.backdrop);
      const body = mergeSlot(options.body, source?.body);
      const responsive = mergeResponsive(
         options.responsive,
         source?.responsive,
      );

      Object.assign(options, source);
      options.backdrop = backdrop;
      options.body = body;
      options.responsive = responsive;
   }

   return options;
};

// Overrides sit above every base source, widest first so narrower ones win.
export const applyResponsiveOptions = (
   options: ModalOpenOptions,
   matched: number[],
): ModalOpenOptions =>
   mergeModalOptions(
      options,
      ...[...matched]
         .sort((a, b) => b - a)
         .map((breakpoint) => options.responsive?.[breakpoint]),
   );
