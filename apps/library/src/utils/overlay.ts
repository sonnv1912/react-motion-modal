/**
 * Dropdowns, date pickers and popovers usually portal to the body, outside the
 * modal container. The backdrop covers everything behind the dialogs, so
 * content that hit testing still reaches is painted above them and belongs to
 * the interaction, not to the background.
 */

const isPageRoot = (element: Element): boolean => {
   const { body, documentElement } = element.ownerDocument;
   return element === body || element === documentElement;
};

const isHitAtCenter = (element: Element): boolean => {
   const { left, top, width, height } = element.getBoundingClientRect();

   if (width <= 0 || height <= 0) {
      return false;
   }

   const hit = element.ownerDocument.elementFromPoint?.(
      left + width / 2,
      top + height / 2,
   );

   return !!hit && element.contains(hit);
};

/**
 * Whether `element` sits in an overlay painted above the modal `container`.
 * Ancestors are checked too: an item clipped by its own scroll list is still
 * part of the overlay that shows the list.
 */
export const isAboveStack = (
   container: HTMLElement,
   element: Element,
): boolean => {
   for (
      let node: Element | null = element;
      node &&
      !isPageRoot(node) &&
      !node.contains(container) &&
      !container.contains(node);
      node = node.parentElement
   ) {
      if (isHitAtCenter(node)) {
         return true;
      }
   }

   return false;
};

/** The closest element, `element` included, that can scroll its own content. */
export const findScroller = (element: Element): Element | null => {
   const view = element.ownerDocument.defaultView;

   for (
      let node: Element | null = element;
      view && node && !isPageRoot(node);
      node = node.parentElement
   ) {
      const { overflowX, overflowY } = view.getComputedStyle(node);
      const scrollsY =
         /auto|scroll/.test(overflowY) && node.scrollHeight > node.clientHeight;
      const scrollsX =
         /auto|scroll/.test(overflowX) && node.scrollWidth > node.clientWidth;

      if (scrollsY || scrollsX) {
         return node;
      }
   }

   return null;
};
