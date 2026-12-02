import { createContext, FC, useContext, useEffect, useState } from "react";

import env from "@/env";
import { Logger } from "@/utils/logger";

import { useFeatureFlag } from "./FeatureFlagsContext";

const NetriasUrlContext = createContext<string | undefined | null>(null);

/**
 * Provides the pre-submission check URL once it is available.
 *
 * @returns The HTTPS URL, or undefined while unavailable.
 */
export const useNetriasUrl = (): string | undefined => {
  const url = useContext(NetriasUrlContext);
  if (url === null) {
    throw new Error("useNetriasUrl cannot be used outside of the NetriasUrlProvider component");
  }

  return url;
};

/**
 * Loads the temporary Netrias configuration as soon as NETRIAS is enabled.
 *
 * @note Remove this provider when the dynamic URL is no longer required.
 * @returns The Netrias URL provider component.
 */
export const NetriasUrlProvider: FC<{ children: React.ReactNode }> = ({ children }) => {
  const enabled = useFeatureFlag("isNetriasEnabled");
  const [url, setUrl] = useState<string>();

  useEffect(() => {
    if (!enabled || url) {
      return undefined;
    }

    const controller = new AbortController();
    const tier = env.VITE_DEV_TIER?.trim().toLowerCase() || "prod";

    fetch(
      `https://raw.githubusercontent.com/CBIIT/crdc-datahub-static-content/refs/heads/${tier}/config/netrias-url.txt`,
      { signal: controller.signal }
    )
      .then(async (response) => {
        if (!response.ok) {
          throw new Error(`Unable to fetch Netrias URL: HTTP ${response.status}`);
        }

        const value = (await response.text()).trim();
        if (new URL(value).protocol !== "https:") {
          throw new Error("Netrias URL must use HTTPS");
        }

        if (!controller.signal.aborted) {
          setUrl(value);
        }
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          Logger.error("NetriasUrlProvider: Unable to load the pre-submission check URL", error);
        }
      });

    return () => controller.abort();
  }, [enabled, url]);

  return <NetriasUrlContext.Provider value={url}>{children}</NetriasUrlContext.Provider>;
};
