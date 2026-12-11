import { useMemo } from "react";

import FooterData, { FOOTER_VERSION_TOKEN } from "@/config/FooterConfig";
import useReleaseVersion from "@/hooks/useReleaseVersion";

/**
 * Provides the footer configuration, including runtime-generated content
 * (e.g. the release version).
 *
 * @note The returned configuration is memoized and stable until the release version changes.
 * @returns The footer configuration
 */
const useFooterLinks = (): FooterConfiguration => {
  const version = useReleaseVersion();

  return useMemo<FooterConfiguration>(
    () =>
      ({
        ...FooterData,
        link_sections: FooterData.link_sections.map((section) => ({
          ...section,
          items: section.items.map((item) => ({
            ...item,
            text: item.text.replace(FOOTER_VERSION_TOKEN, () => version),
          })),
        })),
      }) satisfies FooterConfiguration,
    [version]
  );
};

export default useFooterLinks;
