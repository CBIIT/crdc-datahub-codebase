const { ConfigurationService } = require("../../services/configurationService");
const DataModelService = require("../../services/data-model-service");

const VALID_EXAMPLE = {
  TTL_MINUTES: 60 * 12,
  MODEL_CONTENT: {
    model1: {
      isHidden: true,
    },
    model2: {
      isHidden: false,
    },
    model3: {
      isHidden: true,
    },
  },
  ALL_MODELS_LIST: ["model1", "model2", "model3"],
  HIDDEN_MODELS: ["model1", "model3"],
  FILTERED_MODELS_LIST: ["model2"],
  CONTENT_URL:
    "https://raw.githubusercontent.com/CBIIT/crdc-datahub-models/refs/heads/dev2/cache/content.json",
};

function createService() {
  return new DataModelService("test-model", new ConfigurationService());
}

afterEach(() => {
  jest.restoreAllMocks();
});

describe("DataModelService constructor", () => {
  it("should initialize the cached state as null", () => {
    const service = createService();

    expect(service.allDataModels).toBeNull();
    expect(service.hiddenDataModels).toBeNull();
    expect(service.lastTTLMinutes).toBeNull();
    expect(service.contentFetchDate).toBeNull();
  });
});

describe("DataModelService.refreshDataModels when the content is not expired", () => {
  let service;

  beforeEach(() => {
    service = createService();
  });

  it("should read the TTL and not fetch content", async () => {
    const cachedDate = new Date(Date.now() - 1000);
    service.contentFetchDate = cachedDate;
    service.lastTTLMinutes = 60;
    service.hiddenDataModels = ["cached-model"];
    jest
      .spyOn(service.configurationService, "getModelContentTTLMinutes")
      .mockResolvedValue(VALID_EXAMPLE.TTL_MINUTES);
    jest.spyOn(service, "_isContentExpired").mockReturnValue(false);
    jest.spyOn(service, "_fetchContent");

    await service.refreshDataModels();

    expect(service.configurationService.getModelContentTTLMinutes).toHaveBeenCalledWith(60);
    expect(service._isContentExpired).toHaveBeenCalledWith(cachedDate, VALID_EXAMPLE.TTL_MINUTES);
    expect(service._fetchContent).not.toHaveBeenCalled();
    expect(service.hiddenDataModels).toEqual(["cached-model"]);
    expect(service.lastTTLMinutes).toBe(VALID_EXAMPLE.TTL_MINUTES);
  });
});

describe("DataModelService.refreshDataModels when the content is expired", () => {
  let service;

  beforeEach(() => {
    service = createService();
  });

  it("should refresh the hidden models list", async () => {
    const priorFetchDate = new Date(Date.now() - VALID_EXAMPLE.TTL_MINUTES * 60 * 1000 - 1);
    service.contentFetchDate = priorFetchDate;
    service.lastTTLMinutes = 60;
    jest
      .spyOn(service.configurationService, "getModelContentTTLMinutes")
      .mockResolvedValue(VALID_EXAMPLE.TTL_MINUTES);
    jest.spyOn(service, "_isContentExpired").mockReturnValue(true);
    jest.spyOn(service, "_fetchContent").mockResolvedValue(VALID_EXAMPLE.MODEL_CONTENT);
    await service.refreshDataModels();

    expect(service.configurationService.getModelContentTTLMinutes).toHaveBeenCalledWith(60);
    expect(service._isContentExpired).toHaveBeenCalledWith(
      priorFetchDate,
      VALID_EXAMPLE.TTL_MINUTES
    );
    expect(service._fetchContent).toHaveBeenCalled();
    expect(service.allDataModels).toEqual(VALID_EXAMPLE.ALL_MODELS_LIST);
    expect(service.contentFetchDate).toBeInstanceOf(Date);
    expect(service.contentFetchDate.getTime()).toBeGreaterThan(priorFetchDate.getTime());
    expect(service.hiddenDataModels).toEqual(VALID_EXAMPLE.HIDDEN_MODELS);
    expect(service.lastTTLMinutes).toBe(VALID_EXAMPLE.TTL_MINUTES);
  });
});

