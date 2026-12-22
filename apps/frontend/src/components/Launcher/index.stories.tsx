import ChatBubbleOutlineIcon from "@mui/icons-material/ChatBubbleOutline";
import { Meta, StoryObj } from "@storybook/react";
import { FC } from "react";

import MailIcon from "@/assets/icons/mail_icon.svg?react";

import { LauncherItem, LauncherProvider, useLauncherItem } from "../Contexts/LauncherContext";

import Launcher from "./index";

const ITEMS: LauncherItem[] = [
  {
    id: "assistant",
    label: "SI CRDC Assistant",
    icon: ChatBubbleOutlineIcon,
    gradient: "linear-gradient(177.87deg, #32ACC5 -9.82%, #0946A9 44.29%, #673DFF 97.88%)",
    order: 1,
    onClick: () => {},
  },
  {
    id: "messaging",
    label: "Message CRDC Staff",
    icon: MailIcon,
    gradient: "linear-gradient(180deg, #006374 0%, #13AA84 100%)",
    order: 2,
    onClick: () => {},
  },
];

const Feature: FC<{ item: LauncherItem }> = ({ item }) => {
  useLauncherItem(item);

  return null;
};

type StoryArgs = {
  items: LauncherItem[];
};

const meta: Meta<StoryArgs> = {
  title: "Miscellaneous / Launcher",
  component: Launcher,
  parameters: {
    layout: "fullscreen",
  },
  decorators: [
    (Story, context) => (
      <LauncherProvider>
        {context.args.items.map((item) => (
          <Feature key={item.id} item={item} />
        ))}
        <Story />
      </LauncherProvider>
    ),
  ],
  argTypes: {
    items: {
      table: {
        disable: true,
      },
    },
  },
} satisfies Meta<StoryArgs>;

export default meta;
type Story = StoryObj<typeof meta>;

export const MultipleItems: Story = {
  args: {
    items: ITEMS,
  },
};

export const SingleItem: Story = {
  args: {
    items: ITEMS.slice(0, 1),
  },
};

export const UnreadMessages: Story = {
  args: {
    items: ITEMS.map((item, index) => ({ ...item, hasBadge: index === ITEMS.length - 1 })),
  },
};
