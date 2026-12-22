import { styled } from "@mui/material";
import { FC, memo, useLayoutEffect, useRef, useState } from "react";

import { calculateTextWidth } from "@/utils";

const ELLIPSIS = "...";

/**
 * Matches a file extension at the end of the text, e.g. ".pdf".
 */
const EXTENSION_PATTERN = /^.+(\.[a-z0-9]{1,10})$/i;

const StyledRoot = styled("span")({
  display: "block",
  flex: 1,
  minWidth: 0,
  overflow: "hidden",
  whiteSpace: "pre",
});

/**
 * Measures the width of text as the element would render it,
 * accounting for its font and letter-spacing.
 *
 * @param {string} text The text to measure.
 * @param {HTMLElement} element The element whose styles are used.
 * @returns {number} The width in pixels.
 */
const measureTextWidth = (text: string, element: HTMLElement): number => {
  const { fontFamily, fontSize, fontWeight, letterSpacing } = window.getComputedStyle(element);
  const width = calculateTextWidth(text, fontFamily, fontSize, fontWeight);
  const spacing = parseFloat(letterSpacing);

  return Number.isNaN(spacing) ? width : width + Math.max(text.length - 1, 0) * spacing;
};

/**
 * Shortens text from the middle so it fits the element, keeping its last characters
 * and its file extension, when it has one.
 *
 * @param {string} text The full text.
 * @param {HTMLElement} element The element the text is shown in.
 * @param {number} endLength The number of characters before the extension that are always shown.
 * @returns {string} The text, or the shortened text when it does not fit.
 */
const truncateMiddle = (text: string, element: HTMLElement, endLength: number): string => {
  const availableWidth = element.clientWidth;

  if (!availableWidth || measureTextWidth(text, element) <= availableWidth) {
    return text;
  }

  const extension = text.match(EXTENSION_PATTERN)?.[1] ?? "";
  const stem = extension ? text.slice(0, -extension.length) : text;
  const end = stem.length > endLength * 2 ? stem.slice(-endLength) : "";
  const suffix = `${ELLIPSIS}${end}${extension}`;

  let fits = 0;
  let tooMany = stem.length - end.length;
  while (fits < tooMany) {
    const count = Math.ceil((fits + tooMany) / 2);

    if (measureTextWidth(`${stem.slice(0, count)}${suffix}`, element) <= availableWidth) {
      fits = count;
    } else {
      tooMany = count - 1;
    }
  }

  return `${stem.slice(0, fits)}${suffix}`;
};

type Props = {
  /**
   * The text to show on a single line.
   */
  text: string;
  /**
   * The number of characters at the end of the text that are always shown.
   * A file extension is always shown in addition to these.
   *
   * @default 6
   */
  endLength?: number;
  className?: string;
};

/**
 * Shows text on a single line. When there is not enough room, the middle of the text
 * is replaced by an ellipsis, so the start, the end, and any file extension stay readable.
 */
const MiddleTruncate: FC<Props> = ({ text, endLength = 6, className }) => {
  const rootRef = useRef<HTMLSpanElement>(null);
  const [visibleText, setVisibleText] = useState(text);

  useLayoutEffect(() => {
    const root = rootRef.current;
    const fitText = (): void => setVisibleText(truncateMiddle(text, root, endLength));

    fitText();

    if (typeof ResizeObserver === "undefined") {
      return undefined;
    }

    // eslint-disable-next-line compat/compat
    const observer = new ResizeObserver(fitText);
    observer.observe(root);
    document.fonts?.ready.then(fitText).catch(() => {});

    return () => observer.disconnect();
  }, [text, endLength]);

  return (
    <StyledRoot ref={rootRef} className={className} title={text}>
      {visibleText}
    </StyledRoot>
  );
};

export default memo<Props>(MiddleTruncate);
