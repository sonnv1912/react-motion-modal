import { describe, expect, it } from 'vitest';
import { applyResponsiveOptions, mergeModalOptions } from './modal-options';

describe('mergeModalOptions responsive', () => {
   it('merges the same breakpoint across sources instead of replacing it', () => {
      const options = mergeModalOptions(
         {
            responsive: {
               640: { blur: true, body: { style: { padding: 8 } } },
            },
         },
         {
            responsive: {
               640: { body: { style: { margin: 4 } } },
               1024: { blur: false },
            },
         },
      );

      expect(options.responsive?.[640]?.blur).toBe(true);
      expect(options.responsive?.[640]?.body?.style).toEqual({
         padding: 8,
         margin: 4,
      });
      expect(options.responsive?.[1024]?.blur).toBe(false);
   });

   it('keeps earlier breakpoints when a later source has none', () => {
      const options = mergeModalOptions(
         { responsive: { 640: { blur: true } } },
         { position: 'left' },
         undefined,
      );

      expect(options.responsive?.[640]?.blur).toBe(true);
   });
});

describe('applyResponsiveOptions', () => {
   const options = mergeModalOptions({
      position: 'center',
      body: { className: 'base', style: { padding: 16 } },
      responsive: {
         640: { position: 'bottom' },
         1024: { position: 'right', body: { style: { margin: 4 } } },
      },
   });

   it('leaves the base options alone when nothing matches', () => {
      expect(applyResponsiveOptions(options, []).position).toBe('center');
   });

   it('lets the smaller breakpoint win whatever order it is given in', () => {
      expect(applyResponsiveOptions(options, [640, 1024]).position).toBe(
         'bottom',
      );
      expect(applyResponsiveOptions(options, [1024, 640]).position).toBe(
         'bottom',
      );
   });

   it('merges slot styles on top of the base slot', () => {
      const resolved = applyResponsiveOptions(options, [1024]);

      expect(resolved.position).toBe('right');
      expect(resolved.body?.className).toBe('base');
      expect(resolved.body?.style).toEqual({ padding: 16, margin: 4 });
   });
});
