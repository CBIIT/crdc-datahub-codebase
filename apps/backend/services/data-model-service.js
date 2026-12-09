const https = require("https");
const path = require("path");

const { MDFReader } = require("mdf-reader");

const CURRENT_DEF_VERSION = "current-version";
const DEF_MODEL_FILES = "model-files";
const MODEL_CONTENT_FETCH_TIMEOUT_MS = 3000; // 3 seconds
const FALLBACK_DATA_MODELS_LIST = Object.freeze(["CDS", "ICDC", "CTDC", "PSDC"]); // Hard coded fallback, production list as of 2026-12-07

const isPlainObject = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);

class DataModelService {
  /**
   * Performs no I/O. allDataModels, hiddenDataModels, lastTTLMinutes, and contentFetchDate start as null
   * until the first successful content fetch (lastTTLMinutes: first TTL read).
   * getDataModels serves FALLBACK_DATA_MODELS_LIST until the first valid fetch.
   * @param {function(string=): Promise<object>} dataModelInfo Fetches the data model manifest; takes an optional content URL, and resolves it from the configuration when omitted
   * @param {ConfigurationService} configurationService Source of the configured model content URL and the MODEL_CONTENT TTL
   */
  constructor(dataModelInfo, configurationService) {
    this.configurationService = configurationService;
    this.dataModelManifestInfo = dataModelInfo;
    this.allDataModels = null;
    this.hiddenDataModels = null;
    this.lastTTLMinutes = null;
    this.contentFetchDate = null;
  }

  /**
   * Returns the data model (data commons) names from content.json, refreshing the cache when its TTL has expired.
   * Until the first valid fetch, returns FALLBACK_DATA_MODELS_LIST whatever includeHidden is. The hidden list
   * comes from the same fetch, so there is nothing to filter. After one valid fetch, a failed refresh serves the stale cache.
   * Always resolves to a new array; never rejects.
   * @param {boolean} [includeHidden=false] Include models flagged `isHidden: true`
   * @returns {Promise<string[]>}
   */
  async getDataModels(includeHidden = false) {
    await this.refreshDataModels();
    if (!Array.isArray(this.allDataModels)) {
      console.error(
        `Falling back to hard coded data models list, allDataModels is not an array or has not been initialized: ${this.allDataModels}`
      );
      return [...FALLBACK_DATA_MODELS_LIST];
    }
    if (includeHidden) {
      return [...this.allDataModels];
    }
    if (!Array.isArray(this.hiddenDataModels)) {
      console.error(
        `Displaying all data models, hiddenDataModels is not an array or has not been initialized: ${this.hiddenDataModels}`
      );
      return [...this.allDataModels];
    }
    return this.allDataModels.filter((model) => !this.hiddenDataModels.includes(model));
  }

  /**
   * Fetches the defined properties for a specific data common, version, and type.
   * @param {*} dataCommon
   * @param {*} version
   * @param {*} type
   * @returns Array
   */
  async getDefinedPropsByDataCommonAndType(dataCommon, version, type) {
    const dataModel = await this.getDataModelByDataCommonAndVersion(dataCommon, version);
    if (!dataModel) {
      return [];
    }
    const nodes = dataModel.nodes(type);
    if (!nodes || nodes.length === 0) {
      return [];
    }
    const definedProps = nodes?.props();
    return definedProps && definedProps.length > 0 ? definedProps : null;
  }

