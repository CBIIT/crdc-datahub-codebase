import { Meta, StoryObj } from "@storybook/react";
import { FC, useEffect } from "react";

import { Context as AuthContext } from "@/components/Contexts/AuthContext";
import { LauncherProvider } from "@/components/Contexts/LauncherContext";
import { FloatingWindowProvider, useFloatingWindowContext } from "@/components/FloatingWindow";
import type { FloatingWindowConfig } from "@/components/FloatingWindow";
import { authCtxStateFactory } from "@/factories/auth/AuthCtxStateFactory";
import { userFactory } from "@/factories/auth/UserFactory";
import { messageFactory } from "@/factories/messaging/MessageFactory";
import { messagingContextFactory } from "@/factories/messaging/MessagingContextFactory";

import { MessagingContext, MessagingContextValue } from "./context/MessagingContext";
import MessagingWindow from "./MessagingWindow";
import { uploadAttachment } from "./utils/attachmentUtils";

const config: FloatingWindowConfig = {
  height: { collapsed: 920, min: 480 },
  width: { default: 417, min: 417, expanded: 417 },
};

const authState = authCtxStateFactory.build({ user: userFactory.build({ _id: "story-user" }) });

const messages: Message[] = [
  messageFactory.build({
    _id: "message-1",
    sequenceNumber: 1,
    senderID: "story-user",
    senderName: "Jane Doe",
    messageContent: "Do I need to create a submission request first, or can you generate one?",
    sentAt: "2026-10-21T13:48:00Z",
  }),
  messageFactory.build({
    _id: "message-2",
    sequenceNumber: 2,
    senderID: "story-staff",
    senderName: "Alex Example",
    messageContent:
      "I can generate the request. Please confirm the **study title**, file count, and any special handling.",
    sentAt: "2026-10-21T13:52:00Z",
  }),
  messageFactory.build({
    _id: "message-3",
    sequenceNumber: 3,
    senderID: "story-user",
    senderName: "Jane Doe",
    messageContent: "Here are the files that I uploaded.",
    sentAt: "2026-10-21T13:59:00Z",
    attachments: [
      { _id: "file-1", fileName: "study-metadata-v2.pdf", fileSizeBytes: 1258291 },
      { _id: "file-2", fileName: "consent-form.docx", fileSizeBytes: 48128 },
    ],
  }),
];

const conversation: Partial<MessagingContextValue> = {
  subject: { type: "SRF", id: "story-srf", submitterIDs: ["story-user"] },
  messages,
  srfSequenceNumber: 1,
  uploadAttachment,
};

const OpenWindow: FC = () => {
  const { openWindow } = useFloatingWindowContext();

  useEffect(() => {
    openWindow();
  }, [openWindow]);

  return null;
};

type StoryParameters = {
  messaging?: Partial<MessagingContextValue>;
};

const meta: Meta<typeof MessagingWindow> = {
  title: "Messaging / Messaging Window",
  component: MessagingWindow,
  parameters: {
    layout: "fullscreen",
  },
  decorators: [
    (Story, { parameters }) => (
      <AuthContext.Provider value={authState}>
        <LauncherProvider>
          <FloatingWindowProvider config={config}>
            <OpenWindow />
            <MessagingContext.Provider
              value={messagingContextFactory.build({
                ...conversation,
                ...(parameters as StoryParameters).messaging,
              })}
            >
              <Story />
            </MessagingContext.Provider>
          </FloatingWindowProvider>
        </LauncherProvider>
      </AuthContext.Provider>
    ),
  ],
} satisfies Meta<typeof MessagingWindow>;

export default meta;
type Story = StoryObj<typeof meta>;

export const ExistingConversation: Story = {};

export const LongConversation: Story = {
  parameters: {
    messaging: {
      messages: Array.from({ length: 8 }, (_, round) =>
        messages.map((message, index) => ({
          ...message,
          _id: `${message._id}-${round}`,
          sequenceNumber: round * messages.length + index + 1,
          sentAt: new Date(Date.UTC(2026, 9, 21, 14 + round, index * 5)).toISOString(),
        }))
      ).flat(),
    } satisfies StoryParameters["messaging"],
    docs: {
      description: {
        story:
          "Scroll up in the conversation to reveal the button that jumps to the latest message.",
      },
    },
  },
};

export const Loading: Story = {
  parameters: {
    messaging: { messages: [], status: "loading" } satisfies StoryParameters["messaging"],
  },
};

export const LoadingFailed: Story = {
  parameters: {
    messaging: { messages: [], status: "error" } satisfies StoryParameters["messaging"],
  },
};

export const NewConversation: Story = {
  parameters: {
    messaging: { messages: [] } satisfies StoryParameters["messaging"],
  },
};

export const AwaitingReply: Story = {
  parameters: {
    messaging: {
      messages: [
        {
          ...messages[0],
          senderName: "Jenkins_12940_0325555_with_a_very_long_name",
          attachments: [
            {
              _id: "file-1",
              fileName: "study-metadata-with-a-very-long-file-name-v2.pdf",
              fileSizeBytes: 1258291,
            },
          ],
        },
      ],
    } satisfies StoryParameters["messaging"],
  },
};

export const DataSubmission: Story = {
  parameters: {
    messaging: {
      subject: { type: "DATA_SUBMISSION", id: "story-ds", submitterIDs: ["story-user"] },
      srfSequenceNumber: undefined,
    } satisfies StoryParameters["messaging"],
  },
};

export const ViewOnly: Story = {
  parameters: {
    messaging: {
      canSend: false,
      readOnlyNote: "You have view-only access to this conversation.",
    } satisfies StoryParameters["messaging"],
  },
};

export const Closed: Story = {
  parameters: {
    messaging: {
      canSend: false,
      readOnlyNote: "Messages can no longer be sent for this conversation.",
    } satisfies StoryParameters["messaging"],
  },
};
