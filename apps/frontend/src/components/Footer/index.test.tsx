import { render, TestRouter, waitFor } from "@/test-utils";

import Footer from "./index";

const mockUseMediaQuery = vi.fn();
vi.mock("@mui/material", async () => ({
  ...(await vi.importActual("@mui/material")),
  useMediaQuery: (query: string) => mockUseMediaQuery(query),
}));

const mockUseReleaseVersion = vi.fn<() => string>();
vi.mock("@/hooks/useReleaseVersion", () => ({
  default: () => mockUseReleaseVersion(),
}));

describe("Basic Functionality", () => {
  beforeEach(() => {
    mockUseReleaseVersion.mockReturnValue("N/A");
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("should display the release version in the desktop footer", () => {
    mockUseMediaQuery.mockImplementation(() => false);
    mockUseReleaseVersion.mockReturnValue("3.7.2");

    const { getByTestId } = render(<Footer />, {
      wrapper: (p) => <TestRouter {...p} />,
    });

    expect(getByTestId("desktop-footer")).toHaveTextContent("Current Version: 3.7.2");
  });

  it("should display the release version in the tablet footer", () => {
    mockUseMediaQuery.mockImplementation(
      (query: string) => query === "(min-width: 768px) and (max-width: 1024px)"
    );
    mockUseReleaseVersion.mockReturnValue("3.7.2");

    const { getByTestId } = render(<Footer />, {
      wrapper: (p) => <TestRouter {...p} />,
    });

    expect(getByTestId("tablet-footer")).toHaveTextContent("Current Version: 3.7.2");
  });

  it("should display the release version in the mobile footer", () => {
    mockUseMediaQuery.mockImplementation((query: string) => query === "(max-width: 767px)");
    mockUseReleaseVersion.mockReturnValue("3.7.2");

    const { getByTestId } = render(<Footer />, {
      wrapper: (p) => <TestRouter {...p} />,
    });

    expect(getByTestId("mobile-footer")).toHaveTextContent("Current Version: 3.7.2");
  });

  it("should render the desktop footer for large screens", () => {
    mockUseMediaQuery.mockImplementation(() => false); // Mobile + tablet = false

    const { getByTestId, queryByTestId } = render(<Footer />, {
      wrapper: (p) => <TestRouter {...p} />,
    });

    expect(getByTestId("desktop-footer")).toBeInTheDocument();
    expect(queryByTestId("tablet-footer")).not.toBeInTheDocument();
    expect(queryByTestId("mobile-footer")).not.toBeInTheDocument();
  });

  it("should render the tablet footer for medium screens", async () => {
    mockUseMediaQuery.mockImplementation(
      (query: string) => query === "(min-width: 768px) and (max-width: 1024px)"
    );

    const { getByTestId, queryByTestId } = render(<Footer />, {
      wrapper: (p) => <TestRouter {...p} />,
    });

    expect(queryByTestId("desktop-footer")).not.toBeInTheDocument();
    await waitFor(() => {
      expect(getByTestId("tablet-footer")).toBeInTheDocument();
    });
    expect(queryByTestId("mobile-footer")).not.toBeInTheDocument();
  });

  it("should render the mobile footer for small screens", () => {
    mockUseMediaQuery.mockImplementation((query: string) => query === "(max-width: 767px)");

    const { getByTestId, queryByTestId } = render(<Footer />, {
      wrapper: (p) => <TestRouter {...p} />,
    });

    expect(queryByTestId("desktop-footer")).not.toBeInTheDocument();
    expect(queryByTestId("tablet-footer")).not.toBeInTheDocument();
    expect(getByTestId("mobile-footer")).toBeInTheDocument();
  });
});