describe("DataModelService.refreshDataModels when the content fetch returns null", () => {
  let service;

  beforeEach(() => {
    service = createService();
  });

  it("should preserve the hidden models", async () => {
    const priorFetchDate = new Date(Date.now() - VALID_EXAMPLE.TTL_MINUTES * 60 * 1000 - 1);
    service.contentFetchDate = priorFetchDate;
    service.lastTTLMinutes = 60;
    service.hiddenDataModels = ["model1"];
    jest
      .spyOn(service.configurationService, "getModelContentTTLMinutes")
      .mockResolvedValue(VALID_EXAMPLE.TTL_MINUTES);
    jest.spyOn(service, "_isContentExpired").mockReturnValue(true);
    jest.spyOn(service, "_fetchContent").mockResolvedValue(null);
    jest.spyOn(service, "_updateHiddenModels");
    jest.spyOn(console, "warn").mockImplementation(() => {});

    await service.refreshDataModels();

    expect(service._fetchContent).toHaveBeenCalled();
    expect(service._updateHiddenModels).not.toHaveBeenCalled();
    expect(service.hiddenDataModels).toEqual(["model1"]);
    expect(service.contentFetchDate).toBe(priorFetchDate);
    expect(console.warn).toHaveBeenCalled();
  });
});

describe("DataModelService.refreshDataModels when the refresh throws", () => {
  let service;

  beforeEach(() => {
    service = createService();
  });

  it("should preserve the cached values and resolve", async () => {
    const priorFetchDate = new Date(Date.now() - VALID_EXAMPLE.TTL_MINUTES * 60 * 1000 - 1);
    service.contentFetchDate = priorFetchDate;
    service.lastTTLMinutes = 60;
    service.hiddenDataModels = ["model1"];
    jest
      .spyOn(service.configurationService, "getModelContentTTLMinutes")
      .mockRejectedValue(new Error("db error"));
    jest.spyOn(console, "error").mockImplementation(() => {});

    await service.refreshDataModels();

    expect(service.hiddenDataModels).toEqual(["model1"]);
    expect(service.contentFetchDate).toBe(priorFetchDate);
    expect(service.lastTTLMinutes).toBe(60);
    expect(console.error).toHaveBeenCalled();
  });
});

describe("DataModelService.refreshDataModels when the content has never been fetched", () => {
  let service;

  beforeEach(() => {
    service = createService();
  });

  it("should refresh and record the TTL", async () => {
    jest
      .spyOn(service.configurationService, "getModelContentTTLMinutes")
      .mockResolvedValue(VALID_EXAMPLE.TTL_MINUTES);
    jest.spyOn(service, "_fetchContent").mockResolvedValue(VALID_EXAMPLE.MODEL_CONTENT);

    await service.refreshDataModels();

    expect(service.configurationService.getModelContentTTLMinutes).toHaveBeenCalledWith(null);
    expect(service.hiddenDataModels).toEqual(VALID_EXAMPLE.HIDDEN_MODELS);
    expect(service.lastTTLMinutes).toBe(VALID_EXAMPLE.TTL_MINUTES);
    expect(service.contentFetchDate).toBeInstanceOf(Date);
  });
});

describe("DataModelService._fetchContent when the content URL is fetched successfully", () => {
  let service;

  beforeEach(() => {
    service = createService();
  });

  it("should return the parsed content", async () => {
    jest
      .spyOn(service.configurationService, "getModelContentURL")
      .mockResolvedValue(VALID_EXAMPLE.CONTENT_URL);
    jest.spyOn(global, "fetch").mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(VALID_EXAMPLE.MODEL_CONTENT),
    });

    expect(await service._fetchContent()).toEqual(VALID_EXAMPLE.MODEL_CONTENT);
    expect(service.configurationService.getModelContentURL).toHaveBeenCalled();
    expect(fetch).toHaveBeenCalledWith(VALID_EXAMPLE.CONTENT_URL, {
      signal: expect.any(AbortSignal),
    });
  });
});

describe("DataModelService._fetchContent when the content URL is missing", () => {
  let service;

  beforeEach(() => {
    service = createService();
  });

  it("should return null", async () => {
    jest.spyOn(service.configurationService, "getModelContentURL").mockResolvedValue(null);

    expect(await service._fetchContent()).toBeNull();
    expect(service.configurationService.getModelContentURL).toHaveBeenCalled();
  });
});

describe("DataModelService._fetchContent when the response cannot be read", () => {
  let service;

  beforeEach(() => {
    service = createService();
  });

  const testCases = [
    {
      name: "should return null if the content is not found",
      response: {
        ok: false,
      },
    },
    {
      name: "should return null if the content is not valid JSON",
      response: {
        ok: true,
        json: () => Promise.reject(new SyntaxError("Unexpected token o in JSON at position 1")),
      },
    },
  ];

  it.each(testCases)("$name", async ({ response }) => {
    jest
      .spyOn(service.configurationService, "getModelContentURL")
      .mockResolvedValue(VALID_EXAMPLE.CONTENT_URL);
    jest.spyOn(global, "fetch").mockResolvedValue(response);

    expect(await service._fetchContent()).toBeNull();
    expect(fetch).toHaveBeenCalledWith(VALID_EXAMPLE.CONTENT_URL, {
      signal: expect.any(AbortSignal),
    });
  });
});

