import { ChangeEvent, forwardRef, useImperativeHandle, useRef } from "react";

type Props = {
  value: string;
  onChange: (value: string) => void;
  "aria-label"?: string;
};

/**
 * A textarea that stands in for the RichTextEditor, since Slate can't be typed into in jsdom.
 *
 * @example vi.mock("@/components/RichTextEditor", () => import("@/test-utils/MockRichTextEditor"));
 */
const MockRichTextEditor = forwardRef<{ reset: () => void; focus: () => void }, Props>(
  ({ value, onChange, "aria-label": ariaLabel }, ref) => {
    const textareaRef = useRef<HTMLTextAreaElement>(null);

    useImperativeHandle(
      ref,
      () => ({
        reset: () => onChange(""),
        focus: () => textareaRef.current?.focus(),
      }),
      [onChange]
    );

    const handleChange = (event: ChangeEvent<HTMLTextAreaElement>) => {
      onChange(event.target.value);
    };

    return (
      <textarea ref={textareaRef} aria-label={ariaLabel} value={value} onChange={handleChange} />
    );
  }
);

export default MockRichTextEditor;
