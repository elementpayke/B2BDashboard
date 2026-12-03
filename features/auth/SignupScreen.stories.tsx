import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { SignupScreen } from "./SignupScreen";

const meta = {
  title: "Features/Signup",
  component: SignupScreen,
  parameters: { layout: "fullscreen" },
  args: {
    submit: async () => {},
    onCreated: () => {},
  },
} satisfies Meta<typeof SignupScreen>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const ServerError: Story = {
  args: {
    submit: async () => {
      throw new Error("An account with this email already exists.");
    },
  },
};