describe("DataModelService._fetchContent when the fetch times out", () => {
  let service;

  beforeEach(() => {
    service = createService();
  });

  it("should return null and log the timeout", async () => {
    jest
      .spyOn(service.configurationService, "getModelContentURL")
      .mockResolvedValue(VALID_EXAMPLE.CONTENT_URL);
    jest
      .spyOn(global, "fetch")
      .mockRejectedValue(new DOMException("The operation timed out.", "TimeoutError"));
    jest.spyOn(console, "error").mockImplementation(() => {});

    expect(await service._fetchContent()).toBeNull();
    expect(console.error).toHaveBeenCalledWith(
      `Timed out after 3000ms fetching model content from ${VALID_EXAMPLE.CONTENT_URL}`
    );
  });
});

describe("DataModelService._updateHiddenModels", () => {
  let service;

  beforeEach(() => {
    service = new DataModelService("test-model");
  });

  const testCases = [
    {
      name: "should read isHidden to determine the hidden models",
      content: VALID_EXAMPLE.MODEL_CONTENT,
      expectedHiddenModels: VALID_EXAMPLE.HIDDEN_MODELS,
    },
    {
      name: "should consider all non-true isHidden to be false",
      content: {
        model1: {
          isHidden: false,
        },
        model2: {
          isHidden: null,
        },
        model3: {
          isHidden: undefined,
        },
        model4: {
          isHidden: "not-a-boolean",
        },
        model5: {},
        model6: {
          isHidden: true,
        },
      },
      expectedHiddenModels: ["model6"],
    },
  ];

  it.each(testCases)("$name", async ({ content, expectedHiddenModels }) => {
    service._updateHiddenModels(content);
    expect(service.hiddenDataModels).toEqual(expectedHiddenModels);
  });
});

describe("DataModelService._isContentExpired", () => {
  let service;

  beforeEach(() => {
    service = new DataModelService("test-model");
  });

  const ttlMinutes = VALID_EXAMPLE.TTL_MINUTES;
  const ttlMs = ttlMinutes * 60 * 1000;
  const testCases = [
    {
      name: "should return false if the content is not expired",
      contentDate: new Date(Date.now() - ttlMs + 50000),
      ttl: ttlMinutes,
      expectedRefresh: false,
    },
    {
      name: "should return true if the content age equals the ttl",
      contentDate: new Date(Date.now() - ttlMs),
      ttl: ttlMinutes,
      expectedRefresh: true,
    },
    {
      name: "should return true if the content is expired",
      contentDate: new Date(Date.now() - ttlMs - 1),
      ttl: ttlMinutes,
      expectedRefresh: true,
    },
    {
      name: "should default to true if the ttl is invalid",
      contentDate: new Date(Date.now() - ttlMs),
      ttl: "not-a-number",
      expectedRefresh: true,
    },
    {
      name: "should default to true if the content date is invalid",
      contentDate: new Date("not-a-date"),
      ttl: ttlMinutes,
      expectedRefresh: true,
    },
    {
      name: "should default to true if the content date is undefined",
      contentDate: undefined,
      ttl: ttlMinutes,
      expectedRefresh: true,
    },
    {
      name: "should default to true if the content date and ttl are not provided",
      expectedRefresh: true,
    },
  ];

  it.each(testCases)("$name", async ({ contentDate, ttl, expectedRefresh }) => {
    expect(service._isContentExpired(contentDate, ttl)).toBe(expectedRefresh);
  });
});

