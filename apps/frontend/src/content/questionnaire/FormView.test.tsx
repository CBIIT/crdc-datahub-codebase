import { MockedProvider, MockedResponse } from "@apollo/client/testing";
import userEvent from "@testing-library/user-event";
import { FC, useMemo, useRef } from "react";
import { MemoryRouterProps } from "react-router-dom";
import { axe } from "vitest-axe";

import {
  Context as AuthContext,
  ContextState as AuthContextState,
  Status as AuthStatus,
} from "@/components/Contexts/AuthContext";
import {
  FeatureFlagsContext,
  FeatureFlagsCtxState,
} from "@/components/Contexts/FeatureFlagsContext";
import {
  Context as FormContext,
  ContextState as FormContextState,
  Status as FormStatus,
} from "@/components/Contexts/FormContext";
import { DEFAULT_FEATURE_FLAGS, FeatureFlags } from "@/config/FeatureFlags";
import { query as GET_LAST_APP } from "@/graphql/getMyLastApplication";
import { fireEvent, render, waitFor, within } from "@/test-utils";
import { applicationFactory } from "@/test-utils/factories/application/ApplicationFactory";
import { authCtxStateFactory } from "@/test-utils/factories/auth/AuthCtxStateFactory";
import { userFactory } from "@/test-utils/factories/auth/UserFactory";
import { TestRouter } from "@/test-utils/TestRouter";

import FormView from "./FormView";

const mockNavigate = vi.hoisted(() => vi.fn());
const mockUsePageTitle = vi.hoisted(() => vi.fn());

vi.mock("react-router-dom", async () => ({
  ...(await vi.importActual("react-router-dom")),
  useNavigate: () => mockNavigate,
}));

const mockUseFormMode = vi.fn();
vi.mock("../../hooks/useFormMode", () => ({
  default: () => mockUseFormMode(),
}));

vi.mock("../../hooks/usePageTitle", () => ({
  default: (title: string) => mockUsePageTitle(title),
}));

let mockFormObject: FormObject | null = null;

vi.mock("./sections", async () => {
  const { useFormContext } = await vi.importActual<
    typeof import("../../components/Contexts/FormContext")
  >("../../components/Contexts/FormContext");

  return {
    default: ({ refs }: FormSectionProps) => {
      const { notifyChange } = useFormContext();
      if (refs?.getFormObjectRef) {
        refs.getFormObjectRef.current = () => mockFormObject;
      }
      return (
        <div data-testid="mock-section">
          Mock Section
          <input aria-label="mock input" data-testid="mock-input" defaultValue="saved" />
          <button type="button" data-testid="mock-picker-change" onClick={() => notifyChange()}>
            picker change
          </button>
        </div>
      );
    },
  };
});

vi.mock("../../components/PageBanner", () => ({
  default: () => <div data-testid="mock-page-banner">Mock Banner</div>,
}));

vi.mock("../../components/ProgressBar/ProgressBar", () => ({
  default: () => <div data-testid="mock-progress-bar">Mock ProgressBar</div>,
}));

vi.mock("../../components/StatusBar/StatusBar", () => ({
  default: () => <div data-testid="mock-status-bar">Mock StatusBar</div>,
}));

vi.mock("../../components/SuspenseLoader", () => ({
  default: () => <div data-testid="mock-loader">Loading...</div>,
}));

vi.mock("../../components/RichTextEditor", () => {
  // eslint-disable-next-line @typescript-eslint/no-var-requires, global-require
  const { forwardRef } = require("react");
  return {
    default: forwardRef(
      ({
        value,
        onChange,
        onTextLengthChange,
        "data-testid": dataTestId,
        placeholder,
        disabled,
      }: {
        value: string;
        onChange: (v: string) => void;
        onTextLengthChange?: (n: number) => void;
        "data-testid"?: string;
        placeholder?: string;
        disabled?: boolean;
      }) => (
        <div data-testid={dataTestId}>
          <textarea
            placeholder={placeholder}
            disabled={disabled}
            value={value}
            onChange={(e) => {
              onChange(e.target.value);
              onTextLengthChange?.(e.target.value.length);
            }}
          />
        </div>
      )
    ),
  };
});

