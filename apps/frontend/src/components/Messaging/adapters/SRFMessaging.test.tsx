import { Context as AuthContext } from "@/components/Contexts/AuthContext";
import { FeatureFlagsContext } from "@/components/Contexts/FeatureFlagsContext";
import { Context as FormContext } from "@/components/Contexts/FormContext";
import { DEFAULT_FEATURE_FLAGS } from "@/config/FeatureFlags";
import { applicantFactory } from "@/factories/application/ApplicantFactory";
import { applicationFactory } from "@/factories/application/ApplicationFactory";
import { formContextStateFactory } from "@/factories/application/FormContextStateFactory";
import { authCtxStateFactory } from "@/factories/auth/AuthCtxStateFactory";
import { userFactory } from "@/factories/auth/UserFactory";
import { render } from "@/test-utils";

import { SRFMessaging } from "./SRFMessaging";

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

const owner = userFactory.build({ _id: "owner-user", role: "Submitter", permissions: [] });

const savedApplication = applicationFactory.build({
  _id: "srf-1",
  status: "In Progress",
  pendingConditions: [],
  applicant: applicantFactory.build({ applicantID: "owner-user" }),
});

const pageModules = { SRFMessaging, AuthContext, FeatureFlagsContext, FormContext };

const renderSRFMessaging = (
  user: User,
  application: Application,
  isEnabled = true,
  modules = pageModules
) =>
  render(
    <modules.FeatureFlagsContext.Provider
      value={{
        status: "LOADED",
        flags: { ...DEFAULT_FEATURE_FLAGS, isSRFMessagingEnabled_3896: isEnabled },
      }}
    >
      <modules.AuthContext.Provider value={authCtxStateFactory.build({ user })}>
        <modules.FormContext.Provider value={formContextStateFactory.build({ data: application })}>
          <modules.SRFMessaging />
        </modules.FormContext.Provider>
      </modules.AuthContext.Provider>
    </modules.FeatureFlagsContext.Provider>
  );

const loadPageModules = async (): Promise<typeof pageModules> => {
  vi.resetModules();
  vi.doMock("..", mockMessagingModule);
  mockLoadMessaging.mockClear();

  return {
    SRFMessaging: (await import("./SRFMessaging")).SRFMessaging,
    AuthContext: (await import("@/components/Contexts/AuthContext")).Context,
    FeatureFlagsContext: (await import("@/components/Contexts/FeatureFlagsContext"))
      .FeatureFlagsContext,
    FormContext: (await import("@/components/Contexts/FormContext")).Context,
  };
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe("Basic Functionality", () => {
  it("should show messaging to the owner of the submission request", async () => {
    const { findByText } = renderSRFMessaging(owner, savedApplication);

    expect(await findByText("Messaging window")).toBeInTheDocument();
  });

  it("should not show messaging when the feature is off", () => {
    const { queryByText } = renderSRFMessaging(owner, savedApplication, false);

    expect(queryByText("Messaging window")).not.toBeInTheDocument();
  });

  it("should not show messaging to users who can't view the conversation", () => {
    const otherSubmitter = userFactory.build({
      _id: "other-user",
      role: "Submitter",
      permissions: ["submission_request:view"],
    });
    const { queryByText } = renderSRFMessaging(otherSubmitter, savedApplication);

    expect(queryByText("Messaging window")).not.toBeInTheDocument();
  });
});

describe("Implementation Requirements", () => {
  it("should not download the messaging code when the feature is off", async () => {
    const modules = await loadPageModules();

    renderSRFMessaging(owner, savedApplication, false, modules);

    expect(mockLoadMessaging).not.toHaveBeenCalled();
  });

  it("should not download the messaging code for users who can't view the conversation", async () => {
    const modules = await loadPageModules();
    const otherSubmitter = userFactory.build({ _id: "other-user", role: "Submitter" });

    renderSRFMessaging(otherSubmitter, savedApplication, true, modules);

    expect(mockLoadMessaging).not.toHaveBeenCalled();
  });

  it("should download the messaging code once the feature is on and the user can view the conversation", async () => {
    const modules = await loadPageModules();

    const { findByText } = renderSRFMessaging(owner, savedApplication, true, modules);

    expect(await findByText("Messaging window")).toBeInTheDocument();
    expect(mockLoadMessaging).toHaveBeenCalledTimes(1);
  });

  it("should open the conversation of the submission request with its applicant as the submitter", async () => {
    const { findByText } = renderSRFMessaging(owner, savedApplication);

    await findByText("Messaging window");

    expect(mockMessaging).toHaveBeenCalledWith({
      subject: { type: "SRF", id: "srf-1", submitterIDs: ["owner-user"] },
      canSend: true,
      isReadOnly: false,
    });
  });

  it("should let internal users with the review permission send messages", async () => {
    const reviewer = userFactory.build({
      _id: "internal-user",
      role: "Federal Lead",
      permissions: ["submission_request:review"],
    });
    const { findByText } = renderSRFMessaging(reviewer, savedApplication);

    await findByText("Messaging window");

    expect(mockMessaging).toHaveBeenCalledWith(expect.objectContaining({ canSend: true }));
  });

  it("should not let internal users with only the view permission send messages", async () => {
    const viewer = userFactory.build({
      _id: "internal-user",
      role: "Data Commons Personnel",
      permissions: ["submission_request:view"],
    });
    const { findByText } = renderSRFMessaging(viewer, savedApplication);

    await findByText("Messaging window");

    expect(mockMessaging).toHaveBeenCalledWith(expect.objectContaining({ canSend: false }));
  });

  it("should make the conversation read-only once the submission request is closed", async () => {
    const { findByText } = renderSRFMessaging(owner, { ...savedApplication, status: "Approved" });

    await findByText("Messaging window");

    expect(mockMessaging).toHaveBeenCalledWith(expect.objectContaining({ isReadOnly: true }));
  });

  it("should not show messaging for a submission request that has not been saved", () => {
    const { queryByText } = renderSRFMessaging(owner, {
      ...savedApplication,
      _id: "new",
      status: "New",
    });

    expect(queryByText("Messaging window")).not.toBeInTheDocument();
  });

  it("should not show messaging while the submission request is loading", () => {
    const { queryByText } = renderSRFMessaging(owner, null);

    expect(queryByText("Messaging window")).not.toBeInTheDocument();
  });
});
