import * as utils from "./attachmentUtils";

const makeFile = (name: string, sizeInMB = 1): File => {
  const file = new File(["content"], name);
  Object.defineProperty(file, "size", { value: sizeInMB * 1024 * 1024 });
  return file;
};

describe("formatFileSize", () => {
  it.each<[number, string]>([
    [0, "0 B"],
    [1023, "1023 B"],
    [1024, "1 KB"],
    [2048, "2 KB"],
    [1024 * 1024, "1 MB"],
    [1258291, "1.2 MB"],
    [50 * 1024 * 1024, "50 MB"],
  ])("should format %d bytes as %s", (sizeBytes, expected) => {
    expect(utils.formatFileSize(sizeBytes)).toBe(expected);
  });
});

describe("describeFile", () => {
  it("should describe a file by its type and size", () => {
    expect(utils.describeFile("study-metadata.pdf", 1258291)).toBe("PDF • 1.2 MB");
  });

  it("should use the last extension of the file name as the type", () => {
    expect(utils.describeFile("archive.final.docx", 2048)).toBe("DOCX • 2 KB");
  });

  it.each<string>(["README", ".gitignore", "notes."])(
    "should only describe the size of a file without a type (%s)",
    (fileName) => {
      expect(utils.describeFile(fileName, 2048)).toBe("2 KB");
    }
  );
});

describe("attachFiles", () => {
  it.each<string>(["form.pdf", "notes.doc", "notes.docx", "scan.png", "photo.jpg", "photo.jpeg"])(
    "should accept a %s file",
    (fileName) => {
      const file = makeFile(fileName);

      expect(utils.attachFiles(0, [file])).toEqual({ accepted: [file], notices: [] });
    }
  );

  it("should accept a file type regardless of letter case", () => {
    const file = makeFile("SCAN.PDF");

    expect(utils.attachFiles(0, [file]).accepted).toEqual([file]);
  });

  it("should not accept a file that is not an accepted type", () => {
    const result = utils.attachFiles(0, [makeFile("setup.exe")]);

    expect(result.accepted).toEqual([]);
    expect(result.notices).toEqual([
      "One or more files were not added because only PDF, DOC, DOCX, PNG, and JPG files are accepted.",
    ]);
  });

  it("should accept a file of exactly 50 MB", () => {
    const file = makeFile("scan.pdf", 50);

    expect(utils.attachFiles(0, [file]).accepted).toEqual([file]);
  });

  it("should not accept a file over 50 MB", () => {
    const result = utils.attachFiles(0, [makeFile("scan.pdf", 50.1)]);

    expect(result.accepted).toEqual([]);
    expect(result.notices).toEqual([
      "One or more files were not added because the maximum file size is 50 MB.",
    ]);
  });

  it("should not accept more than 5 files in total", () => {
    const files = Array.from({ length: 3 }, (_, index) => makeFile(`file-${index}.png`));

    const result = utils.attachFiles(3, files);

    expect(result.accepted).toEqual(files.slice(0, 2));
    expect(result.notices).toEqual([
      "One or more files were not added because a maximum of 5 attachments is allowed per message.",
    ]);
  });

  it("should accept the valid files when others are not accepted", () => {
    const valid = makeFile("form.pdf");

    const result = utils.attachFiles(0, [makeFile("setup.exe"), valid, makeFile("big.png", 60)]);

    expect(result.accepted).toEqual([valid]);
    expect(result.notices).toHaveLength(2);
  });

  it("should give one notice when several files are not accepted for the same reason", () => {
    const result = utils.attachFiles(0, [makeFile("setup.exe"), makeFile("run.sh")]);

    expect(result.notices).toHaveLength(1);
  });
});

describe("uploadAttachment", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("should resolve once the file is uploaded", async () => {
    const upload = utils.uploadAttachment(makeFile("form.pdf"), new AbortController().signal);

    await vi.runAllTimersAsync();

    await expect(upload).resolves.toBeUndefined();
  });

  it("should reject when the upload is stopped", async () => {
    const controller = new AbortController();
    const upload = utils.uploadAttachment(makeFile("form.pdf"), controller.signal);

    controller.abort(new Error("Removed"));

    await expect(upload).rejects.toThrow("Removed");
  });
});

describe("downloadAttachment", () => {
  it("should reject until attachments can be downloaded", async () => {
    const attachment = { _id: "file-1", fileName: "form.pdf", fileSizeBytes: 1024 };

    await expect(utils.downloadAttachment(attachment)).rejects.toThrow(
      "Attachments can't be downloaded yet."
    );
  });
});