vi.mock("../../components/CancelApplicationButton", () => ({
  default: () => <div data-testid="mock-cancel-button">Cancel</div>,
}));

const completedSections: Section[] = [
  { name: "A", status: "Completed" },
  { name: "B", status: "Completed" },
  { name: "C", status: "Completed" },
  { name: "D", status: "Completed" },
];

const baseFormCtxState: FormContextState = {
  status: FormStatus.LOADED,
  formRef: { current: null },
  data: applicationFactory.build({
    _id: "test-app-id",
    status: "In Review",
    questionnaireData: {
      sections: completedSections,
    } as QuestionnaireData,
  }),
  approveForm: vi.fn(),
  inquireForm: vi.fn(),
  rejectForm: vi.fn(),
};

const noChangesTooltip =
  "No changes have been made. Please make edits to the form then click save.";

const editFormState = (overrides: Partial<FormContextState> = {}): FormContextState => ({
  ...baseFormCtxState,
  data: applicationFactory.build({
    ...baseFormCtxState.data,
    status: "In Progress",
    questionnaireData: { sections: completedSections } as QuestionnaireData,
  }),
  ...overrides,
});

const unchangedFormObject = (): FormObject => ({
  ref: { current: document.createElement("form") },
  data: { sections: completedSections } as QuestionnaireData,
});

const changedFormObject = (): FormObject => ({
  ref: { current: document.createElement("form") },
  data: {
    sections: [{ name: "A", status: "In Progress" }],
  } as QuestionnaireData,
});

const baseAuthCtxState: AuthContextState = authCtxStateFactory.build({
  status: AuthStatus.LOADED,
  isLoggedIn: true,
  user: userFactory.build({
    _id: "reviewer-user",
    role: "Admin",
    permissions: [
      "submission_request:view",
      "submission_request:create",
      "submission_request:submit",
      "submission_request:review",
    ],
  }),
});

const baseMocks: MockedResponse[] = [
  {
    request: {
      query: GET_LAST_APP,
    },
    result: {
      data: {
        getMyLastApplication: null,
      },
    },
  },
];

type ParentProps = {
  formCtxState?: FormContextState;
  authCtxState?: AuthContextState;
  flags?: Partial<FeatureFlags>;
  section?: string;
  initialEntries?: MemoryRouterProps["initialEntries"];
};

const TestParent: FC<ParentProps> = ({
  formCtxState = baseFormCtxState,
  authCtxState = baseAuthCtxState,
  flags,
  section = "REVIEW",
  initialEntries = [`/submission-request/test-app-id/${section}`],
}) => {
  const changeListeners = useRef<Set<() => void>>(new Set());
  const value = useMemo<FormContextState>(
    () => ({
      ...formCtxState,
      notifyChange: () => changeListeners.current.forEach((listener) => listener()),
      subscribeToChanges: (listener: () => void) => {
        changeListeners.current.add(listener);

        return () => {
          changeListeners.current.delete(listener);
        };
      },
    }),
    [formCtxState]
  );
  const flagsValue = useMemo<FeatureFlagsCtxState>(
    () => ({ status: "LOADED", flags: { ...DEFAULT_FEATURE_FLAGS, ...flags } }),
    [flags]
  );

  return (
    <TestRouter initialEntries={initialEntries}>
      <MockedProvider mocks={baseMocks}>
        <FeatureFlagsContext.Provider value={flagsValue}>
          <AuthContext.Provider value={authCtxState}>
            <FormContext.Provider value={value}>
              <FormView section={section} />
            </FormContext.Provider>
          </AuthContext.Provider>
        </FeatureFlagsContext.Provider>
      </MockedProvider>
    </TestRouter>
  );
};