  /**
   * Fetches the data model based on the provided data common and version.
   * If version is not provided, it defaults to the current version defined in the model manifest.
   * @param {string} dataCommon - The common identifier for the data model.
   * @param {string} [version] - The specific version of the data model. If not provided, the current version will be used.
   * The content URL is resolved once and used for both the manifest fetch and the model file paths.
   * @returns {Promise<import('mdf-reader').MDFReader|[]>} Parsed model, or `[]` when inputs or manifest are missing
   * @throws {Error} - Throws an error if the model content URL is not configured, or if the model definition cannot be found.
   */
  async getDataModelByDataCommonAndVersion(dataCommon, version) {
    if (!dataCommon) {
      return [];
    }
    const contentURL = await this.configurationService.getModelContentURL();
    if (!contentURL) {
      throw new Error("Unable to load the data model: the model content URL is not configured");
    }
    const contents = await this.dataModelManifestInfo(contentURL);
    if (!contents) {
      return [];
    }
    const modelDefinition = contents[dataCommon];
    if (!version) {
      version = modelDefinition[CURRENT_DEF_VERSION];
    }

    const dataModelDir = path.join(path.dirname(contentURL), dataCommon, version);
    const dataModelFileNameArr = modelDefinition[DEF_MODEL_FILES];
    const dataModelFilePathArr = dataModelFileNameArr.map((fileName) =>
      path.join(dataModelDir, fileName)
    );

    // read data model files in github by http and MDFReader
    if (!dataModelFilePathArr.every((filePath) => filePath.startsWith("http"))) {
      return [];
    }
    const dataModelHold = dataModelFilePathArr.map(
      (filePath) =>
        // read data model files in github by http
        new Promise((resolve, reject) => {
          https
            .get(filePath, (response) => {
              let data = "";
              response.on("data", (chunk) => {
                data += chunk;
              });
              response.on("end", () => {
                resolve(data);
              });
            })
            .on("error", (error) => {
              reject(error);
            });
        })
    );

    if (dataModelHold.length === 0) {
      throw new Error(`Failed to find data model definition for ${dataCommon} version ${version}`);
    }

    const fileContents = await Promise.all(dataModelHold);
    return new MDFReader(...fileContents);
  }

  /**
   * Filters out hidden data models from the given list of data commons.
   * @deprecated Use getDataModels() instead. Removed once callers are migrated.
   * @param {string[]} dataCommonsList - The list of data commons to filter.
   * @returns {Promise<string[]>} The filtered list of data commons. Empty (without refreshing) for an empty or invalid list.
   */
  async removeHiddenDataModels(dataCommonsList) {
    if (!Array.isArray(dataCommonsList)) {
      console.warn("Hidden Model Filtering: Invalid data commons list; returning empty list");
      return [];
    }
    if (dataCommonsList.length === 0) {
      return [];
    }
    await this.refreshHiddenModels();
    if (!Array.isArray(this.hiddenDataModels)) {
      console.error(
        "Hidden Model Filtering: Invalid hidden data models list; returning original list"
      );
      return dataCommonsList;
    }
    return dataCommonsList.filter((dataCommon) => !this.hiddenDataModels.includes(dataCommon));
  }

  /**
   * Whether the given model is hidden.
   * @deprecated Use getDataModels() instead. Removed once callers are migrated.
   * @param {string} modelName Data model (data commons) name
   * @returns {Promise<boolean>}
   */
  async isModelHidden(modelName) {
    if (typeof modelName !== "string") {
      console.warn("Hidden Model Check: Invalid model name; returning true");
      return true;
    }
    await this.refreshHiddenModels();
    if (!Array.isArray(this.hiddenDataModels)) {
      console.error("Hidden Model Check: Invalid hidden data models list; returning false");
      return false;
    }
    return this.hiddenDataModels.includes(modelName);
  }

  /**
   * Reads the TTL from MODEL_CONTENT on every call, then refetches content.json when the cache has expired.
   * A null contentFetchDate means no valid fetch yet, so the cache is always treated as expired.
   * If the TTL read fails or is invalid, the last TTL read successfully is used (24 hours while lastTTLMinutes is null).
   * A failed fetch or invalid content (see _isValidContent) leaves allDataModels, hiddenDataModels and contentFetchDate unchanged.
   * Never rejects; errors are logged.
   * @returns {Promise<void>}
   */
  async refreshDataModels() {
    try {
      const ttlMinutes = await this.configurationService.getModelContentTTLMinutes(
        this.lastTTLMinutes
      );
      this.lastTTLMinutes = ttlMinutes;
      if (
        this.contentFetchDate !== null &&
        !this._isContentExpired(this.contentFetchDate, ttlMinutes)
      ) {
        return;
      }
      console.log("Refreshing data models");
      const content = await this._fetchContent();
      if (!this._isValidContent(content)) {
        console.warn("Model content unavailable or invalid");
        if (this.contentFetchDate === null) {
          console.warn("Using the hard coded data model list as a fallback");
        } else {
          console.warn("Using the stale cached data model list as a fallback");
        }
        return;
      }
      this._updateDataModels(content);
      this._updateHiddenModels(content);
      this.contentFetchDate = new Date();
      console.log("Data models refreshed");
    } catch (error) {
      console.error("Unable to refresh data models: ", error.message);
    }
  }

