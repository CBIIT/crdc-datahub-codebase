import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "@storybook/test";

import { FeatureFlagsContext } from "@/components/Contexts/FeatureFlagsContext";
import { DEFAULT_FEATURE_FLAGS } from "@/config/FeatureFlags";

import NetriasStep from "./NetriasStep";

type CustomStoryProps = {
  isNetriasEnabled: boolean;
};

const meta: Meta<CustomStoryProps> = {
  title: "Data Submissions / Netrias Step",
  component: NetriasStep,
  tags: ["autodocs"],
  args: {
    isNetriasEnabled: true,
  },
  argTypes: {
    isNetriasEnabled: {
      description: "Whether the NETRIAS feature flag is enabled",
      control: "boolean",
    },
  },
  decorators: [
    (Story, context) => (
      <FeatureFlagsContext.Provider
        value={{
          status: "LOADED",
          flags: {
            ...DEFAULT_FEATURE_FLAGS,
            isNetriasEnabled: context.args.isNetriasEnabled,
          },
        }}
      >
        <Story />
      </FeatureFlagsContext.Provider>
    ),
  ],
  render: () => <NetriasStep />,
} satisfies Meta<CustomStoryProps>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const link = canvas.getByRole("link", { name: "Pre-Submission Check" });

    expect(
      canvas.getByRole("heading", { name: "Optional Pre-Submission check" })
    ).toBeInTheDocument();
    expect(link).toBeEnabled();
    expect(link).toHaveAttribute("href", "https://google.com");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
  },
};

export const Hidden: Story = {
  name: "NETRIAS Disabled",
  args: {
    isNetriasEnabled: false,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    expect(
      canvas.queryByRole("heading", { name: "Optional Pre-Submission check" })
    ).not.toBeInTheDocument();
    expect(canvas.queryByRole("link", { name: "Pre-Submission Check" })).not.toBeInTheDocument();
    expect(canvas.queryByRole("img", { name: "Preliminary step" })).not.toBeInTheDocument();
    expect(
      canvas.queryByText(/The Pre-submission check is an optional activity/)
    ).not.toBeInTheDocument();
  },
};
