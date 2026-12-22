import { Meta, StoryObj } from "@storybook/react";

import { LauncherProvider } from "@/components/Contexts/LauncherContext";
import { FloatingWindowProvider } from "@/components/FloatingWindow";
import Launcher from "@/components/Launcher";

import ChatBotView from "./ChatBotView";
import chatConfig from "./config/chatConfig";
import { ChatBotProvider } from "./context/ChatBotContext";
import { ChatConversationProvider } from "./context/ChatConversationContext";

type StoryArgs = {
  endpointUrl: string;
};

const meta: Meta<StoryArgs> = {
  title: "ChatBot / ChatBot",
  component: ChatBotView,
  parameters: {
    layout: "fullscreen",
  },
  decorators: [
    (Story, context) => (
      <LauncherProvider>
        <ChatBotProvider knowledgeBaseUrl={context.args.endpointUrl}>
          <ChatConversationProvider>
            <FloatingWindowProvider config={chatConfig} confirmBeforeClose>
              <Story />
            </FloatingWindowProvider>
          </ChatConversationProvider>
        </ChatBotProvider>
        <Launcher />
      </LauncherProvider>
    ),
  ],
  argTypes: {
    endpointUrl: {
      name: "Endpoint URL",
      control: "text",
      description: "The URL for the knowledge base API endpoint.",
      table: {
        defaultValue: { summary: import.meta.env.VITE_CHATBOT_API_BASE_URL || "" },
      },
    },
  },
} satisfies Meta<StoryArgs>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Button: Story = {
  name: "ChatBot",
  parameters: meta.parameters,
  args: {
    endpointUrl: import.meta.env.VITE_CHATBOT_API_BASE_URL || "",
  },
};
