import { Context as AuthContext } from "@/components/Contexts/AuthContext";
import { FeatureFlagsContext } from "@/components/Contexts/FeatureFlagsContext";
import { SubmissionContext } from "@/components/Contexts/SubmissionContext";
import { DEFAULT_FEATURE_FLAGS } from "@/config/FeatureFlags";
import { authCtxStateFactory } from "@/factories/auth/AuthCtxStateFactory";
import { userFactory } from "@/factories/auth/UserFactory";
import { collaboratorFactory } from "@/factories/submission/CollaboratorFactory";
import { submissionCtxStateFactory } from "@/factories/submission/SubmissionContextFactory";
import { submissionFactory } from "@/factories/submission/SubmissionFactory";
import { render } from "@/test-utils";

import { DSMessaging } from "./DSMessaging";

const { mockMessaging, mockLoadMessaging, mockMessagingModule } = vi.hoisted(() => {
  const mockMessaging = vi.fn();
  const mockLoadMessaging = vi.fn();

  const mockMessagingModule = () => {
    mockLoadMessaging();

    return {
      default: (props: unknown) => {
        mockMessaging(props);
        return "Messaging window";
      },
    };
  };

  return { mockMessaging, mockLoadMessaging, mockMessagingModule };
});

vi.mock("..", mockMessagingModule);

const owner = userFactory.build({
  _id: "owner-user",
  role: "Submitter",
  permissions: ["data_submission:view"],
});

const submission = submissionFactory.build({
  _id: "ds-1",
  status: "In Progress",
  submitterID: "owner-user",
  collaborators: [
    collaboratorFactory.build({ collaboratorID: "collaborator-user", permission: "Can Edit" }),
  ],
});

const pageModules = { DSMessaging, AuthContext, FeatureFlagsContext, SubmissionContext };

const renderDSMessaging = (user: User, data: Submission, isEnabled = true, modules = pageModules) =>
  render(
    <modules.FeatureFlagsContext.Provider
      value={{
        status: "LOADED",
        flags: { ...DEFAULT_FEATURE_FLAGS, isDataSubmissionMessagingEnabled_3897: isEnabled },
      }}
    >
      <modules.AuthContext.Provider value={authCtxStateFactory.build({ user })}>
        <modules.SubmissionContext.Provider
          value={submissionCtxStateFactory.build({
            data: data
              ? { getSubmission: data, getSubmissionAttributes: null, submissionStats: null }
              : null,
          })}
        >
          <modules.DSMessaging />
        </modules.SubmissionContext.Provider>
      </modules.AuthContext.Provider>
    </modules.FeatureFlagsContext.Provider>
  );

const loadPageModules = async (): Promise<typeof pageModules> => {
  vi.resetModules();
  vi.doMock("..", mockMessagingModule);
  mockLoadMessaging.mockClear();

  return {
    DSMessaging: (await import("./DSMessaging")).DSMessaging,
    AuthContext: (await import("@/components/Contexts/AuthContext")).Context,
    FeatureFlagsContext: (await import("@/components/Contexts/FeatureFlagsContext"))
      .FeatureFlagsContext,
    SubmissionContext: (await import("@/components/Contexts/SubmissionContext")).SubmissionContext,
  };
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe("Basic Functionality", () => {
  it("should show messaging to the owner of the data submission", async () => {
    const { findByText } = renderDSMessaging(owner, submission);

    expect(await findByText("Messaging window")).toBeInTheDocument();
  });

  it("should not show messaging when the feature is off", () => {
    const { queryByText } = renderDSMessaging(owner, submission, false);

    expect(queryByText("Messaging window")).not.toBeInTheDocument();
  });

  it("should not show messaging to users who can't view the conversation", () => {
    const user = userFactory.build({ _id: "other-user", role: "User", permissions: [] });
    const { queryByText } = renderDSMessaging(user, submission);

    expect(queryByText("Messaging window")).not.toBeInTheDocument();
  });
});

describe("Implementation Requirements", () => {
  it("should not download the messaging code when the feature is off", async () => {
    const modules = await loadPageModules();

    renderDSMessaging(owner, submission, false, modules);

    expect(mockLoadMessaging).not.toHaveBeenCalled();
  });

  it("should not download the messaging code for users who can't view the conversation", async () => {
    const modules = await loadPageModules();
    const user = userFactory.build({ _id: "other-user", role: "User", permissions: [] });

    renderDSMessaging(user, submission, true, modules);

    expect(mockLoadMessaging).not.toHaveBeenCalled();
  });

  it("should download the messaging code once the feature is on and the user can view the conversation", async () => {
    const modules = await loadPageModules();

    const { findByText } = renderDSMessaging(owner, submission, true, modules);

    expect(await findByText("Messaging window")).toBeInTheDocument();
    expect(mockLoadMessaging).toHaveBeenCalledTimes(1);
  });

  it("should open the conversation of the data submission with its owner and collaborators as submitters", async () => {
    const { findByText } = renderDSMessaging(owner, submission);

    await findByText("Messaging window");

    expect(mockMessaging).toHaveBeenCalledWith({
      subject: {
        type: "DATA_SUBMISSION",
        id: "ds-1",
        submitterIDs: ["owner-user", "collaborator-user"],
      },
      canSend: true,
      isReadOnly: false,
    });
  });

  it("should not let users with only the view permission send messages", async () => {
    const viewer = userFactory.build({
      _id: "internal-user",
      role: "Federal Lead",
      permissions: ["data_submission:view"],
    });
    const { findByText } = renderDSMessaging(viewer, submission);

    await findByText("Messaging window");

    expect(mockMessaging).toHaveBeenCalledWith(expect.objectContaining({ canSend: false }));
  });

  it("should make the conversation read-only once the data submission is closed", async () => {
    const { findByText } = renderDSMessaging(owner, { ...submission, status: "Completed" });

    await findByText("Messaging window");

    expect(mockMessaging).toHaveBeenCalledWith(expect.objectContaining({ isReadOnly: true }));
  });

  it("should not show messaging while the data submission is loading", () => {
    const { queryByText } = renderDSMessaging(owner, null);

    expect(queryByText("Messaging window")).not.toBeInTheDocument();
  });
});
