import { useEffect, useState } from "react";

import { buildStaticContentUrl, isRecord, Logger } from "@/utils";

/**
 * A hook to retrieve the release version from the static content repository.
 * The document is expected to be a JSON object with a non-blank string `version` property.
 *
 * @returns The release version, or "N/A" if it is unavailable.
 */
const useReleaseVersion = (): string => {
  const [version, setVersion] = useState<string>("N/A");

  useEffect(() => {
    const controller = new AbortController();

    fetch(`${buildStaticContentUrl("config/version.json")}?t=${Date.now()}`, {
      method: "GET",
      cache: "no-cache",
      signal: controller.signal,
    })
      .then((response) => {
        if (response.status !== 200) {
          throw new Error(`HTTP Error ${response.status}`);
        }

        return response.json();
      })
      .then((d: unknown) => {
        const value = isRecord(d) && typeof d.version === "string" ? d.version.trim() : "";
        if (!value) {
          throw new Error("The release version document is missing or invalid");
        }

        if (!controller.signal.aborted) {
          setVersion(value);
        }
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          Logger.error("useReleaseVersion: Unable to fetch the release version.", error);
        }
      });

    return () => controller.abort();
  }, []);

  return version;
};

export default useReleaseVersion;