  /**
   * Temporary shim that keeps existing callers working until they move to getDataModels().
   * @deprecated Use refreshDataModels() instead.
   * @returns {Promise<void>}
   */
  async refreshHiddenModels() {
    await this.refreshDataModels();
  }

  async _fetchContent() {
    const contentURL = await this.configurationService.getModelContentURL();
    if (!contentURL) {
      return null;
    }
    try {
      const response = await fetch(contentURL, {
        signal: AbortSignal.timeout(MODEL_CONTENT_FETCH_TIMEOUT_MS),
      });
      if (!response?.ok) {
        console.error(`Unable to fetch model content from ${contentURL}: ${response?.status}`);
        return null;
      }
      return await response.json();
    } catch (error) {
      if (error?.name === "TimeoutError") {
        console.error(
          `Timed out after ${MODEL_CONTENT_FETCH_TIMEOUT_MS}ms fetching model content from ${contentURL}`
        );
      } else {
        console.error(`Unable to fetch model content from ${contentURL}:`, error);
      }
      return null;
    }
  }

  /**
   * Whether the fetched content can be used: a plain object with at least one model definition (object-valued entry).
   * @param {*} content Parsed content.json
   * @returns {boolean}
   */
  // eslint-disable-next-line class-methods-use-this
  _isValidContent(content) {
    return isPlainObject(content) && Object.values(content).some((model) => isPlainObject(model));
  }

  /**
   * Replaces allDataModels with the names of the model definitions (object-valued entries) in the content.
   * @param {object} content Validated model content keyed by data model (data commons) name
   */
  _updateDataModels(content) {
    this.allDataModels = Object.entries(content)
      .filter(([, model]) => isPlainObject(model))
      .map(([modelName]) => modelName);
  }

  /**
   * Replaces hiddenDataModels with the names of models flagged `isHidden: true` in the content.
   * @param {object} [content] Model content keyed by data model (data commons) name
   */
  _updateHiddenModels(content) {
    this.hiddenDataModels = Object.entries(content ?? {})
      .filter(([, model]) => model?.isHidden === true)
      .map(([modelName]) => modelName);
  }

  // Kept as an instance method so it can be spied on; it does not need instance state.
  // eslint-disable-next-line class-methods-use-this
  _isContentExpired(contentFetchDate, ttlMinutes) {
    try {
      if (!(contentFetchDate instanceof Date)) {
        throw new TypeError("Invalid contentFetchDate");
      }
      const ageMs = Date.now() - contentFetchDate.getTime();
      if (!Number.isFinite(ageMs)) {
        throw new TypeError("Invalid contentFetchDate");
      }
      if (typeof ttlMinutes !== "number" || !Number.isFinite(ttlMinutes)) {
        throw new TypeError("Invalid ttlMinutes");
      }
      const ttlMs = ttlMinutes * 60 * 1000;
      if (ageMs < ttlMs) {
        return false;
      }
    } catch {
      let fetchDateIsValid = false;
      try {
        fetchDateIsValid =
          contentFetchDate instanceof Date && Number.isFinite(contentFetchDate.getTime());
      } catch {
        fetchDateIsValid = false;
      }
      if (!fetchDateIsValid) {
        console.warn(
          "Invalid contentFetchDate; treating cached content as expired:",
          contentFetchDate
        );
      }
      if (typeof ttlMinutes !== "number" || !Number.isFinite(ttlMinutes)) {
        console.warn("Invalid ttlMinutes; treating cached content as expired:", ttlMinutes);
      }
    }
    return true;
  }
}

module.exports = DataModelService;
