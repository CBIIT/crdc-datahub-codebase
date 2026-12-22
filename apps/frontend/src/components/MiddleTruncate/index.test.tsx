import { axe } from "vitest-axe";

import { render } from "@/test-utils";

import MiddleTruncate from "./index";

const mockTextFitting = (characters: number) => {
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(characters);
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
    font: "",
    measureText: (text: string) => ({ width: text.length }),
  } as CanvasRenderingContext2D);
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe("Accessibility", () => {
  it("should have no accessibility violations", async () => {
    const { container } = render(<MiddleTruncate text="study-metadata.pdf" />);

    expect(await axe(container)).toHaveNoViolations();
  });
});

describe("Basic Functionality", () => {
  it("should show the text", () => {
    const { getByTitle } = render(<MiddleTruncate text="study-metadata.pdf" />);

    expect(getByTitle("study-metadata.pdf")).toHaveTextContent("study-metadata.pdf");
  });

  it("should show the new text when the text changes", () => {
    const { getByTitle, rerender } = render(<MiddleTruncate text="first.pdf" />);

    rerender(<MiddleTruncate text="second.pdf" />);

    expect(getByTitle("second.pdf")).toHaveTextContent("second.pdf");
  });
});

describe("Implementation Requirements", () => {
  it("should keep the full text available as a tooltip", () => {
    const text = "study-metadata-with-a-very-long-file-name-v2.pdf";
    const { getByTitle } = render(<MiddleTruncate text={text} />);

    expect(getByTitle(text)).toBeInTheDocument();
  });

  it("should replace the middle of text that does not fit with an ellipsis", () => {
    mockTextFitting(10);
    const { getByTitle } = render(
      <MiddleTruncate text="abcdefghijklmnopqrstuvwxyz" endLength={3} />
    );

    expect(getByTitle("abcdefghijklmnopqrstuvwxyz")).toHaveTextContent("abcd...xyz");
  });

  it("should keep the file extension of text that does not fit", () => {
    mockTextFitting(16);
    const { getByTitle } = render(
      <MiddleTruncate text="study-metadata-version-2.pdf" endLength={2} />
    );

    expect(getByTitle("study-metadata-version-2.pdf")).toHaveTextContent("study-m...-2.pdf");
  });

  it("should not shorten text that fits", () => {
    mockTextFitting(100);
    const { getByTitle } = render(<MiddleTruncate text="form.pdf" />);

    expect(getByTitle("form.pdf")).toHaveTextContent("form.pdf");
  });

  it("should apply the given class name", () => {
    const { getByTitle } = render(<MiddleTruncate text="form.pdf" className="file-name" />);

    expect(getByTitle("form.pdf")).toHaveClass("file-name");
  });
});
