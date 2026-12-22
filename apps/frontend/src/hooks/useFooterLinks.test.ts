import FooterData, { FOOTER_VERSION_TOKEN } from "@/config/FooterConfig";
import { renderHook } from "@/test-utils";

import useFooterLinks from "./useFooterLinks";

const mockUseReleaseVersion = vi.fn<() => string>();
vi.mock("@/hooks/useReleaseVersion", () => ({
  default: () => mockUseReleaseVersion(),
}));

const getItemTexts = (sections: FooterColumnSection[]): string[] =>
  sections.flatMap((section) => section.items.map((item) => item.text));

describe("useFooterLinks", () => {
  beforeEach(() => {
    mockUseReleaseVersion.mockReturnValue("3.7.2");
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("should return every section and link in the configured order", () => {
    const { result } = renderHook(() => useFooterLinks());

    expect(result.current.link_sections.map((section) => section.title)).toEqual(
      FooterData.link_sections.map((section) => section.title)
    );
    expect(
      result.current.link_sections.map((section) => section.items.map((item) => item.link))
    ).toEqual(FooterData.link_sections.map((section) => section.items.map((item) => item.link)));
    expect(result.current).toMatchObject({
      footerLogoImage: FooterData.footerLogoImage,
      footerLogoAltText: FooterData.footerLogoAltText,
      footerLogoHyperlink: FooterData.footerLogoHyperlink,
      footerStaticText: FooterData.footerStaticText,
      followUs_links: FooterData.followUs_links,
      contact_links: FooterData.contact_links,
      global_footer_links: FooterData.global_footer_links,
    });
  });

  it("should replace the version placeholder with the release version", () => {
    const { result } = renderHook(() => useFooterLinks());

    const texts = getItemTexts(result.current.link_sections);

    expect(texts).toContain("Current Version: 3.7.2");
    expect(texts.some((text) => text.includes(FOOTER_VERSION_TOKEN))).toBe(false);
  });

  it("should display N/A while the release version is unavailable", () => {
    mockUseReleaseVersion.mockReturnValue("N/A");

    const { result } = renderHook(() => useFooterLinks());

    expect(getItemTexts(result.current.link_sections)).toContain("Current Version: N/A");
  });

  it("should insert the release version literally", () => {
    mockUseReleaseVersion.mockReturnValue("1.0.0-$&");

    const { result } = renderHook(() => useFooterLinks());

    expect(getItemTexts(result.current.link_sections)).toContain("Current Version: 1.0.0-$&");
  });

  it("should not modify the static footer links", () => {
    const { result } = renderHook(() => useFooterLinks());

    expect(getItemTexts(result.current.link_sections)).toContain("Current Version: 3.7.2");
    expect(getItemTexts(FooterData.link_sections)).toContain(
      `Current Version: ${FOOTER_VERSION_TOKEN}`
    );
  });

  it("should be stable until the release version changes", () => {
    const { result, rerender } = renderHook(() => useFooterLinks());
    const initial = result.current;

    rerender();

    expect(result.current).toBe(initial);

    mockUseReleaseVersion.mockReturnValue("3.8.0");
    rerender();

    expect(result.current).not.toBe(initial);
    expect(getItemTexts(result.current.link_sections)).toContain("Current Version: 3.8.0");
  });
});