describe("Accessibility", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFormObject = null;
  });

  it("should have no violations", async () => {
    mockUseFormMode.mockReturnValue({ formMode: "Review", readOnlyInputs: true });

    const { container } = render(<TestParent />);

    const result = await axe(container);
    expect(result).toHaveNoViolations();
  });
});

describe("Basic Functionality", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFormObject = null;
  });

  it("should render without crashing", () => {
    mockUseFormMode.mockReturnValue({ formMode: "Review", readOnlyInputs: true });

    const { getByTestId } = render(<TestParent />);

    expect(getByTestId("mock-page-banner")).toBeInTheDocument();
    expect(getByTestId("mock-section")).toBeInTheDocument();
  });

  it("should render Edit mode controls on a non-review section", () => {
    mockUseFormMode.mockReturnValue({ formMode: "Edit", readOnlyInputs: false });

    const { getByText, queryByRole } = render(<TestParent section="A" />);

    expect(getByText("Save")).toBeInTheDocument();
    expect(getByText("Next")).toBeInTheDocument();
    expect(queryByRole("button", { name: "Approve" })).not.toBeInTheDocument();
    expect(queryByRole("button", { name: "Reject" })).not.toBeInTheDocument();
    expect(
      queryByRole("button", { name: "Request Additional Information" })
    ).not.toBeInTheDocument();
  });

  it("should render Review mode controls on the review section", () => {
    mockUseFormMode.mockReturnValue({ formMode: "Review", readOnlyInputs: true });

    const { getByRole, queryByText } = render(<TestParent section="REVIEW" />);

    expect(getByRole("button", { name: "Approve" })).toBeInTheDocument();
    expect(getByRole("button", { name: "Reject" })).toBeInTheDocument();
    expect(getByRole("button", { name: "Request Additional Information" })).toBeInTheDocument();
    expect(queryByText("Save")).not.toBeInTheDocument();
    expect(queryByText("Next")).not.toBeInTheDocument();
  });

  it("should set the page title without the legacy new id", () => {
    mockUseFormMode.mockReturnValue({ formMode: "Edit", readOnlyInputs: false });

    const newFormState: FormContextState = {
      ...baseFormCtxState,
      data: applicationFactory.build({
        ...baseFormCtxState.data,
        _id: "new",
        questionnaireData: baseFormCtxState.data.questionnaireData,
      }),
    };

    render(
      <TestParent
        section="A"
        initialEntries={["/submission-request/new/A"]}
        formCtxState={newFormState}
      />
    );

    expect(mockUsePageTitle).toHaveBeenCalledWith("Submission Request");
  });

  it("should replace the temporary new route with the persisted id after save", async () => {
    mockUseFormMode.mockReturnValue({ formMode: "Edit", readOnlyInputs: false });

    const newFormState: FormContextState = {
      ...baseFormCtxState,
      data: applicationFactory.build({
        ...baseFormCtxState.data,
        _id: "new",
        questionnaireData: baseFormCtxState.data.questionnaireData,
      }),
    };

    const savedFormState: FormContextState = {
      ...baseFormCtxState,
      data: applicationFactory.build({
        ...baseFormCtxState.data,
        _id: "persisted-form-id",
        questionnaireData: baseFormCtxState.data.questionnaireData,
      }),
    };

    const { rerender } = render(
      <TestParent
        section="A"
        initialEntries={["/submission-request/new/A"]}
        formCtxState={newFormState}
      />
    );

    rerender(
      <TestParent
        section="A"
        initialEntries={["/submission-request/new/A"]}
        formCtxState={savedFormState}
      />
    );

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith("/submission-request/persisted-form-id/A", {
        replace: true,
        preventScrollReset: true,
      });
    });
  });

  it("should handle getMyLastApplication returning null when saving Section A", async () => {
    mockUseFormMode.mockReturnValue({ formMode: "Edit", readOnlyInputs: false });

    const mockSections: Section[] = [
      { name: "A", status: "Not Started" },
      { name: "B", status: "Not Started" },
      { name: "C", status: "In Progress" },
      { name: "D", status: "Not Started" },
    ];

    mockFormObject = {
      ref: { current: document.createElement("form") },
      data: { sections: mockSections } as QuestionnaireData,
    };

    const setDataMock = vi
      .fn()
      .mockResolvedValue({ status: "success", id: baseFormCtxState.data._id });

    const formCtxState: FormContextState = {
      ...baseFormCtxState,
      setData: setDataMock,
    };

    const { getByText, getByTestId } = render(
      <TestParent section="A" formCtxState={formCtxState} />
    );

    const saveButton = getByText("Save").closest("button");
    fireEvent.input(getByTestId("mock-section"));
    await waitFor(() => expect(saveButton).toBeEnabled());

    userEvent.click(saveButton);

    await waitFor(() => {
      expect(setDataMock).toHaveBeenCalled();
    });

    expect(global.mockEnqueue).toHaveBeenCalledWith(
      "Your changes for the Principal Investigator and Contact section have been successfully saved.",
      { variant: "success" }
    );
  });
});

