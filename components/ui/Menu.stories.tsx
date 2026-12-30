import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Menu, MenuItem, MenuSeparator } from "./Menu";

const meta = { title: "UI/Menu" } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/** Overflow menu for a row or a drawer. Destructive items still confirm in a Dialog. */
export const RowActions: Story = {
  render: () => (
    <div className="flex justify-end p-6">
      <Menu label="More for Jane Wanjiku">
        <MenuItem onSelect={() => {}}>Send money</MenuItem>
        <MenuItem onSelect={() => {}}>Edit details</MenuItem>
        <MenuItem onSelect={() => {}}>Add a way to pay</MenuItem>
        <MenuSeparator />
        <MenuItem tone="destructive" onSelect={() => {}}>
          Block
        </MenuItem>
        <MenuItem tone="destructive" onSelect={() => {}}>
          Delete
        </MenuItem>
      </Menu>
    </div>
  ),
};
