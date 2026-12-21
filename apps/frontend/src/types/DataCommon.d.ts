type DataCommon = {
  /**
   * The unique identifier for the Data Common.
   *
   * This value should be appear in the models repository as the key for the
   * configuration in the manifest file.
   *
   * If not present, an error will be thrown when trying to load Model Navigator.
   *
   * @todo Rename this to `_id` in the future to align with other identifiers in the system.
   * @see {@link DataCommon.displayName} for the human-readable name.
   */
  name: string;
  /**
   * The display name for the Data Common. This must be used visually in the UI.
   *
   * @see {@link ManifestAssets["display-name"]} for the source of this value.
   */
  displayName: string;
  /**
   * Indicates whether the Data Common is hidden from the UI.
   *
   * @see {@link ManifestAssets.isHidden} for the source of this value.
   */
  isHidden: boolean;
  /**
   * Submission data types supported by this Data Common.
   *
   * @see {@link ManifestAssets["allowed-data-types"]}
   */
  allowedDataTypes: SubmissionDataType[];
  /**
   * The full content manifest entry for the Data Common.
   */
  assets: ManifestAssets;
};

/**
 * The Data Commons assets file.
 * This is a JSON file that contains asset details for data models.
 * It is maintained in a CRDC Hub repository.
 */
type DataModelManifest = {
  /**
   * Mapped by Data Common name.
   *
   * @example "CDS": { ... }
   */
  [key: string]: ManifestAssets;
};

/**
 * The type definition for the Data Commons assets file.
 *
 * Imported dynamically from a CRDC Hub maintained repository.
 */
type ManifestAssets = {
  /**
   * The human-readable name of the Data Model.
   *
   * @example "GC"
   * @since 3.7.2
   */
  "display-name"?: string;
  /**
   * Data types available when creating a submission for this model.
   */
  "allowed-data-types": SubmissionDataType[];
  /**
   * Whether the Data Model is hidden from the UI.
   * If not present, the Data Model is visible.
   *
   * @since 3.7.2
   */
  isHidden?: boolean;
  /**
   * The numeric sort order of the Data Model (ascending).
   * Data Models without an order are sorted last.
   *
   * @since 3.7.2
   */
  order?: number;
  /**
   * An array of strings with an arbitrary length containing the
   * Data Model file names.
   *
   * @example ["cds-model.yaml", "cds-model-props.yaml"]
   * @since 3.1.0
   */
  "model-files": string[];
  /**
   * The file name of the Data Model README file.
   *
   * @example "cds-model-readme.md"
   * @example "README.md"
   */
  "readme-file": string;
  /**
   * The file name of the Data Model release notes file.
   *
   * @example "release-notes.md"
   */
  "release-notes": string;
  /**
   * The relative URL for the Model Navigator logo.
   *
   * @example "model-navigator-logo.png"
   * @since 3.1.0
   */
  "model-navigator-logo"?: string | null;
  /**
   * The full configuration for the Data Model Navigator instance.
   *
   * @since 3.3.0
   */
  "model-navigator-config": ModelNavigatorConfig;
  /**
   * The pre-zipped example loading file.
   *
   * @example "cds-model-loading.zip"
   */
  "loading-file": string;
  /**
   * The most-recent version of the Data Model to import
   *
   * @example "1.0"
   */
  "current-version": string | number;
  /**
   * The full list of Data Model versions.
   * Includes the most-recent version as well.
   *
   * @example ["1.0", "1.1", "1.3"]
   */
  versions: string[];
};