describe("Implementation Requirements", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFormObject = null;
  });

  it("should render the Approve ReviewFormDialog with correct props", async () => {
    mockUseFormMode.mockReturnValue({ formMode: "Review", readOnlyInputs: true });

    const { getByText, getByRole } = render(<TestParent />);

    userEvent.click(getByRole("button", { name: "Approve" }));

    await waitFor(() => {
      expect(getByText("Approve Submission Request")).toBeInTheDocument();
    });
    expect(getByText("Confirm to Approve")).toBeInTheDocument();
    expect(getByText("Require Data Model changes")).toBeInTheDocument();
    expect(
      getByText("Require Risk Mitigation document & De-identification protocol")
    ).toBeInTheDocument();
  });

  it("should send the correct properties to approveForm on confirm", async () => {
    mockUseFormMode.mockReturnValue({ formMode: "Review", readOnlyInputs: true });
    mockFormObject = {
      ref: { current: document.createElement("form") },
      data: {
        sections: completedSections,
      } as QuestionnaireData,
    };

    const { getByRole, getByTestId } = render(<TestParent />);

    userEvent.click(getByRole("button", { name: "Approve" }));

    await waitFor(() => {
      expect(getByTestId("pendingModelChange-checkbox")).toBeInTheDocument();
    });

    userEvent.click(getByTestId("pendingModelChange-checkbox"));
    userEvent.click(getByTestId("pendingImageDeIdentification-checkbox"));

    const textarea = within(getByTestId("review-comment")).getByRole("textbox");
    userEvent.type(textarea, "Approved with conditions");

    userEvent.click(getByTestId("review-form-dialog-confirm-button"));

    await waitFor(() => {
      expect(baseFormCtxState.approveForm).toHaveBeenCalledWith(
        {
          reviewComment: "Approved with conditions",
          pendingModelChange: true,
          pendingImageDeIdentification: true,
        },
        true
      );
    });
  });

  it("should render the Reject ReviewFormDialog with correct props", async () => {
    mockUseFormMode.mockReturnValue({ formMode: "Review", readOnlyInputs: true });

    const { getByText, getByRole } = render(<TestParent />);

    userEvent.click(getByRole("button", { name: "Reject" }));

    await waitFor(() => {
      expect(getByText("Reject Submission Request")).toBeInTheDocument();
    });
    expect(getByText("Confirm to Reject")).toBeInTheDocument();
  });

  it("should render the Inquire ReviewFormDialog with correct props", async () => {
    mockUseFormMode.mockReturnValue({ formMode: "Review", readOnlyInputs: true });

    const { getByText, getByRole } = render(<TestParent />);

    userEvent.click(getByRole("button", { name: "Request Additional Information" }));

    await waitFor(() => {
      expect(getByText("Request Additional Changes")).toBeInTheDocument();
    });
    expect(getByText("Confirm to move to Inquired")).toBeInTheDocument();
  });

  it.each([
    { action: "Approve", contextFn: "approveForm" },
    { action: "Reject", contextFn: "rejectForm" },
    { action: "Request Additional Information", contextFn: "inquireForm" },
  ] as const)(
    "should only call $contextFn once when the $action confirm button is clicked repeatedly",
    async ({ action, contextFn }) => {
      mockUseFormMode.mockReturnValue({ formMode: "Review", readOnlyInputs: true });
      mockFormObject = {
        ref: { current: document.createElement("form") },
        data: { sections: completedSections } as QuestionnaireData,
      };

      const { getByRole, getByTestId } = render(<TestParent />);

      userEvent.click(getByRole("button", { name: action }));

      await waitFor(() => {
        expect(getByTestId("review-comment")).toBeInTheDocument();
      });

      userEvent.type(
        within(getByTestId("review-comment")).getByRole("textbox"),
        "mock review comment"
      );

      const confirmButton = getByTestId("review-form-dialog-confirm-button");
      userEvent.click(confirmButton);
      userEvent.click(confirmButton, null, { skipPointerEventsCheck: true });
      userEvent.click(confirmButton, null, { skipPointerEventsCheck: true });

      await waitFor(() => {
        expect(baseFormCtxState[contextFn]).toHaveBeenCalledTimes(1);
      });

      expect(baseFormCtxState[contextFn]).toHaveBeenCalledTimes(1);
    }
  );

  it("should label the inquire button 'Return request to user' when inquiring without a comment is enabled", () => {
    mockUseFormMode.mockReturnValue({ formMode: "Review", readOnlyInputs: true });

    const { getByRole } = render(
      <TestParent flags={{ isSRFInquireWithoutCommentEnabled_4007: true }} />
    );

    expect(getByRole("button", { name: "Return request to user" })).toBeInTheDocument();
  });

  it("should show a confirmation dialog instead of the review comment dialog when 'Return request to user' is clicked", async () => {
    mockUseFormMode.mockReturnValue({ formMode: "Review", readOnlyInputs: true });

    const { getByRole, findByRole, queryByTestId } = render(
      <TestParent flags={{ isSRFInquireWithoutCommentEnabled_4007: true }} />
    );

    userEvent.click(getByRole("button", { name: "Return request to user" }));

    const dialog = await findByRole("dialog");
    expect(within(dialog).getByText("Return request to user")).toBeInTheDocument();
    expect(
      within(dialog).getByText(
        "Are you sure you want to move this submission request to Inquired and return it to the user?"
      )
    ).toBeInTheDocument();
    expect(queryByTestId("review-comment")).not.toBeInTheDocument();
  });

  it("should close the confirmation without inquiring when cancel is clicked", async () => {
    mockUseFormMode.mockReturnValue({ formMode: "Review", readOnlyInputs: true });

    const { getByRole, getByTestId, queryByRole } = render(
      <TestParent flags={{ isSRFInquireWithoutCommentEnabled_4007: true }} />
    );

    userEvent.click(getByRole("button", { name: "Return request to user" }));
    userEvent.click(getByTestId("return-request-dialog-cancel-button"));

    await waitFor(() => {
      expect(queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(baseFormCtxState.inquireForm).not.toHaveBeenCalled();
  });

  it("should inquire without a comment and navigate to the list when confirm is clicked", async () => {
    mockUseFormMode.mockReturnValue({ formMode: "Review", readOnlyInputs: true });
    mockFormObject = {
      ref: { current: document.createElement("form") },
      data: { sections: completedSections } as QuestionnaireData,
    };
    vi.mocked(baseFormCtxState.inquireForm).mockResolvedValueOnce("test-app-id");

    const { getByRole, getByTestId } = render(
      <TestParent flags={{ isSRFInquireWithoutCommentEnabled_4007: true }} />
    );

    userEvent.click(getByRole("button", { name: "Return request to user" }));
    userEvent.click(getByTestId("return-request-dialog-confirm-button"));

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith("/submission-requests");
    });
    expect(baseFormCtxState.inquireForm).toHaveBeenCalledWith(undefined);
  });

  it("should only inquire once when confirm is clicked repeatedly", async () => {
    mockUseFormMode.mockReturnValue({ formMode: "Review", readOnlyInputs: true });
    mockFormObject = {
      ref: { current: document.createElement("form") },
      data: { sections: completedSections } as QuestionnaireData,
    };
    vi.mocked(baseFormCtxState.inquireForm).mockResolvedValueOnce("test-app-id");

    const { getByRole, getByTestId } = render(
      <TestParent flags={{ isSRFInquireWithoutCommentEnabled_4007: true }} />
    );

    userEvent.click(getByRole("button", { name: "Return request to user" }));

    const confirmButton = getByTestId("return-request-dialog-confirm-button");
    userEvent.click(confirmButton);
    userEvent.click(confirmButton, null, { skipPointerEventsCheck: true });

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith("/submission-requests");
    });
    expect(baseFormCtxState.inquireForm).toHaveBeenCalledTimes(1);
  });

  it("should indicate that changes were saved if any portion of the form has data", async () => {
    mockUseFormMode.mockReturnValue({ formMode: "Edit", readOnlyInputs: false });

    const mockSections: Section[] = [
      { name: "A", status: "Not Started" },
      { name: "B", status: "Not Started" },
      { name: "C", status: "In Progress" }, // Triggers the specific message
      { name: "D", status: "Not Started" },
    ];

    mockFormObject = {
      ref: { current: document.createElement("form") },
      data: { sections: mockSections } as QuestionnaireData,
    };

    const setDataMock = vi
      .fn()
      .mockResolvedValue({ status: "success", id: baseFormCtxState.data._id });

    const formCtxState: FormContextState = {
      ...baseFormCtxState,
      setData: setDataMock,
    };

    const { getByText, getByTestId } = render(
      <TestParent section="A" formCtxState={formCtxState} />
    );

    const saveButton = getByText("Save").closest("button");
    fireEvent.input(getByTestId("mock-section"));
    await waitFor(() => expect(saveButton).toBeEnabled());

    userEvent.click(saveButton);

    await waitFor(() => {
      expect(setDataMock).toHaveBeenCalled();
    });

    expect(global.mockEnqueue).toHaveBeenCalledWith(
      "Your changes for the Principal Investigator and Contact section have been successfully saved.",
      { variant: "success" }
    );
  });

  // NOTE: This is a slight variant of the above scenario, but testing for "new" UUIDs
  it("should indicate that changes were saved if any portion of the form has data (new UUID)", async () => {
    mockUseFormMode.mockReturnValue({ formMode: "Edit", readOnlyInputs: false });

    const mockSections: Section[] = [
      { name: "A", status: "Not Started" },
      { name: "B", status: "In Progress" }, // Triggers the specific message
      { name: "C", status: "Not Started" },
      { name: "D", status: "Not Started" },
    ];

    const mockFormElement = document.createElement("form");
    Object.defineProperty(mockFormElement, "checkValidity", {
      value: vi.fn(() => false),
    });

    mockFormObject = {
      ref: { current: mockFormElement },
      data: { sections: mockSections } as QuestionnaireData,
    };

    const setDataMock = vi.fn().mockResolvedValue({ status: "success", id: "new" });

    const formCtxState: FormContextState = {
      ...baseFormCtxState,
      setData: setDataMock,
    };

    const { getByText, getByTestId } = render(
      <TestParent section="A" formCtxState={formCtxState} />
    );

    const saveButton = getByText("Save").closest("button");
    fireEvent.input(getByTestId("mock-section"));
    await waitFor(() => expect(saveButton).toBeEnabled());

    userEvent.click(saveButton);

    await waitFor(() => {
      expect(setDataMock).toHaveBeenCalled();
    });

    expect(global.mockEnqueue).toHaveBeenCalledWith(
      "Your changes for the Principal Investigator and Contact section have been successfully saved.",
      { variant: "success" }
    );
  });

  it("should show new success snackbar when saving a section for a form with no data", async () => {
    mockUseFormMode.mockReturnValue({ formMode: "Edit", readOnlyInputs: false });

    const mockSections: Section[] = [
      { name: "A", status: "Not Started" },
      { name: "B", status: "Not Started" },
      { name: "C", status: "Not Started" },
      { name: "D", status: "Not Started" },
    ];

    const mockFormElement = document.createElement("form");
    Object.defineProperty(mockFormElement, "checkValidity", {
      value: vi.fn(() => false),
    });

    mockFormObject = {
      ref: { current: mockFormElement },
      data: { sections: mockSections } as QuestionnaireData,
    };

    const setDataMock = vi.fn().mockResolvedValue({ status: "success", id: "new" });

    const newFormState: FormContextState = {
      ...baseFormCtxState,
      data: applicationFactory.build({
        ...baseFormCtxState.data,
        _id: "new",
      }),
      setData: setDataMock,
    };

    const { getByText, getByTestId } = render(
      <TestParent section="A" formCtxState={newFormState} />
    );

    const saveButton = getByText("Save").closest("button");
    fireEvent.input(getByTestId("mock-section"));
    await waitFor(() => expect(saveButton).toBeEnabled());

    userEvent.click(saveButton);

    await waitFor(() => {
      expect(setDataMock).toHaveBeenCalled();
    });

    expect(global.mockEnqueue).toHaveBeenCalledWith(
      "The Principal Investigator and Contact section has been successfully saved.",
      { variant: "success" }
    );
  });

  it("should render a disabled Save button with the no-changes tooltip for a blank new SRF", async () => {
    mockUseFormMode.mockReturnValue({ formMode: "Edit", readOnlyInputs: false });
    mockFormObject = null;

    const newFormState = editFormState({
      data: applicationFactory.build({
        ...baseFormCtxState.data,
        _id: "new",
        status: "New",
        questionnaireData: { sections: [] } as QuestionnaireData,
      }),
    });

    const { getByText } = render(
      <TestParent
        section="A"
        initialEntries={["/submission-request/new/A"]}
        formCtxState={newFormState}
      />
    );

    const saveButton = getByText("Save").closest("button");
    await waitFor(() => expect(saveButton).toBeDisabled());

    userEvent.hover(saveButton.parentElement);

    await waitFor(() => {
      expect(within(document.body).getByRole("tooltip")).toHaveTextContent(noChangesTooltip);
    });
  });

  it("should render a disabled Save button with tooltip for an existing unchanged SRF", async () => {
    mockUseFormMode.mockReturnValue({ formMode: "Edit", readOnlyInputs: false });
    mockFormObject = unchangedFormObject();

    const { getByText } = render(<TestParent section="A" formCtxState={editFormState()} />);

    const saveButton = getByText("Save").closest("button");
    await waitFor(() => expect(saveButton).toBeDisabled());

    userEvent.hover(saveButton.parentElement);

    await waitFor(() => {
      expect(within(document.body).getByRole("tooltip")).toHaveTextContent(noChangesTooltip);
    });
  });

  it("should enable Save and hide the tooltip once the active section changes", async () => {
    mockUseFormMode.mockReturnValue({ formMode: "Edit", readOnlyInputs: false });
    mockFormObject = unchangedFormObject();

    const { getByText, getByTestId, queryByRole } = render(
      <TestParent section="A" formCtxState={editFormState()} />
    );

    const saveButton = getByText("Save").closest("button");
    await waitFor(() => expect(saveButton).toBeDisabled());

    mockFormObject = changedFormObject();
    fireEvent.input(getByTestId("mock-section"));

    await waitFor(() => expect(saveButton).toBeEnabled());

    userEvent.hover(saveButton.parentElement);
    await waitFor(() => expect(queryByRole("tooltip")).not.toBeInTheDocument());
  });

  it("should enable Save for picker/table changes that do not emit bubbling DOM events", async () => {
    mockUseFormMode.mockReturnValue({ formMode: "Edit", readOnlyInputs: false });
    mockFormObject = unchangedFormObject();

    const { getByText, getByTestId } = render(
      <TestParent section="C" formCtxState={editFormState()} />
    );

    const saveButton = getByText("Save").closest("button");
    await waitFor(() => expect(saveButton).toBeDisabled());

    mockFormObject = changedFormObject();
    userEvent.click(getByTestId("mock-picker-change"));

    await waitFor(() => expect(saveButton).toBeEnabled());
  });

  it("should disable Save again when the active section reverts to its last-saved state", async () => {
    mockUseFormMode.mockReturnValue({ formMode: "Edit", readOnlyInputs: false });
    mockFormObject = unchangedFormObject();

    const { getByText, getByTestId } = render(
      <TestParent section="A" formCtxState={editFormState()} />
    );

    const saveButton = getByText("Save").closest("button");

    mockFormObject = changedFormObject();
    fireEvent.input(getByTestId("mock-section"));
    await waitFor(() => expect(saveButton).toBeEnabled());

    // Revert back to the last-saved state
    mockFormObject = unchangedFormObject();
    fireEvent.input(getByTestId("mock-section"));
    await waitFor(() => expect(saveButton).toBeDisabled());

    userEvent.hover(saveButton.parentElement);
    await waitFor(() => {
      expect(within(document.body).getByRole("tooltip")).toHaveTextContent(noChangesTooltip);
    });
  });

  it("should discard unsaved section input state when the form reset key changes", async () => {
    mockUseFormMode.mockReturnValue({ formMode: "Edit", readOnlyInputs: false });
    mockFormObject = unchangedFormObject();
    const formCtxState = editFormState({ formResetKey: 0 });
    const resetFlag = { isSRFImportResetEnabled_3928: true };

    const { getByText, getByTestId, rerender } = render(
      <TestParent section="A" formCtxState={formCtxState} flags={resetFlag} />
    );

    const saveButton = getByText("Save").closest("button");

    mockFormObject = changedFormObject();
    fireEvent.input(getByTestId("mock-input"), { target: { value: "" } });
    await waitFor(() => expect(saveButton).toBeEnabled());

    mockFormObject = unchangedFormObject();
    rerender(
      <TestParent
        section="A"
        formCtxState={{ ...formCtxState, formResetKey: 1 }}
        flags={resetFlag}
      />
    );

    expect(getByTestId("mock-input")).toHaveValue("saved");
    await waitFor(() => expect(getByText("Save").closest("button")).toBeDisabled());
  });

  it("should keep unsaved section input state when the import reset flag is off", () => {
    mockUseFormMode.mockReturnValue({ formMode: "Edit", readOnlyInputs: false });
    mockFormObject = unchangedFormObject();
    const formCtxState = editFormState({ formResetKey: 0 });

    const { getByTestId, rerender } = render(
      <TestParent section="A" formCtxState={formCtxState} />
    );

    fireEvent.input(getByTestId("mock-input"), { target: { value: "" } });
    rerender(<TestParent section="A" formCtxState={{ ...formCtxState, formResetKey: 1 }} />);

    expect(getByTestId("mock-input")).toHaveValue("");
  });

  it("should show the loading state without a no-changes tooltip while a save is in flight", async () => {
    mockUseFormMode.mockReturnValue({ formMode: "Edit", readOnlyInputs: false });
    mockFormObject = changedFormObject();

    const { getByText, queryByRole } = render(
      <TestParent section="A" formCtxState={editFormState({ status: FormStatus.SAVING })} />
    );

    const saveButton = getByText("Save").closest("button");
    await waitFor(() => expect(saveButton).toBeDisabled());
    expect(within(saveButton).getByRole("progressbar")).toBeInTheDocument();

    userEvent.hover(saveButton.parentElement);
    await waitFor(() => expect(queryByRole("tooltip")).not.toBeInTheDocument());
  });
});