describe("DataModelService.getDataModels", () => {
  let service;

  beforeEach(() => {
    service = createService();
    jest.spyOn(service, "refreshDataModels").mockResolvedValue();
    jest.spyOn(console, "error").mockImplementation(() => {});
  });

  const testCases = [
    {
      name: "should return the data models list without hidden models",
      includeHidden: false,
      allDataModels: VALID_EXAMPLE.ALL_MODELS_LIST,
      hiddenDataModels: VALID_EXAMPLE.HIDDEN_MODELS,
      expectedDataModels: VALID_EXAMPLE.FILTERED_MODELS_LIST,
    },
    {
      name: "should return the data models list including hidden models",
      includeHidden: true,
      allDataModels: VALID_EXAMPLE.ALL_MODELS_LIST,
      hiddenDataModels: VALID_EXAMPLE.HIDDEN_MODELS,
      expectedDataModels: VALID_EXAMPLE.ALL_MODELS_LIST,
    },
    {
      name: "should return an empty list when the allDataModels is empty",
      includeHidden: false,
      allDataModels: [],
      hiddenDataModels: VALID_EXAMPLE.HIDDEN_MODELS,
      expectedDataModels: [],
    },
    {
      name: "should return the full list when hiddenDataModels is empty",
      includeHidden: false,
      allDataModels: VALID_EXAMPLE.ALL_MODELS_LIST,
      hiddenDataModels: [],
      expectedDataModels: VALID_EXAMPLE.ALL_MODELS_LIST,
    },
  ];

  const errorTestCases = [
    {
      name: "should return the hard coded data models list when the allDataModels is undefined",
      includeHidden: false,
      allDataModels: undefined,
      hiddenDataModels: [],
      expectedDataModels: ["CDS", "ICDC", "CTDC", "PSDC"],
    },
    {
      name: "should return the hard coded data models list when the allDataModels is null",
      includeHidden: false,
      allDataModels: null,
      hiddenDataModels: [],
      expectedDataModels: ["CDS", "ICDC", "CTDC", "PSDC"],
    },
    {
      name: "should return the hard coded data models list when the allDataModels is not an array",
      includeHidden: false,
      allDataModels: "not-an-array",
      hiddenDataModels: [],
      expectedDataModels: ["CDS", "ICDC", "CTDC", "PSDC"],
    },
    {
      name: "should return the full list when the hiddenDataModels is undefined",
      includeHidden: false,
      allDataModels: VALID_EXAMPLE.ALL_MODELS_LIST,
      hiddenDataModels: undefined,
      expectedDataModels: VALID_EXAMPLE.ALL_MODELS_LIST,
    },
    {
      name: "should return the full list when the hiddenDataModels is null",
      includeHidden: false,
      allDataModels: VALID_EXAMPLE.ALL_MODELS_LIST,
      hiddenDataModels: null,
      expectedDataModels: VALID_EXAMPLE.ALL_MODELS_LIST,
    },
    {
      name: "should return the full list when the hiddenDataModels is not an array",
      includeHidden: false,
      allDataModels: VALID_EXAMPLE.ALL_MODELS_LIST,
      hiddenDataModels: "not-an-array",
      expectedDataModels: VALID_EXAMPLE.ALL_MODELS_LIST,
    },
  ];

  it("should return the data models list without hidden models, no includeHidden parameter", async () => {
    service.allDataModels = VALID_EXAMPLE.ALL_MODELS_LIST;
    service.hiddenDataModels = VALID_EXAMPLE.HIDDEN_MODELS;
    expect(await service.getDataModels()).toEqual(VALID_EXAMPLE.FILTERED_MODELS_LIST);
    expect(service.refreshDataModels).toHaveBeenCalled();
  });

  // Test cases
  it.each(testCases)(
    "$name",
    async ({ includeHidden, allDataModels, hiddenDataModels, expectedDataModels }) => {
      service.allDataModels = allDataModels;
      service.hiddenDataModels = hiddenDataModels;
      expect(await service.getDataModels(includeHidden)).toEqual(expectedDataModels);
      expect(service.refreshDataModels).toHaveBeenCalled();
    }
  );

  // Error test cases
  it.each(errorTestCases)(
    "$name",
    async ({ includeHidden, allDataModels, hiddenDataModels, expectedDataModels }) => {
      service.allDataModels = allDataModels;
      service.hiddenDataModels = hiddenDataModels;
      expect(await service.getDataModels(includeHidden)).toEqual(expectedDataModels);
      expect(service.refreshDataModels).toHaveBeenCalled();
      expect(console.error).toHaveBeenCalled();
    }
  );

  it("should return the full list without an error when hiddenDataModels is null and includeHidden is true", async () => {
    service.allDataModels = VALID_EXAMPLE.ALL_MODELS_LIST;
    service.hiddenDataModels = null;
    expect(await service.getDataModels(true)).toEqual(VALID_EXAMPLE.ALL_MODELS_LIST);
    expect(service.refreshDataModels).toHaveBeenCalled();
    expect(console.error).not.toHaveBeenCalled();
  });
});

describe("DataModelService._updateDataModels", () => {
  let service;

  beforeEach(() => {
    service = new DataModelService("test-model");
  });

  const testCases = [
    {
      name: "should update the data models list",
      content: VALID_EXAMPLE.MODEL_CONTENT,
      expectedDataModels: VALID_EXAMPLE.ALL_MODELS_LIST,
    },
  ];

  const invalidTestCases = [
    {
      name: "should not update the data models list if the content is null",
      content: null,
      expectedDataModels: ["unmodified"],
    },
  ];

  it.each(testCases)("$name", async ({ content, expectedDataModels }) => {
    service._updateDataModels(content);
    expect(service.allDataModels).toEqual(expectedDataModels);
  });

  it.each(invalidTestCases)("$name", async ({ content, expectedDataModels }) => {
    service.allDataModels = expectedDataModels;
    service._updateDataModels(content);
    expect(service.allDataModels).toEqual(expectedDataModels);
  });
});
